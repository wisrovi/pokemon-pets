import * as assert from 'assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';
import { describe, it } from 'vitest';
import { createSeededRng, getPokemonElementTypes, getTypeEffectiveness, isFlyingSpecies, resolveElementalCombat } from '../elemental';
import { KeystrokeFlowTracker } from '../flow-tracker';

function loadNavigationClass(): any {
    const navPath = path.resolve(__dirname, '../../media/core/navigation.js');
    const code = fs.readFileSync(navPath, 'utf8');
    const sandbox: Record<string, any> = {};
    vm.createContext(sandbox);
    vm.runInContext(`${code}\nthis.Navigation = Navigation;`, sandbox);
    return sandbox.Navigation;
}

describe('Elemental combat, Flow tracker, and Flying navigation', () => {
    /**
     * Validates elemental type lookup and effectiveness multipliers:
     * - Water-type attacks deal 1.5x against Fire-type defenders
     * - Fire-type attacks deal 0.75x against Water-type defenders
     */
    it('computes elemental type effectiveness accurately', () => {
        assert.deepStrictEqual(getPokemonElementTypes('charizard'), ['fire', 'flying']);
        assert.strictEqual(isFlyingSpecies('charizard'), true);
        assert.strictEqual(isFlyingSpecies('pikachu'), false);
        assert.strictEqual(getTypeEffectiveness('water', ['fire']), 1.5);
        assert.strictEqual(getTypeEffectiveness('fire', ['water']), 0.75);
    });

    /**
     * Validates multi-turn elemental combat resolution for team raids:
     * - Produces turn-by-turn HP rounds
     * - Applies Well-Rested night-house defensive bonus (+15%)
     * - Grants positive XP to both attacker and defender
     */
    it('resolves elemental team raid combat with rested buff and XP gains', () => {
        const result = resolveElementalCombat(
            { specie: 'cyndaquil', power: 40 },
            { specie: 'bulbasaur', power: 40, restedBuff: true },
            () => 0.5,
        );
        assert.ok(result.rounds.length >= 1);
        assert.strictEqual(result.attackerElement, 'fire');
        assert.strictEqual(result.defenderElement, 'grass');
        assert.strictEqual(result.attackerEffectiveness, 1.5);
        assert.ok(result.attackerXpGain > 0 && result.defenderXpGain > 0);
    });

    /**
     * Validates sliding-window keystroke velocity tracking for Flow Mode:
     * - Stays inactive below threshold
     * - Activates Flow Mode and awards bonusXp once velocity threshold is reached
     */
    it('activates Flow Mode when keystroke velocity reaches threshold', () => {
        const tracker = new KeystrokeFlowTracker(3, 10);
        tracker.recordKeystrokes(3);
        const low = tracker.evaluateWindow();
        assert.strictEqual(low.inFlow, false);
        assert.strictEqual(low.bonusXp, 0);

        tracker.recordKeystrokes(18);
        const high = tracker.evaluateWindow();
        assert.strictEqual(high.inFlow, true);
        assert.ok(high.bonusXp >= 2);
        assert.ok(high.multiplier >= 1.5);
    });

    /**
     * Validates that non-water flying species still collide with bushes/fences,
     * water tiles, and tall structures (no walking on water or clipping shrubs).
     */
    it('blocks non-water flying species from water, bushes, and tall structures', () => {
        const Navigation = loadNavigationClass();
        assert.strictEqual(Navigation.isFlyingSpecies('pidgeot'), true);
        const decors = [
            { active: true, sortingLayer: 0, pos: { x: 16, y: 16 }, size: { x: 16, y: 16 }, isWater: false },
            { active: true, sortingLayer: -1, pos: { x: 40, y: 16 }, size: { x: 16, y: 16 }, isWater: true },
            { active: true, sortingLayer: 0, pos: { x: 80, y: 16 }, size: { x: 48, y: 48 }, isWater: false },
        ];
        const landObs = Navigation.getObstacleRects(decors, { allowWater: false, allowFlying: false });
        const flyObs = Navigation.getObstacleRects(decors, { allowWater: false, allowFlying: true });
        assert.strictEqual(landObs.length, 3);
        assert.strictEqual(flyObs.length, 3);
    });

    /**
     * Validates that resolveElementalCombat assigns arena weather, triggers an automatic
     * ultimate attack at <= 35% HP, and awards underdogBonus when a lower-power pet wins.
     */
    it('supports arena weather, ultimate attacks, coding buff, and underdog bonus', () => {
        const result = resolveElementalCombat(
            { specie: 'squirtle', power: 25, codingBuff: true },
            { specie: 'charmander', power: 35 },
            () => 0.3,
        );
        assert.ok(['clear', 'rain', 'sun', 'storm'].includes(result.weather));
        assert.ok(result.rounds.some(r => r.isUltimate === true && typeof r.ultimateName === 'string'));
        if (!result.defenderWon) {
            assert.strictEqual(result.underdogBonus, 250);
        }
    });

    /**
     * Validates that createSeededRng(raidId) guarantees identical combat outcomes, rounds,
     * and weather across independent calls so attacker and defender never disagree on the winner.
     */
    it('produces identical deterministic combat outcomes for the same raidId seed', () => {
        const seed = 'lan_1766510000000_abc12';
        const atk = { specie: 'charizard', power: 42, codingBuff: true, critBonus: 0.05 };
        const def = { specie: 'venusaur', power: 42, restedBuff: true };

        const runA = resolveElementalCombat(atk, def, createSeededRng(seed));
        const runB = resolveElementalCombat(atk, def, createSeededRng(seed));

        assert.deepStrictEqual(runA, runB);
    });
});
