import { Pet, PokemonHouse } from './models';

export type GardenBiomeId = 'meadow' | 'beach' | 'snow' | 'mystic_forest' | 'stadium';

export const MAX_ACTIVE_BIOMES = 3;
export const SPRINKLER_GOLD_COST = 2500;

const BIOME_ELEMENT_AFFINITY: Record<GardenBiomeId, string[]> = {
    meadow: ['grass', 'bug', 'normal'],
    beach: ['water', 'electric'],
    snow: ['ice', 'steel'],
    mystic_forest: ['psychic', 'ghost', 'fairy', 'dark'],
    stadium: ['fighting', 'fire', 'dragon'],
};

export function getBiomeAffinityBonus(biome: GardenBiomeId, elementType: string): number {
    const allowed = BIOME_ELEMENT_AFFINITY[biome] ?? [];
    return allowed.includes(elementType.toLowerCase()) ? 1.10 : 1.0;
}

export function resolveWorkspaceWeather(diagnosticsErrors: number, testsJustPassed: boolean): 'rain' | 'rainbow' | 'clear' {
    if (diagnosticsErrors > 0) {
        return 'rain';
    }
    if (testsJustPassed) {
        return 'rainbow';
    }
    return 'clear';
}

export function getHouseSpecializationBonus(style: PokemonHouse['style']): {
    staminaRegenMult: number;
    defMult: number;
    critBonusPct: number;
    spdMult: number;
} {
    if (style === 'stone') {
        return { staminaRegenMult: 1.0, defMult: 1.10, critBonusPct: 0, spdMult: 1.0 };
    }
    if (style === 'tent') {
        return { staminaRegenMult: 1.0, defMult: 1.0, critBonusPct: 5, spdMult: 1.05 };
    }
    return { staminaRegenMult: 1.25, defMult: 1.0, critBonusPct: 0, spdMult: 1.0 };
}

export function isNightShiftBuffActive(hour: number, elementType: string): boolean {
    const isNight = hour >= 20 || hour < 6;
    if (!isNight) { return false; }
    return ['ghost', 'dark', 'fairy'].includes(elementType.toLowerCase());
}

export function recordPetBattleResult(pet: Pet, won: boolean, moveName?: string): void {
    if (!pet.battleRecord) {
        pet.battleRecord = { wins: 0, losses: 0, koStreak: 0 };
    }
    if (won) {
        pet.battleRecord.wins += 1;
        pet.battleRecord.koStreak += 1;
    } else {
        pet.battleRecord.losses += 1;
        pet.battleRecord.koStreak = 0;
    }
    if (moveName) {
        pet.battleRecord.favoriteMove = moveName;
    }
}
