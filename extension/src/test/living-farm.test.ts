import { describe, it, expect } from 'vitest';
import { Pet } from '../models';
import {
    SPRINKLER_GOLD_COST,
    getBiomeAffinityBonus,
    resolveWorkspaceWeather,
    getHouseSpecializationBonus,
    isNightShiftBuffActive,
    recordPetBattleResult,
} from '../living-farm';

describe('Living Farm v2.0.0 mechanics', () => {
    it('evaluates biome affinity, live workspace weather, house specialization, and night shift buff', () => {
        expect(SPRINKLER_GOLD_COST).toBe(2500);
        expect(getBiomeAffinityBonus('beach', 'water')).toBe(1.10);
        expect(getBiomeAffinityBonus('beach', 'fire')).toBe(1.0);
        expect(resolveWorkspaceWeather(3, false)).toBe('rain');
        expect(resolveWorkspaceWeather(0, true)).toBe('rainbow');
        expect(resolveWorkspaceWeather(0, false)).toBe('clear');

        expect(getHouseSpecializationBonus('wood').staminaRegenMult).toBe(1.25);
        expect(getHouseSpecializationBonus('stone').defMult).toBe(1.10);
        expect(getHouseSpecializationBonus('tent').critBonusPct).toBe(5);

        expect(isNightShiftBuffActive(22, 'ghost')).toBe(true);
        expect(isNightShiftBuffActive(14, 'ghost')).toBe(false);
    });

    it('tracks per-Pokemon Pokédex battle record (wins, losses, KO streak, favorite move)', () => {
        const pet: Pet = { name: 'Sparky', specie: 'pikachu', color: 'yellow' };
        recordPetBattleResult(pet, true, 'Thunderbolt');
        recordPetBattleResult(pet, true, 'Thunderbolt');
        expect(pet.battleRecord).toEqual({ wins: 2, losses: 0, koStreak: 2, favoriteMove: 'Thunderbolt' });
        recordPetBattleResult(pet, false);
        expect(pet.battleRecord?.koStreak).toBe(0);
        expect(pet.battleRecord?.losses).toBe(1);
    });
});
