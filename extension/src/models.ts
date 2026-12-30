import type { QuickPickItem } from 'vscode';

/** Current save-file schema version (bump when the format changes incompatibly). */
export const SAVE_VERSION = 1;

/** Hard cap on candy fed to a single pet (level display caps at 100). */
export const MAX_CANDY_FED = 1000;

export type PetNature = 'Energetic' | 'Lazy' | 'Curious' | 'Shy' | 'Builder';
export const PET_NATURES: readonly PetNature[] = ['Energetic', 'Lazy', 'Curious', 'Shy', 'Builder'];
export type PetAura = 'none' | 'gold' | 'flame' | 'starlight';

export type Pet = {
    name: string;
    specie: string;
    color: string;
    form?: string;
    sprite?: string;
    spriteSize?: 32 | 48;
    candyFed?: number;
    level?: number;
    xp?: number;
    hp?: number;
    stamina?: number;
    friendship?: number;
    heldItem?: string;
    nature?: PetNature;
    isShiny?: boolean;
    /** True when this Pokémon is marked as the player's personal Raider for team cross-garden battles. */
    isRaider?: boolean;
    /** True when this Pokémon is assigned to the Boss Slayer Vanguard (mutually exclusive with Arena Leader & Gym Defender). */
    isBossSlayer?: boolean;
    /** True when this Pokémon is the active coding Buddy XP Link target. */
    isBuddy?: boolean;
    /** Battle record tracked per Pokémon for the Pokédex Battle Record. */
    battleRecord?: {
        wins: number;
        losses: number;
        koStreak: number;
        favoriteMove?: string;
    };
    /** Epoch timestamp until which this Pokémon has the Well-Rested night-house bonus. */
    restedUntilMs?: number;
    /** Purely cosmetic visual aura in Garden and El Sendero (zero combat stat impact). */
    aura?: PetAura;
};

/** Returns the effective level (0-100) from explicit XP level and candyFed. */
export function getPetLevel(pet: Pet): number {
    return Math.min(100, Math.max(pet.level ?? 0, pet.candyFed ?? 0));
}

/** Returns combat stats derived from level, nature, and shiny status. */
export function getCombatStats(pet: Pet): { level: number; xp: number; xpToNext: number; atk: number; def: number; spd: number } {
    const level = getPetLevel(pet);
    const xp = Math.max(0, Math.floor(pet.xp ?? 0));
    const shinyBonus = pet.isShiny ? 2 : 0;
    const atk = 10 + level * 2 + (pet.nature === 'Energetic' ? 3 : 0) + shinyBonus;
    const def = 10 + level * 2 + (pet.nature === 'Builder' || pet.nature === 'Lazy' ? 3 : 0) + shinyBonus;
    const spd = 10 + level * 2 + (pet.nature === 'Curious' || pet.nature === 'Energetic' ? 3 : 0) + shinyBonus;
    return { level, xp, xpToNext: 100, atk, def, spd };
}

/** Grants XP to a pet and levels up every 100 XP (capped at Lv.100). */
export function grantPetXp(pet: Pet, amount: number): { leveledUp: boolean; newLevel: number } {
    const safeAmount = Math.max(0, Math.floor(amount));
    const startLevel = getPetLevel(pet);
    if (startLevel >= 100) {
        pet.level = 100;
        pet.xp = 0;
        return { leveledUp: false, newLevel: 100 };
    }
    let totalXp = Math.max(0, Math.floor(pet.xp ?? 0)) + safeAmount;
    let level = startLevel;
    while (totalXp >= 100 && level < 100) {
        totalXp -= 100;
        level++;
    }
    if (level >= 100) { totalXp = 0; }
    pet.level = level;
    pet.xp = totalXp;
    return { leveledUp: level > startLevel, newLevel: level };
}

/** Resolves an egg's hatched nature: inherits from any Everstone holder in the garden if present. */
export function resolveEggHatchNature(pets: Pet[], fallback?: PetNature): { nature: PetNature; inherited: boolean } {
    const holder = pets.find(p => p.heldItem === 'everstone' && p.nature);
    if (holder?.nature) {
        return { nature: holder.nature, inherited: true };
    }
    const chosen = fallback ?? PET_NATURES[Math.floor(Math.random() * PET_NATURES.length)];
    return { nature: chosen, inherited: false };
}

/** Returns the maximum HP for a pet based on its level. */
export function getMaxHp(pet: Pet): number {
    const level = getPetLevel(pet);
    return 50 + level * 2;
}

/** Returns the maximum stamina for a pet based on its level. */
export function getMaxStamina(pet: Pet): number {
    const level = getPetLevel(pet);
    return 50 + level * 2;
}

export type Decoration = {
    x: number;
    y: number;
    category: string;
    name: string;
    note?: string;
};

export type GardenLayoutSlot = {
    name: string;
    decoration: Decoration[];
};

export type BallTier = 'poke' | 'great' | 'ultra' | 'master' | 'prismatic';

export const PRISMATIC_BALL_SPRITE_COIN_COST = 25;

export const EPIC_LEGENDARY_SPECIES = [
    'Mewtwo', 'Rayquaza', 'Mew', 'Articuno', 'Zapdos', 'Moltres',
    'Raikou', 'Entei', 'Suicune', 'Lugia', 'Ho-Oh', 'Dialga', 'Palkia', 'Giratina',
] as const;

/**
 * Computes epic Shiny capture probability by Poké Ball tier:
 * - poke / great / ultra: 0.2% (0.002)
 * - master: 0.65% (0.0065)
 * - prismatic: 1.5% (0.015)
 */
export function getEpicShinyProbability(ballType: BallTier): number {
    if (ballType === 'prismatic') { return 0.015; }
    if (ballType === 'master') { return 0.0065; }
    return 0.002;
}

/**
 * Resolves whether a wild capture triggers an Epic Legendary Shiny roll.
 */
export function resolveEpicShinyCapture(ballType: BallTier, roll: number = Math.random()): { isEpicShiny: boolean; probability: number } {
    const probability = getEpicShinyProbability(ballType);
    return { isEpicShiny: roll < probability, probability };
}

export type CapturedBall = {
    id: string;
    x: number;
    y: number;
    pet: Pet;
    ballType?: BallTier;
};

export type PokemonHouse = {
    id: string;
    x: number;
    y: number;
    ownerName: string;
    style: 'wood' | 'stone' | 'tent';
    progress: number;   // 0..100 (100 = built)
    level: number;      // 1..3
};

export type PokemonGym = {
    id: string;
    x: number;
    y: number;
    name: string;
    level: number;          // 1..3
    assignedPets: string[]; // up to 3 pet names
    prestige: number;
    wins: number;
    medals: number;
};

export type PokemonEgg = {
    id: string;
    x: number;
    y: number;
    specie: string;
    steps: number;
    requiredSteps: number;
    isShiny?: boolean;
};

export type PlantInstance = {
    x: number;
    y: number;
    plantId: string;
    /** Current growth phase (0 = seed, 1 = sprout, 2 = blossom, 3 = fruit, 4 = ripe/harvestable). */
    phase: number;
    /** ISO timestamp when the current phase started. */
    phaseStartTime: string;
    /** Applied mulch modifier (undefined = none). 'stable_mulch' is legacy - removed from the shop but kept so old saves stay valid. */
    mulch?: 'growth_mulch' | 'damp_mulch' | 'stable_mulch' | 'gooey_mulch';
    /** ISO timestamp when mulch was applied (used for growth_mulch 1h expiry). */
    mulchAppliedAt?: string;
};

/** All mulch ids accepted in save data (includes the legacy stable_mulch). */
export const VALID_MULCH_IDS: ReadonlySet<string> = new Set(['growth_mulch', 'damp_mulch', 'stable_mulch', 'gooey_mulch']);

export type StreakData = {
    currentStreak: number;
    lastClaimDate: string;      // ISO date string (YYYY-MM-DD)
    longestStreak: number;
    totalRewardsClaimed: number;
};

export type TelemetryData = {
    pokemonAdded: { [specie: string]: number };
    pokemonEvolved: { [specie: string]: number };
    candyFed: number;
    wildPokemonCaught: number;
    decorationsPlaced: number;
    goldEarned: number;
    goldSpent: number;
    sessionsCount: number;
    lastSessionDate: string;    // ISO date string (YYYY-MM-DD)
};

export type Inventory = {
    [consumableId: string]: number;
};

/** Always-on progress tracking that powers achievements/badges. */
export type ProgressData = {
    /** Named lifetime counters (candy fed, berries harvested, …). */
    counters: Record<string, number>;
    /** Lowercased form names ever owned (value is always 1). */
    formsOwned: Record<string, number>;
    /** Achievement id → ISO date it was unlocked. */
    unlocked: Record<string, string>;
};

/** Monthly daily-reward calendar state. */
export type CalendarData = {
    /** 'YYYY-MM' of the month being tracked; resets on rollover. */
    month: string;
    /** Days of the month (1-based) already claimed. */
    claimedDays: number[];
};

/** Fresh progress data (single source of truth for the shape). */
export function defaultProgress(): ProgressData {
    return { counters: {}, formsOwned: {}, unlocked: {} };
}

/** Fresh calendar data. */
export function defaultCalendar(): CalendarData {
    return { month: '', claimedDays: [] };
}

export type VirtualFenceRect = {
    x: number;
    y: number;
    w: number;
    h: number;
};

export type GymBattleHistoryEntry = {
    battleId: string;
    opponent: string;
    won: boolean;
    spriteCoinsDelta: number;
    goldDelta: number;
    timestamp: string;
};

export type GoldExchangeState = {
    date: string;
    dailyCount: number;
    lifetimeCount: number;
};

export class Save {
    public version: number = SAVE_VERSION;
    public money: number = 0;
    public pets: Pet[] = [];
    public capturedBalls: CapturedBall[] = [];
    public storedBalls: Pet[] = [];
    public houses: PokemonHouse[] = [];
    public gyms: PokemonGym[] = [];
    public eggs: PokemonEgg[] = [];
    public raidStars: number = 0;
    public defenseMedals: number = 0;
    public spriteCoins: number = 0;
    public prismaticBalls?: number = 0;
    public unlockedExtendedSpecies: string[] = [];
    public arenaCharge: number = 0;
    public gymCharge: number = 0;
    public bossCharge: number = 0;
    public gymAutoAccept: boolean = false;
    public gymHistory: GymBattleHistoryEntry[] = [];
    public goldExchange?: GoldExchangeState;
    public cashbackGoldSpent?: number = 0;
    public prestigeLevel?: number = 0;
    public autoHarvestCharges?: number = 0;
    public importedBackupIds?: string[];
    public consumedMcpEventIds?: string[];
    public virtualFence: VirtualFenceRect | null = null;
    public decoration: Decoration[] = [];
    public layoutSlots: (GardenLayoutSlot | null)[] = [null, null, null];
    public plants: PlantInstance[] = [];
    public inventory: Inventory = {};
    public autoFeed: boolean = false;
    public progress: ProgressData = defaultProgress();
    public calendar: CalendarData = defaultCalendar();
    public streak: StreakData = {
        currentStreak: 0,
        lastClaimDate: '',
        longestStreak: 0,
        totalRewardsClaimed: 0,
    };
    public telemetry: TelemetryData = {
        pokemonAdded: {},
        pokemonEvolved: {},
        candyFed: 0,
        wildPokemonCaught: 0,
        decorationsPlaced: 0,
        goldEarned: 0,
        goldSpent: 0,
        sessionsCount: 0,
        lastSessionDate: '',
    };
}

export class PetItem implements QuickPickItem {
    public index: number;
    public label: string;
    public description: string;

    constructor(index: number, name: string, description: string) {
        this.index = index;
        this.label = name;
        this.description = description;
    }
}

/** Normalizes optional pet fields for webview rendering. */
export function normalizePet(pet: Pet): { form: string; sprite: string; spriteSize: 32 | 48 } {
    const form = typeof pet.form === 'string' ? pet.form : pet.specie;
    const sprite = typeof pet.sprite === 'string'
        ? pet.sprite
        : form.toLowerCase().replaceAll(' ', '_');
    const spriteSize: 32 | 48 = pet.spriteSize === 48 ? 48 : 32;
    return { form, sprite, spriteSize };
}
