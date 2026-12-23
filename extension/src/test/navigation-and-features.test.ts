import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fs from 'node:fs';
import { SaveManager } from '../save-manager';
import { EvolutionService } from '../evolution';

// Load the browser-compatible Navigation module directly via CommonJS require
// so unit tests verify the exact same collision and A* pathfinding logic used in the webview.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { Navigation } = require('../../media/core/navigation.js');

vi.mock('../save-lock', () => ({
    SaveLock: class { tryAcquire() { return true; } release() {} },
    checkLegacyLock() {},
}));

vi.mock('node:fs', async (importOriginal) => {
    const actual = await importOriginal<typeof import('node:fs')>();
    return {
        ...actual,
        existsSync: vi.fn(),
        mkdirSync: vi.fn(),
        readFileSync: vi.fn(),
        writeFileSync: vi.fn(),
        renameSync: vi.fn(),
        unlinkSync: vi.fn(),
        copyFileSync: vi.fn(),
        openSync: vi.fn(() => 1),
        fsyncSync: vi.fn(),
        closeSync: vi.fn(),
        readdirSync: vi.fn(() => []),
    };
});

describe('Navigation (Obstacle Collision & A* Pathfinding)', () => {
    /**
     * Verifies that solid fence/wall decorations generate collision rectangles
     * while walkable ground paths (Sand Path / Dirt Path) do not block movement.
     */
    it('extracts obstacle rects for walls and water, ignoring walkable ground paths and moving items', () => {
        const decorations = [
            { active: true, isWater: false, sortingLayer: -1, pos: { x: 16, y: 16 }, size: { x: 16, y: 16 } }, // Sand path (walkable)
            { active: true, isWater: true, sortingLayer: -1, pos: { x: 32, y: 16 }, size: { x: 16, y: 16 } },  // Pond water (blocking)
            { active: true, isWater: false, sortingLayer: 0, pos: { x: 64, y: 32 }, size: { x: 32, y: 16 } },  // Fence (blocking)
            { active: true, isWater: false, sortingLayer: 0, pos: { x: 96, y: 16 }, size: { x: 32, y: 48 } },  // Tall banner (16px base footprint)
            { active: true, isPlant: true, sortingLayer: 0, pos: { x: 0, y: 0 }, size: { x: 16, y: 32 } },     // Plant (walkable)
            { active: true, moving: true, sortingLayer: 0, pos: { x: 0, y: 0 }, size: { x: 16, y: 16 } },      // Currently dragged (ignored)
        ];

        const rects = Navigation.getObstacleRects(decorations);
        expect(rects).toHaveLength(3);
        expect(rects[0]).toEqual({ x: 32, y: 16, width: 16, height: 16, isWater: true });
        expect(rects[1]).toEqual({ x: 64, y: 32, width: 32, height: 16, isWater: false });
        // Tall 32x48 structure only blocks its bottom 16px base (y: 16 + 48 - 16 = 48)
        expect(rects[2]).toEqual({ x: 96, y: 48, width: 32, height: 16, isWater: false });
    });

    /**
     * Verifies that a 32x32 Pokémon's footbox detects collision when stepping
     * into a wall or water tile, and allows walking behind the top half of tall objects.
     */
    it('prevents crossing walls and water while preserving 2.5D depth behind tall structures', () => {
        const tallTree = { active: true, isWater: false, sortingLayer: 0, pos: { x: 48, y: 32 }, size: { x: 32, y: 32 } };
        const water = { active: true, isWater: true, sortingLayer: -1, pos: { x: 96, y: 48 }, size: { x: 16, y: 16 } };
        const obstacles = Navigation.getObstacleRects([tallTree, water]);

        // Footbox at (48, 22) has bottom at y=54 which overlaps the tree's base (48..64) -> blocked
        expect(Navigation.collidesAt(48, 22, 32, 32, obstacles)).toBe(true);
        // Footbox at (48, 10) has bottom at y=42, above the tree's base (y=48) -> allowed (2.5D behind canopy)
        expect(Navigation.collidesAt(48, 10, 32, 32, obstacles)).toBe(false);
        // Stepping onto water at (88, 26) -> footbox overlaps x:98..110, y:48..58 -> blocked
        expect(Navigation.collidesAt(88, 26, 32, 32, obstacles)).toBe(true);
    });

    /**
     * Verifies that A* pathfinding routes around a vertical wall barrier
     * so every waypoint along the returned path is collision-free.
     */
    it('routes around a wall barrier using A* pathfinding without touching obstacles', () => {
        // Vertical wall from y=16 to y=64 at x=64
        const wall = [
            { active: true, isWater: false, sortingLayer: 0, pos: { x: 64, y: 16 }, size: { x: 16, y: 48 } },
        ];
        const obstacles = Navigation.getObstacleRects(wall);

        const path = Navigation.findPath(16, 24, 112, 24, 32, 32, 160, 120, obstacles);
        expect(path.length).toBeGreaterThan(1);

        // Every waypoint must be collision-free
        for (const wp of path) {
            expect(Navigation.collidesAt(wp.x, wp.y, 32, 32, obstacles)).toBe(false);
        }
        // Final waypoint reaches the target side of the wall
        const last = path[path.length - 1];
        expect(last.x).toBeGreaterThanOrEqual(96);
    });

    /**
     * Verifies that A* pathfinding routes around a water pond
     * instead of walking straight through it.
     */
    it('routes around a water pond without stepping into water', () => {
        const pond = [
            { active: true, isWater: true, sortingLayer: -1, pos: { x: 48, y: 32 }, size: { x: 32, y: 32 } },
        ];
        const obstacles = Navigation.getObstacleRects(pond);

        const path = Navigation.findPath(16, 32, 112, 32, 32, 32, 160, 120, obstacles);
        expect(path.length).toBeGreaterThan(0);
        for (const wp of path) {
            expect(Navigation.collidesAt(wp.x, wp.y, 32, 32, obstacles)).toBe(false);
        }
    });

    /**
     * Verifies that Water-type species are recognized and allowed to swim across
     * water tiles while still colliding with solid walls/fences.
     */
    it('allows Water-type Pokemon to swim over water while still blocking walls', () => {
        expect(Navigation.isWaterSpecies('Squirtle')).toBe(true);
        expect(Navigation.isWaterSpecies('Vaporeon')).toBe(true);
        expect(Navigation.isWaterSpecies('Pikachu')).toBe(false);

        const decorations = [
            { active: true, isWater: true, sortingLayer: -1, pos: { x: 48, y: 32 }, size: { x: 32, y: 32 } },
            { active: true, isWater: false, sortingLayer: 0, pos: { x: 96, y: 32 }, size: { x: 16, y: 32 } },
        ];
        const landObstacles = Navigation.getObstacleRects(decorations, { allowWater: false });
        const waterObstacles = Navigation.getObstacleRects(decorations, { allowWater: true });

        expect(landObstacles).toHaveLength(2);
        expect(waterObstacles).toHaveLength(1);
        // Water-type can enter the pond at (48, 32)
        expect(Navigation.collidesAt(48, 32, 32, 32, waterObstacles)).toBe(false);
        // Non-water-type is blocked by the pond
        expect(Navigation.collidesAt(48, 32, 32, 32, landObstacles)).toBe(true);

        // Non-water flying Pokemon (e.g. Charizard) must also be blocked by water and low bushes/fences
        expect(Navigation.isFlyingSpecies('Charizard')).toBe(true);
        expect(Navigation.isWaterSpecies('Charizard')).toBe(false);
        const flyingObstacles = Navigation.getObstacleRects(decorations, { allowWater: false, allowFlying: true });
        expect(Navigation.collidesAt(48, 32, 32, 32, flyingObstacles)).toBe(true);
        const bush = [{ active: true, isWater: false, sortingLayer: 0, pos: { x: 80, y: 80 }, size: { x: 16, y: 16 } }];
        expect(Navigation.collidesAt(72, 64, 32, 32, Navigation.getObstacleRects(bush, { allowWater: false, allowFlying: true }))).toBe(true);
    });

    /**
     * Verifies that placing a bridge tile over a water tile makes that water cell
     * walkable for land-based Pokemon.
     */
    it('allows crossing water ponds via wooden bridge tiles', () => {
        const decorations = [
            { active: true, isWater: true, sortingLayer: -1, pos: { x: 48, y: 32 }, size: { x: 16, y: 16 } },
            { active: true, isBridge: true, sortingLayer: -0.5, pos: { x: 48, y: 32 }, size: { x: 16, y: 16 } },
        ];
        const obstacles = Navigation.getObstacleRects(decorations, { allowWater: false });
        expect(obstacles).toHaveLength(0);
    });

    /**
     * Verifies that closed fence gates block pathfinding while open gates allow passage.
     */
    it('blocks closed fence gates and lets Pokemon pass when opened', () => {
        const closedGate = { active: true, isGate: true, isOpen: false, sortingLayer: 0, pos: { x: 48, y: 32 }, size: { x: 16, y: 16 } };
        const openGate = { ...closedGate, isOpen: true };
        expect(Navigation.getObstacleRects([closedGate])).toHaveLength(1);
        expect(Navigation.getObstacleRects([openGate])).toHaveLength(0);
    });

    /**
     * Verifies that getRandomWalkablePoint never returns a position inside water or walls.
     */
    it('picks walkable random points outside obstacles', () => {
        const pond = [
            { active: true, isWater: true, sortingLayer: -1, pos: { x: 0, y: 0 }, size: { x: 64, y: 64 } },
        ];
        const obstacles = Navigation.getObstacleRects(pond);
        for (let i = 0; i < 15; i++) {
            const pt = Navigation.getRandomWalkablePoint(32, 32, 160, 120, obstacles);
            expect(Navigation.collidesAt(pt.x, pt.y, 32, 32, obstacles)).toBe(false);
        }
    });
});

describe('SaveManager (Captured Balls, Stored Balls & Pokemon Houses)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(fs.existsSync).mockImplementation((p) => !String(p).endsWith('.lock'));
    });

    /**
     * Verifies that valid capturedBalls, storedBalls, and houses are preserved on load,
     * while malformed entries are pruned and house progress/level are clamped.
     */
    it('validates and sanitizes capturedBalls, storedBalls, and houses', () => {
        const rawSave = JSON.stringify({
            version: 1,
            money: 100,
            pets: [
                { name: 'Pika', specie: 'Pikachu', color: 'gen1', nature: 'Energetic', isShiny: true },
                { name: 'Eevee', specie: 'Eevee', color: 'gen1', nature: 'InvalidNature', isShiny: 'yes' },
            ],
            decoration: [],
            plants: [],
            inventory: {},
            capturedBalls: [
                { id: 'b1', x: 40, y: 50, pet: { name: 'Sparky', specie: 'Pikachu', color: 'gen1' } },
                { id: '', x: 10, y: 10, pet: { name: 'Bad', specie: 'Pikachu' } },
            ],
            storedBalls: [
                { name: 'Eevee', specie: 'Eevee', color: 'gen1' },
                { name: 123 },
            ],
            houses: [
                { id: 'h1', x: 64, y: 64, ownerName: 'Sparky', style: 'invalid_style', progress: 150, level: 9 },
                { id: '', x: 0, y: 0, ownerName: 'Bad' },
            ],
            eggs: [
                { id: 'e1', x: 30, y: 40, specie: 'Togepi', steps: 10, requiredSteps: 5, isShiny: true },
                { id: '', x: 0, y: 0, specie: 'Bad' },
            ],
            layoutSlots: [
                { name: 'Cozy Pond', decoration: [{ x: 16, y: 16, category: 'GROUND_TILES', name: 'POND_05' }] },
                { name: 42 },
            ],
        });
        vi.mocked(fs.readFileSync).mockReturnValue(rawSave);

        const manager = new SaveManager('mock/storage');
        manager.loadGame();

        expect(manager.save.capturedBalls).toHaveLength(1);
        expect(manager.save.capturedBalls[0].pet.name).toBe('Sparky');
        expect(manager.save.storedBalls).toHaveLength(1);
        expect(manager.save.storedBalls[0].name).toBe('Eevee');
        expect(manager.save.houses).toHaveLength(1);
        expect(manager.save.houses[0].style).toBe('wood');
        expect(manager.save.houses[0].progress).toBe(100);
        expect(manager.save.houses[0].level).toBe(3);
        expect(manager.save.pets[0].nature).toBe('Energetic');
        expect(manager.save.pets[0].isShiny).toBe(true);
        expect(manager.save.pets[1].nature).toBeUndefined();
        expect(manager.save.pets[1].isShiny).toBeUndefined();
        expect(manager.save.eggs).toHaveLength(1);
        expect(manager.save.eggs[0].steps).toBe(5);
        expect(manager.save.layoutSlots).toHaveLength(3);
        expect(manager.save.layoutSlots[0]?.name).toBe('Cozy Pond');
        expect(manager.save.layoutSlots[1]).toBeNull();
    });

    /**
     * Verifies that EvolutionService.getEvolutionHint reports readable next-form
     * requirements, Everstone lock, and max evolution state.
     */
    it('generates clear evolution hints for Pokedex display', () => {
        const manager = new SaveManager('mock/storage');
        const evo = new EvolutionService(manager);
        expect(evo.getEvolutionHint({ name: 'B', specie: 'Bulbasaur', color: 'gen1', candyFed: 5 })).toContain('Ivysaur');
        expect(evo.getEvolutionHint({ name: 'B', specie: 'Bulbasaur', color: 'gen1', heldItem: 'everstone' })).toBe('Blocked by Everstone');
        expect(evo.getEvolutionHint({ name: 'V', specie: 'Bulbasaur', form: 'Venusaur', color: 'gen1', candyFed: 50 })).toBe('Max evolution');
    });

    /**
     * Verifies that fences include a 6px clearance padding and that large Pokémon sprites
     * (such as Torterra at 48x48) use a wider proportional footbox so they cannot touch or overlap fences.
     */
    it('keeps large Pokémon like Torterra away from fences with clearance padding', () => {
        const fence = {
            active: true,
            isWater: false,
            isFence: true,
            name: 'Fence',
            category: 'FENCES',
            sortingLayer: 0,
            pos: { x: 80, y: 64 },
            size: { x: 32, y: 16 },
        };
        const obstacles = Navigation.getObstacleRects([fence], { allowWater: false });
        expect(obstacles).toHaveLength(1);
        expect(obstacles[0]).toEqual({ x: 77, y: 61, width: 38, height: 22, isWater: false });

        // Torterra (48x48) standing right next to the fence must be blocked before touching it
        const foot = Navigation.getFootBox(60, 40, 48, 48);
        expect(foot.width).toBeGreaterThan(Navigation.FOOT_WIDTH);
        expect(Navigation.collidesAt(60, 40, 48, 48, obstacles)).toBe(true);
    });

    /**
     * Verifies that water tiles act as solid walls for non-Water Pokémon (including Flying species)
     * while Water-type Pokémon can swim across them.
     */
    it('blocks non-water Pokémon from walking on water while allowing water types', () => {
        const pond = { active: true, isWater: true, sortingLayer: -1, pos: { x: 64, y: 48 }, size: { x: 32, y: 32 } };
        const landObs = Navigation.getObstacleRects([pond], { allowWater: false, allowFlying: true });
        const waterObs = Navigation.getObstacleRects([pond], { allowWater: true, allowFlying: false });

        expect(Navigation.collidesAt(60, 40, 48, 48, landObs)).toBe(true);
        expect(Navigation.collidesAt(60, 40, 48, 48, waterObs)).toBe(false);
    });

    /**
     * Verifies that vegetation (bushes, trees, flowers, DECOR_PLANTS) is walkable while
     * lamps and non-vegetation solid decorations keep their 3px clearance margin.
     */
    it('allows Pokémon through vegetation while blocking lamps and solid decorations', () => {
        const bush = { active: true, isWater: false, name: 'Bush', category: 'DECOR_PLANTS', sortingLayer: 0, pos: { x: 64, y: 64 }, size: { x: 16, y: 16 } };
        const tree = { active: true, isWater: false, name: 'Pine Tree', category: 'DECOR_PLANTS', sortingLayer: 0, pos: { x: 32, y: 32 }, size: { x: 32, y: 48 } };
        const lamp = { active: true, isWater: false, isLamp: true, name: 'Street Lamp', category: 'LAMPS', sortingLayer: 0, pos: { x: 112, y: 48 }, size: { x: 16, y: 32 } };
        const obstacles = Navigation.getObstacleRects([bush, tree, lamp], { allowWater: false });

        expect(obstacles).toHaveLength(1);
        expect(obstacles[0]).toEqual({ x: 109, y: 45, width: 22, height: 38, isWater: false });
        expect(Navigation.collidesAt(50, 50, 32, 32, obstacles)).toBe(false);
        expect(Navigation.collidesAt(96, 50, 32, 32, obstacles)).toBe(true);
    });

    /**
     * Verifies that findPath with allowPartial: true returns the closest reachable waypoint
     * when a closed fence separates a Pokémon from a thrown Pokéball or house.
     */
    it('routes as close as possible to unreachable targets when allowPartial is true', () => {
        const closedWall = [
            { active: true, isWater: false, isFence: true, name: 'Fence', category: 'FENCES', sortingLayer: 0, pos: { x: 80, y: 0 }, size: { x: 16, y: 160 } },
        ];
        const obs = Navigation.getObstacleRects(closedWall, { allowWater: false });

        expect(Navigation.findPath(16, 48, 128, 48, 32, 32, 160, 120, obs)).toEqual([]);
        const partial = Navigation.findPath(16, 48, 128, 48, 32, 32, 160, 120, obs, { allowPartial: true });
        expect(partial.length).toBeGreaterThan(0);
        const last = partial[partial.length - 1];
        expect(last.x).toBeGreaterThan(16);
        expect(last.x).toBeLessThan(80);
        expect(Navigation.collidesAt(last.x, last.y, 32, 32, obs)).toBe(false);
    });
});
