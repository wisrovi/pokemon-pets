import * as assert from 'assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import vm from 'node:vm';
import { describe, it } from 'vitest';

function createMockContext() {
    const ops: string[] = [];
    const noop = () => {};
    const grad = { addColorStop: noop };
    return {
        ops,
        ctx: {
            save: noop,
            restore: noop,
            scale: noop,
            translate: noop,
            rotate: noop,
            beginPath: noop,
            closePath: noop,
            moveTo: noop,
            lineTo: noop,
            arc: noop,
            ellipse: noop,
            fill: () => ops.push('fill'),
            stroke: () => ops.push('stroke'),
            fillRect: () => ops.push('fillRect'),
            fillText: (txt: string) => ops.push(`text:${txt}`),
            strokeText: (txt: string) => ops.push(`strokeText:${txt}`),
            createRadialGradient: () => grad,
            createLinearGradient: () => grad,
            fillStyle: '#000',
            strokeStyle: '#000',
            lineWidth: 1,
            globalAlpha: 1,
            font: '10px sans-serif',
            textAlign: 'left',
        },
    };
}

function loadFarmFX() {
    const code = fs.readFileSync(path.join(__dirname, '../../media/core/farm-fx.js'), 'utf8');
    const sandbox: Record<string, any> = {
        window: {},
        Math,
        Date,
        Map,
        Array,
        String,
        Number,
        Boolean,
        WeatherSystem: { mode: 'clear' },
    };
    sandbox.window = sandbox;
    vm.runInNewContext(code, sandbox);
    return { FarmFX: sandbox.FarmFX, sandbox };
}

describe('FarmFX 50-feature Canvas 2D visual engine', () => {
    /**
     * Validates that FarmFX renders nature, day/night, golden hour, rain/snow/rainbow,
     * houses, gyms, ripe/watered plants, shrines, and active pets without throwing
     * and keeps pooled particle count bounded at <= 140.
     */
    it('renders all environmental, building, and pet life FX cleanly within particle cap', () => {
        const { FarmFX, sandbox } = loadFarmFX();
        const { ctx, ops } = createMockContext();

        const game = {
            windowSizeScaled: { x: 480, y: 260 },
            pixelScale: 1,
            nightOverlayActive: false,
            season: 'spring',
            currentHour: 19, // Golden Hour
            decoration: [
                { category: 'lamp', pos: { x: 40, y: 60 } },
                { category: 'house', pos: { x: 100, y: 80 } },
                { category: 'pond', name: 'pond', pos: { x: 180, y: 120 }, size: { x: 32, y: 32 } },
                { category: 'small_misc', shrineType: 'fire', pos: { x: 240, y: 100 } },
            ],
            gyms: [{ pos: { x: 300, y: 90 } }],
            plants: [{ pos: { x: 60, y: 140 }, phase: 3, watered: true, index: 1 }],
            objects: [{ isRaidFlag: true, pos: { x: 140, y: 140 } }],
            pets: [
                { active: true, insideHouse: false, awayRaiding: false, pos: { x: 50, y: 100 }, type: 'electric', isShiny: true, isLeader: true, stamina: 20 },
                { active: true, insideHouse: false, awayRaiding: false, pos: { x: 64, y: 105 }, type: 'water', sleeping: false, stamina: 80 },
                { active: false, insideHouse: true, awayRaiding: false, pos: { x: 100, y: 80 }, type: 'fire', sleeping: true, stamina: 100 },
            ],
        };

        // Day / Golden Hour / Rain -> Clear (Rainbow) / Night cycle
        sandbox.WeatherSystem.mode = 'rain';
        for (let i = 0; i < 65; i++) {
            FarmFX.render(ctx, game);
        }
        sandbox.WeatherSystem.mode = 'clear';
        game.nightOverlayActive = true;
        game.currentHour = 23;
        for (let i = 0; i < 45; i++) {
            FarmFX.render(ctx, game);
        }
        sandbox.WeatherSystem.mode = 'snow';
        game.season = 'autumn';
        for (let i = 0; i < 20; i++) {
            FarmFX.render(ctx, game);
        }

        assert.ok(ops.length > 50, 'expected FarmFX to emit canvas draw operations');
        assert.ok(FarmFX._particles.length <= 140, `expected particle cap <= 140, got ${FarmFX._particles.length}`);
    });

    /**
     * Validates duel FX lifecycle (startDuel, launchAttack, triggerProtect, endDuel),
     * Pokéball beams, capture shake + Gotcha!, door flash, and wallet coin arcs.
     */
    it('runs duel, capture, beam, door flash, and wallet coin FX end-to-end', () => {
        const { FarmFX } = loadFarmFX();
        const { ctx, ops } = createMockContext();
        const game = { windowSizeScaled: { x: 480, y: 260 }, pixelScale: 1, nightOverlayActive: false };

        const leftPet = { pos: { x: 80, y: 120 } };
        const rightPet = { pos: { x: 240, y: 120 } };

        FarmFX.startDuel(leftPet, rightPet, 10000);
        FarmFX.launchAttack(leftPet, rightPet, { element: 'electric', damage: 28, effectiveness: 1.5, isCrit: true });
        FarmFX.triggerProtect(leftPet);
        FarmFX.triggerCaptureFX(160, 140, true);
        FarmFX.spawnDoorFlash(110, 90);
        FarmFX.spawnWalletCoins(60, 140, 4);

        for (let i = 0; i < 60; i++) {
            FarmFX.render(ctx, game);
        }
        FarmFX.endDuel(leftPet, rightPet);
        for (let i = 0; i < 25; i++) {
            FarmFX.render(ctx, game);
        }

        assert.ok(ops.some(op => op.includes('DODGE!')), 'expected DODGE! floating RPG text');
        assert.ok(ops.some(op => op.includes('Gotcha!')), 'expected Gotcha! capture floating text');
        assert.ok(ops.some(op => op.includes('CRIT!')), 'expected CRIT! damage text');
    });
});
