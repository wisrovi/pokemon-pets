import { getCombatStats, getMaxHp, getPetLevel, Pet, PokemonGym } from './models';

export const GYM_BUILD_COST = 500;
export const GYM_DEMOLISH_REFUND = 250;
export const GYM_MAX_COUNT = 2;
export const GYM_MAX_DEFENDERS = 3;
export const GYM_MAX_LEVEL = 3;

const NPC_CHALLENGERS = [
    'Ace Trainer Leo',
    'Ranger Maya',
    'Veteran Kai',
    'Rival Iris',
    'Blackbelt Takeshi',
    'Hex Maniac Luna',
    'Dragon Tamer Axel',
];

export type GymChallengeResult = {
    won: boolean;
    challengerName: string;
    defenderPower: number;
    challengerPower: number;
    goldReward: number;
    xpPerDefender: number;
    prestigeDelta: number;
    medalEarned: boolean;
};

/** Returns the gold cost to upgrade a gym from its current level, or 0 if maxed. */
export function getGymUpgradeCost(currentLevel: number): number {
    if (currentLevel >= GYM_MAX_LEVEL) { return 0; }
    return currentLevel === 1 ? 400 : 800;
}

/** Computes combined combat power of all active pets assigned to a gym. */
export function computeGymDefenderPower(gym: PokemonGym, pets: Pet[]): number {
    const assigned = pets.filter(p => gym.assignedPets.includes(p.name));
    if (assigned.length === 0) { return 0; }
    let power = 0;
    for (const pet of assigned) {
        const stats = getCombatStats(pet);
        const level = getPetLevel(pet);
        power += stats.atk + stats.def + Math.round(getMaxHp(pet) * 0.4) + level * 2;
    }
    return Math.round(power * (1 + (gym.level - 1) * 0.15));
}

/** Simulates an NPC challenger attack against a Pokémon Gym. */
export function simulateGymChallenge(
    gym: PokemonGym,
    pets: Pet[],
    rng: () => number = Math.random,
): GymChallengeResult {
    const defenderPower = computeGymDefenderPower(gym, pets);
    const challengerIdx = Math.floor(rng() * NPC_CHALLENGERS.length) % NPC_CHALLENGERS.length;
    const challengerName = NPC_CHALLENGERS[challengerIdx];

    if (defenderPower <= 0) {
        return {
            won: false,
            challengerName,
            defenderPower: 0,
            challengerPower: 30,
            goldReward: 0,
            xpPerDefender: 0,
            prestigeDelta: 0,
            medalEarned: false,
        };
    }

    const difficultyFactor = 0.72 + rng() * 0.45;
    const baseChallenger = Math.max(25, Math.round(defenderPower * difficultyFactor));
    const won = defenderPower >= baseChallenger;

    if (won) {
        const nextWins = gym.wins + 1;
        const medalEarned = nextWins % 3 === 0;
        return {
            won: true,
            challengerName,
            defenderPower,
            challengerPower: baseChallenger,
            goldReward: 25 * gym.level + (medalEarned ? 50 : 0),
            xpPerDefender: 12 * gym.level,
            prestigeDelta: 10,
            medalEarned,
        };
    }

    return {
        won: false,
        challengerName,
        defenderPower,
        challengerPower: baseChallenger,
        goldReward: 5,
        xpPerDefender: 5,
        prestigeDelta: 2,
        medalEarned: false,
    };
}
