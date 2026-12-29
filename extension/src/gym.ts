import { createSeededRng, resolveElementalCombat } from './elemental';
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
            goldReward: 10 * gym.level + (medalEarned ? 25 : 0),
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

export type GymFighterSnapshot = {
    name: string;
    specie: string;
    level: number;
    power: number;
    isShiny?: boolean;
};

export type GymPvpRound = {
    round: number;
    challengerFighter: GymFighterSnapshot;
    defenderFighter: GymFighterSnapshot;
    winner: 'challenger' | 'defender';
    challengerHpPct: number;
    defenderHpPct: number;
};

export type GymPvpBattleResult = {
    battleId: string;
    challengerOwner: string;
    defenderOwner: string;
    challengerGymName: string;
    defenderGymName: string;
    challengerGymLevel: number;
    defenderGymLevel: number;
    winnerSide: 'challenger' | 'defender';
    rounds: GymPvpRound[];
    goldLoot: number;
    winnerSpriteCoins: number;
    winnerXpPerDefender: number;
    loserXpPerDefender: number;
    prestigeDelta: number;
};

/**
 * Computes safe gold loot (10% of loser gold, clamped to [50, 250], or full
 * balance when loser has < 50G, never negative).
 */
export function computeGymGoldLoot(loserGold: number): number {
    if (!Number.isFinite(loserGold) || loserGold <= 0) { return 0; }
    const safe = Math.floor(loserGold);
    return Math.min(safe, 250, Math.max(50, Math.round(safe * 0.1)));
}

/**
 * Builds up to 3 GymFighterSnapshot entries for a Gym's assigned defenders.
 */
export function buildGymFighterTeam(gym: PokemonGym, pets: Pet[]): GymFighterSnapshot[] {
    const assigned = pets.filter(p => gym.assignedPets.includes(p.name)).slice(0, GYM_MAX_DEFENDERS);
    return assigned.map(pet => {
        const stats = getCombatStats(pet);
        const level = getPetLevel(pet);
        const power = Math.max(20, stats.atk + stats.def + Math.round(getMaxHp(pet) * 0.4) + level * 2);
        return {
            name: pet.name,
            specie: pet.specie,
            level,
            power,
            isShiny: Boolean(pet.isShiny),
        };
    });
}

/**
 * Simulates a deterministic 3v3 relay PvP battle between two charged Gyms.
 * Winner earns 2x Sprite Coins + gold loot; loser loses capped gold and gains consolation XP.
 */
export function simulateGymPvpBattle(params: {
    battleId: string;
    challengerOwner: string;
    defenderOwner: string;
    challengerGymName: string;
    defenderGymName: string;
    challengerGymLevel: number;
    defenderGymLevel: number;
    challengerTeam: GymFighterSnapshot[];
    defenderTeam: GymFighterSnapshot[];
    challengerGold: number;
    defenderGold: number;
}): GymPvpBattleResult {
    const rng = createSeededRng(params.battleId);
    const cTeam = params.challengerTeam.slice(0, GYM_MAX_DEFENDERS);
    const dTeam = params.defenderTeam.slice(0, GYM_MAX_DEFENDERS);
    const cLevel = Math.max(1, Math.min(GYM_MAX_LEVEL, Math.floor(params.challengerGymLevel || 1)));
    const dLevel = Math.max(1, Math.min(GYM_MAX_LEVEL, Math.floor(params.defenderGymLevel || 1)));
    const cMult = 1 + (cLevel - 1) * 0.15;
    const dMult = 1 + (dLevel - 1) * 0.15;

    let ci = 0;
    let di = 0;
    let cCarry = 1;
    let dCarry = 1;
    const rounds: GymPvpRound[] = [];

    while (ci < cTeam.length && di < dTeam.length && rounds.length < 6) {
        const cf = cTeam[ci];
        const df = dTeam[di];
        const combat = resolveElementalCombat(
            { specie: cf.specie, power: Math.max(10, Math.round(cf.power * cMult * cCarry)) },
            { specie: df.specie, power: Math.max(10, Math.round(df.power * dMult * dCarry)) },
            rng,
        );
        const winner: 'challenger' | 'defender' = combat.defenderWon ? 'defender' : 'challenger';
        const lastRound = combat.rounds[combat.rounds.length - 1];
        const cHpPct = lastRound ? Math.max(0, Math.min(100, lastRound.attackerHpPct)) : (winner === 'challenger' ? 60 : 0);
        const dHpPct = lastRound ? Math.max(0, Math.min(100, lastRound.defenderHpPct)) : (winner === 'defender' ? 60 : 0);

        rounds.push({
            round: rounds.length + 1,
            challengerFighter: cf,
            defenderFighter: df,
            winner,
            challengerHpPct: winner === 'challenger' ? Math.max(15, cHpPct) : 0,
            defenderHpPct: winner === 'defender' ? Math.max(15, dHpPct) : 0,
        });

        if (winner === 'challenger') {
            di++;
            dCarry = 1;
            cCarry = Math.max(0.45, Math.min(1, (cHpPct || 50) / 100));
        } else {
            ci++;
            cCarry = 1;
            dCarry = Math.max(0.45, Math.min(1, (dHpPct || 50) / 100));
        }
    }

    const winnerSide: 'challenger' | 'defender' = (ci < cTeam.length && di >= dTeam.length) ? 'challenger' : 'defender';
    const loserGold = winnerSide === 'challenger' ? params.defenderGold : params.challengerGold;
    const loserGymLevel = winnerSide === 'challenger' ? dLevel : cLevel;
    const goldLoot = computeGymGoldLoot(loserGold);
    const winnerSpriteCoins = 2 * loserGymLevel; // 2x normal Arena reward (2 / 4 / 6)

    return {
        battleId: params.battleId,
        challengerOwner: params.challengerOwner,
        defenderOwner: params.defenderOwner,
        challengerGymName: params.challengerGymName,
        defenderGymName: params.defenderGymName,
        challengerGymLevel: cLevel,
        defenderGymLevel: dLevel,
        winnerSide,
        rounds,
        goldLoot,
        winnerSpriteCoins,
        winnerXpPerDefender: 15 * loserGymLevel,
        loserXpPerDefender: 5,
        prestigeDelta: 15,
    };
}
