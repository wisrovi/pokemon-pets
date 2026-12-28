import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
    ANTI_BURNOUT_MIN_BREAK_MS,
    ANTI_BURNOUT_MIN_FLOW_MS,
    ARENA_GLOBAL_COOLDOWN_MS,
    AntiBurnoutRestTracker,
    ArenaChargeTracker,
    getArenaChargeThreshold,
    getRarityVictoryBonus,
} from '../arena-charge';
import { SpriteCache } from '../sprite-cache';
import { Pokemons } from '../game-data';
import { getPokemonElementTypes, registerExtendedTypes } from '../elemental';
import { EvolutionService } from '../evolution';

describe('ArenaChargeTracker & Sprite Coins Economy', () => {
    /**
     * Validates that per-event anti-spam cooldowns block rapid commit+push farming
     * while allowing steady coding events (Flow, tests, commits) to reach threshold.
     */
    it('enforces per-event anti-spam cooldowns on commit and push', () => {
        const tracker = new ArenaChargeTracker(0);
        const t0 = 1_000_000;

        // First commit + push grants 20 + 15 = 35
        expect(tracker.recordEvent('commit', t0)).toBe(20);
        expect(tracker.recordEvent('push', t0)).toBe(15);

        // Immediate commit+push spam 10s later grants 0
        expect(tracker.recordEvent('commit', t0 + 10_000)).toBe(0);
        expect(tracker.recordEvent('push', t0 + 10_000)).toBe(0);
        expect(tracker.getCharge()).toBe(35);

        // 6 minutes later: commit cooldown (5m) expired, push cooldown (15m) still active
        expect(tracker.recordEvent('commit', t0 + 6 * 60_000)).toBe(20);
        expect(tracker.recordEvent('push', t0 + 6 * 60_000)).toBe(0);
        expect(tracker.getCharge()).toBe(55);
    });

    /**
     * Validates that non-finite initialCharge values (e.g. NaN from corrupted saves)
     * clamp cleanly to 0 instead of poisoning ArenaChargeTracker calculations.
     */
    it('clamps non-finite initialCharge to 0 without NaN poisoning', () => {
        const tracker = new ArenaChargeTracker(Number.NaN);
        expect(tracker.getCharge()).toBe(0);
        expect(tracker.recordEvent('commit', 1000)).toBe(20);
        expect(tracker.getCharge()).toBe(20);
    });

    /**
     * Validates rarity-scaled and Shiny-scaled Arena Charge thresholds (100/95/90)
     * and the 15-minute global cooldown between passive duels.
     */
    it('enforces rarity thresholds and 15-minute global duel cooldown', () => {
        expect(getArenaChargeThreshold('base')).toBe(100);
        expect(getArenaChargeThreshold('rare')).toBe(100);
        expect(getArenaChargeThreshold('rare', true)).toBe(95);
        expect(getArenaChargeThreshold('legendary')).toBe(95);
        expect(getArenaChargeThreshold('legendary', true)).toBe(90);

        const tracker = new ArenaChargeTracker(140);
        const t0 = 5_000_000;

        // 140 charge is enough for both rare (100) and legendary (95); consume rare leaves 40
        expect(tracker.canLaunchDuel('legendary', t0)).toBe(true);
        expect(tracker.consumeForDuel('rare', t0)).toBe(true);
        expect(tracker.getCharge()).toBe(40);

        // Refill charge immediately, but global cooldown blocks back-to-back duel
        tracker.recordEvent('task', t0 + 1_000);
        tracker.recordEvent('ai', t0 + 1_000);
        tracker.recordEvent('commit', t0 + 1_000);
        tracker.recordEvent('errors', t0 + 1_000);
        tracker.recordEvent('push', t0 + 1_000);
        expect(tracker.getCharge()).toBe(140);
        expect(tracker.canLaunchDuel('base', t0 + 2_000)).toBe(false);

        // After 15 minutes, duel is allowed
        expect(tracker.consumeForDuel('base', t0 + ARENA_GLOBAL_COOLDOWN_MS + 1)).toBe(true);
    });

    /**
     * Validates passive Sprite Coin, defeat consolation, crit bonus, and combat multiplier
     * rewards across all Raider rarity tiers, Shiny variants, and Epic Shiny Legendaries.
     */
    it('scales Sprite Coin rewards, defeat consolation, crit, and multipliers by rarity and Shiny', () => {
        const base = getRarityVictoryBonus('base');
        expect(base).toEqual({
            spriteCoins: 1,
            defeatSpriteCoins: 0,
            arenaPowerMultiplier: 1.0,
            bossDamageMultiplier: 1.0,
            critBonusPct: 0,
        });

        expect(getRarityVictoryBonus('common', () => 0.1).spriteCoins).toBe(2);
        expect(getRarityVictoryBonus('common', () => 0.9).spriteCoins).toBe(1);

        expect(getRarityVictoryBonus('uncommon', () => 0.1).spriteCoins).toBe(3);
        expect(getRarityVictoryBonus('uncommon', () => 0.9).spriteCoins).toBe(2);
        expect(getRarityVictoryBonus('uncommon').arenaPowerMultiplier).toBe(1.15);

        const rare = getRarityVictoryBonus('rare', () => 0.1);
        expect(rare.spriteCoins).toBe(4);
        expect(rare.defeatSpriteCoins).toBe(1);
        expect(rare.arenaPowerMultiplier).toBe(1.25);
        expect(rare.critBonusPct).toBe(5);

        const leg = getRarityVictoryBonus('legendary');
        expect(leg.spriteCoins).toBe(6);
        expect(leg.defeatSpriteCoins).toBe(1);
        expect(leg.arenaPowerMultiplier).toBe(1.4);
        expect(leg.bossDamageMultiplier).toBe(1.8);
        expect(leg.critBonusPct).toBe(10);

        const shinyUncommon = getRarityVictoryBonus('uncommon', { isShiny: true, rng: () => 0.9 });
        expect(shinyUncommon.spriteCoins).toBe(4);
        expect(shinyUncommon.arenaPowerMultiplier).toBe(1.27);
        expect(shinyUncommon.critBonusPct).toBe(7);

        const epicShinyLeg = getRarityVictoryBonus('legendary', { isShiny: true });
        expect(epicShinyLeg).toEqual({
            spriteCoins: 8,
            defeatSpriteCoins: 2,
            arenaPowerMultiplier: 1.6,
            bossDamageMultiplier: 2.25,
            critBonusPct: 15,
        });
    });

    /**
     * Validates that SpriteCache downloads a sprite once and serves subsequent
     * checks directly from disk without re-fetching.
     */
    it('downloads and caches extended sprites locally on demand', async () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wpokemon-sprite-cache-'));
        try {
            const cache = new SpriteCache(tmpDir);
            const fetcher = vi.fn(async () => Buffer.alloc(128, 1));

            expect(cache.hasCachedSprite('rayquaza')).toBe(false);
            const p1 = await cache.ensureSpriteCached('rayquaza', '0384', fetcher);
            expect(p1).not.toBeNull();
            expect(cache.hasCachedSprite('rayquaza')).toBe(true);
            expect(cache.listCachedSprites()).toContain('rayquaza');
            expect(fetcher).toHaveBeenCalledTimes(1);

            // Second call hits local cache
            const p2 = await cache.ensureSpriteCached('rayquaza', '0384', fetcher);
            expect(p2).toBe(p1);
            expect(fetcher).toHaveBeenCalledTimes(1);

            // Empty/invalid key or pmdId returns null without invoking fetcher
            expect(await cache.ensureSpriteCached('...', '0384', fetcher)).toBeNull();
            expect(await cache.ensureSpriteCached('greninja', '  ', fetcher)).toBeNull();
            expect(cache.hasCachedSprite('...')).toBe(false);
            expect(fetcher).toHaveBeenCalledTimes(1);

            // Concurrent calls for the same sprite deduplicate into a single fetch
            let release!: (buf: Buffer) => void;
            const slowFetcher = vi.fn(() => new Promise<Buffer>(r => { release = r; }));
            const c1 = cache.ensureSpriteCached('decidueye', '0724', slowFetcher);
            const c2 = cache.ensureSpriteCached('decidueye', '0724', slowFetcher);
            release(Buffer.alloc(128, 2));
            const [r1, r2] = await Promise.all([c1, c2]);
            expect(r1).not.toBeNull();
            expect(r2).toBe(r1);
            expect(slowFetcher).toHaveBeenCalledTimes(1);
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });

    /**
     * Validates that Gen 6-8 starters are active in Pokemons and have offline
     * spritesheets present in extension/media/sprites/pokemons/.
     */
    it('includes Gen 6-8 starters with bundled offline spritesheets', () => {
        const spritesDir = path.resolve(__dirname, '../../media/sprites/pokemons');
        for (const gen of ['generation 6', 'generation 7', 'generation 8']) {
            expect(Pokemons[gen]?.length).toBeGreaterThanOrEqual(3);
            for (const sp of Pokemons[gen]) {
                for (const form of sp.forms) {
                    const filePath = path.join(spritesDir, `${form.sprite}.png`);
                    expect(fs.existsSync(filePath), `Missing sprite: ${filePath}`).toBe(true);
                }
            }
        }
    });

    /**
     * Validates that Gen 6-8 starters and extended species have accurate elemental types
     * and can be registered for evolution in EvolutionService.
     */
    it('supports elemental types and evolution registration for Gen 6-8 and extended species', () => {
        expect(getPokemonElementTypes('Decidueye')).toEqual(['grass', 'ghost']);
        expect(getPokemonElementTypes('Delphox')).toEqual(['fire', 'psychic']);
        expect(getPokemonElementTypes('Incineroar')).toEqual(['fire', 'dark']);

        registerExtendedTypes([{ name: 'Bagon', types: ['dragon'], forms: [{ name: 'Salamence' }] }]);
        expect(getPokemonElementTypes('Salamence')).toEqual(['dragon']);

        EvolutionService.registerExtendedSpecies([
            {
                name: 'Bagon',
                forms: [
                    { name: 'Bagon', sprite: 'bagon', spriteSize: 32, candyCost: 0 },
                    { name: 'Shelgon', sprite: 'shelgon', spriteSize: 32, candyCost: 15 },
                ],
            },
        ]);
        const evo = new EvolutionService({ scheduleSave: vi.fn(), save: { pets: [] } } as any);
        const found = evo.findSpecies({ specie: 'Bagon' } as any);
        expect(found?.forms.length).toBe(2);
    });

    /**
     * Validates WPipe quality-weighted ArenaCharge events, commit scaling,
     * AntiBurnoutRestTracker, and SpriteCache LRU eviction.
     */
    it('supports quality-weighted charge, anti-burnout rest buff, and SpriteCache LRU eviction', async () => {
        const tracker = new ArenaChargeTracker(0);
        expect(tracker.recordEvent('wpipe_coverage_pass', 10_000)).toBe(40);
        expect(tracker.recordEvent('commit', 10_000, 0.25)).toBe(5);

        const rest = new AntiBurnoutRestTracker();
        const t0 = 1_000_000;
        expect(rest.evaluate(true, t0)).toBe(false);
        expect(rest.evaluate(true, t0 + ANTI_BURNOUT_MIN_FLOW_MS)).toBe(false);
        expect(rest.evaluate(false, t0 + ANTI_BURNOUT_MIN_FLOW_MS + 1000)).toBe(false);
        expect(rest.evaluate(false, t0 + ANTI_BURNOUT_MIN_FLOW_MS + ANTI_BURNOUT_MIN_BREAK_MS)).toBe(true);

        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wpokemon-lru-'));
        try {
            const cache = new SpriteCache(tmpDir, 2);
            const fetcher = vi.fn(async () => Buffer.alloc(128, 3));
            const p1 = await cache.ensureSpriteCached('sp1', '0001', fetcher);
            const oldTime = new Date(Date.now() - 60_000);
            if (p1) { fs.utimesSync(p1, oldTime, oldTime); }
            await cache.ensureSpriteCached('sp2', '0002', fetcher);
            await cache.ensureSpriteCached('sp3', '0003', fetcher);
            const remaining = cache.listCachedSprites();
            expect(remaining.length).toBe(2);
            expect(remaining).not.toContain('sp1');
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });
});
