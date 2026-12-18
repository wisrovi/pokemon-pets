import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getDailyMerchantDeals, UTILITY_HELD_ITEMS, Consumables } from '../game-data';
import { getPetLevel, getCombatStats, grantPetXp, resolveEggHatchNature } from '../models';
import { computePlantPhase, GREENHOUSE_MULTIPLIER } from '../plant-growth';
import { isConventionalCommitMessage } from '../coding-rewards';

const ROOT = join(__dirname, '..', '..');

describe('Phase 2 E2E Integration & Feature Contracts', () => {
    /**
     * Verifies that all Phase 2 webview UI controls exist in media/main.html
     * and are referenced in media/main.js.
     */
    it('wires all Phase 2 UI controls between main.html and main.js', () => {
        const html = readFileSync(join(ROOT, 'media', 'main.html'), 'utf8');
        const js = readFileSync(join(ROOT, 'media', 'main.js'), 'utf8');
        const pkg = readFileSync(join(ROOT, 'package.json'), 'utf8');

        const requiredIds = [
            'actionsDecorBtn',
            'actionsTournamentBtn',
            'actionsFullscreenBtn',
            'actionsTrainerCardBtn',
            'actionsEggBtn',
            'actionsWaterBtn',
            'actionsFocusBtn',
            'petHudLeaderBtn',
        ];
        for (const id of requiredIds) {
            expect(html).toContain(`id="${id}"`);
            expect(js).toContain(id);
        }

        const settingsProps = [
            'defaultBallTier',
            'weather',
            'season',
            'timeOfDayMode',
            'gameSpeed',
            'soundSfx',
            'loFiBgm',
        ];
        for (const prop of settingsProps) {
            expect(pkg).toContain(`"pokemon-pets.${prop}"`);
            expect(js).toContain(prop);
        }
    });

    /**
     * Verifies that utility held items, daily merchant deals, XP combat stats,
     * Everstone egg inheritance, greenhouse multiplier, and Conventional Commit
     * detection all interoperate cleanly.
     */
    it('validates backend Phase 2 gameplay helpers end-to-end', () => {
        for (const id of UTILITY_HELD_ITEMS) {
            expect(Consumables.some(c => c.id === id)).toBe(true);
        }
        const deals = getDailyMerchantDeals(new Date(2026, 11, 16));
        expect(deals).toHaveLength(3);

        const pet = { name: 'Eevee', specie: 'eevee', color: 'gen1', level: 2, xp: 90, nature: 'Curious' as const };
        const res = grantPetXp(pet, 25);
        expect(res.leveledUp).toBe(true);
        expect(getPetLevel(pet)).toBe(3);
        expect(getCombatStats(pet).spd).toBeGreaterThan(getCombatStats(pet).def);

        const hatch = resolveEggHatchNature([{ ...pet, heldItem: 'everstone' }], 'Lazy');
        expect(hatch).toEqual({ nature: 'Curious', inherited: true });

        const now = 1_700_000_000_000;
        const plant = { x: 10, y: 10, plantId: 'oran_berry_plant', phase: 0, phaseStartTime: new Date(now).toISOString() };
        const pType = { id: 'oran_berry_plant', name: 'Oran', price: 100, description: '', producesId: 'oran_berry', harvestType: 'repeatable' as const, growthHours: [1, 1, 1, 1, 1], minFruits: 1, maxFruits: 2, size: [16, 32] as [number, number], spriteOffset: [0, 0] as [number, number], phaseStep: [16, 0] as [number, number] };
        const boosted = computePlantPhase(plant, pType, now + GREENHOUSE_MULTIPLIER * 3_600_000, true);
        expect(boosted.phase).toBe(1);

        expect(isConventionalCommitMessage('[FEATURE] Complete Phase 2')).toBe(true);
    });
});
