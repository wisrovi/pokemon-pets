import { Pet, PokemonGym, getCombatStats } from './models';

export type PetCombatRole = 'arena_leader' | 'gym_defender' | 'boss_slayer' | 'none';

export interface WeeklyBossTemplate {
    specie: string;
    name: string;
    element: string;
    maxHp: number;
}

export const WEEKLY_BOSS_POOL: WeeklyBossTemplate[] = [
    { specie: 'mewtwo', name: 'Mewtwo-X', element: 'psychic', maxHp: 1000 },
    { specie: 'rayquaza', name: 'Rayquaza-X', element: 'dragon', maxHp: 1100 },
    { specie: 'giratina', name: 'Giratina-O', element: 'ghost', maxHp: 1150 },
    { specie: 'lugia', name: 'Lugia-Shadow', element: 'psychic', maxHp: 1050 },
    { specie: 'arceus', name: 'Arceus-Prime', element: 'normal', maxHp: 1200 },
    { specie: 'darkrai', name: 'Darkrai-Eclipse', element: 'dark', maxHp: 1000 },
    { specie: 'dialga', name: 'Dialga-Chrono', element: 'steel', maxHp: 1150 },
    { specie: 'groudon', name: 'Groudon-Primal', element: 'fire', maxHp: 1100 },
    { specie: 'kyogre', name: 'Kyogre-Primal', element: 'water', maxHp: 1100 },
    { specie: 'deoxys', name: 'Deoxys-Atk', element: 'psychic', maxHp: 950 },
    { specie: 'charizard', name: 'Charizard-Mega', element: 'fire', maxHp: 950 },
    { specie: 'dragonite', name: 'Dragonite-Titan', element: 'dragon', maxHp: 1000 },
];

/**
 * Returns the ISO Monday date key (`YYYY-MM-DD` of the current week's Monday in UTC),
 * so every Monday at 00:00 UTC a new weekly Boss rotation begins.
 */
export function getMondayWeekKey(nowMs = Date.now()): string {
    const d = new Date(nowMs);
    const day = d.getUTCDay(); // 0 = Sun, 1 = Mon, ...
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diffToMonday));
    return monday.toISOString().slice(0, 10);
}

/**
 * Deterministically selects a weekly Boss for the given Monday week key and LAN/team seed.
 * All peers on the same LAN/team compute the exact same Boss every Monday.
 */
export function getWeeklyBossForDate(
    nowMs = Date.now(),
    teamSeed = 'LAN',
): WeeklyBossTemplate & { weekKey: string } {
    const weekKey = getMondayWeekKey(nowMs);
    const key = `${weekKey}:${(teamSeed || 'LAN').trim().toUpperCase()}`;
    let hash = 2166136261;
    for (let i = 0; i < key.length; i++) {
        hash ^= key.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    const idx = Math.abs(hash) % WEEKLY_BOSS_POOL.length;
    return { weekKey, ...WEEKLY_BOSS_POOL[idx] };
}

export type BossQualityGate =
    | 'docker_coverage_80'
    | 'tdd_green'
    | 'pylint_93'
    | 'pre_commit_pass'
    | 'pomodoro_complete';

export const BOSS_QUALITY_CHARGE: Record<BossQualityGate, number> = {
    docker_coverage_80: 25,
    tdd_green: 25,
    pylint_93: 20,
    pre_commit_pass: 20,
    pomodoro_complete: 15,
};

export type TalentBranch = 'architect' | 'farmer' | 'commander';

export interface DeveloperTalentState {
    architectTier: number; // 0..3: QA gates grant +15% charge / tier
    farmerTier: number;    // 0..3: harvest & gold yields +10% / tier
    commanderTier: number; // 0..3: Squad synergy & Slayer DMG +10% / tier
}

export interface BossSlayerCombatant {
    name: string;
    hp: number;
    maxHp: number;
    energy: number;
    atk: number;
}

export interface BossEncounterState {
    bossName: string;
    bossLevel: number;
    weaknessType: string;
    hp: number;
    maxHp: number;
    phase: 1 | 2 | 3;
    slayers: BossSlayerCombatant[];
    activeSlayerIdx: number;
    qualityChain: number;
    shieldUntilMs: number;
    gatesPassed: number;
    damageByTrainer: Record<string, number>;
    lastHitBy?: string;
    defeated: boolean;
}

/**
 * Determines a pet's exclusive combat role (`★ Arena Leader`, `🛡️ Gym Defender`, or `⚡ Boss Slayer`).
 */
export function getPetCombatRole(pet: Pet, gyms: PokemonGym[]): PetCombatRole {
    if (pet.isRaider) { return 'arena_leader'; }
    const isDefender = gyms.some((g) => Array.isArray(g.assignedPets) && g.assignedPets.includes(pet.name));
    if (isDefender) { return 'gym_defender'; }
    if (pet.isBossSlayer) { return 'boss_slayer'; }
    return 'none';
}

/**
 * Assigns an exclusive role to a pet, clearing any conflicting role flags or gym defender slots.
 */
export function assignExclusiveRole(
    pets: Pet[],
    gyms: PokemonGym[],
    petName: string,
    targetRole: Exclude<PetCombatRole, 'gym_defender'>,
): { ok: boolean; reason?: string } {
    const pet = pets.find((p) => p.name === petName);
    if (!pet) {
        return { ok: false, reason: 'Pokémon not found.' };
    }
    const currentRole = getPetCombatRole(pet, gyms);
    if (currentRole === 'gym_defender' && targetRole !== 'none') {
        return {
            ok: false,
            reason: `${pet.name} is currently a 🛡️ Gym Defender. Unassign it from its Gym first.`,
        };
    }

    if (targetRole === 'arena_leader') {
        for (const p of pets) { p.isRaider = false; }
        pet.isBossSlayer = false;
        pet.isRaider = true;
        return { ok: true };
    }
    if (targetRole === 'boss_slayer') {
        const currentSlayers = pets.filter((p) => p.isBossSlayer && p.name !== pet.name);
        if (currentSlayers.length >= 3) {
            return { ok: false, reason: 'Boss Slayer Vanguard is full (max 3 Pokémon).' };
        }
        pet.isRaider = false;
        pet.isBossSlayer = true;
        return { ok: true };
    }
    pet.isRaider = false;
    pet.isBossSlayer = false;
    return { ok: true };
}

/**
 * Validates whether a pet can be assigned as a Gym Defender (strictly excludes Arena Leader & Boss Slayer).
 */
export function canAssignAsGymDefender(pet: Pet): { ok: boolean; reason?: string } {
    if (pet.isRaider) {
        return { ok: false, reason: `${pet.name} is the ★ Arena Leader and cannot defend a Gym.` };
    }
    if (pet.isBossSlayer) {
        return { ok: false, reason: `${pet.name} is a ⚡ Boss Slayer and cannot defend a Gym.` };
    }
    return { ok: true };
}

/**
 * Evaluates Squad elemental synergies (e.g. 2+ Fire -> +10% ATK; balanced 3 types -> +8% All Stats).
 */
export function computeSquadSynergyMultiplier(types: string[]): { atkMult: number; defMult: number; label: string } {
    const clean = types.map((t) => t.toLowerCase()).filter(Boolean);
    const counts = new Map<string, number>();
    for (const t of clean) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    const maxSame = Math.max(0, ...counts.values());
    if (clean.length >= 3 && counts.size >= 3) {
        return { atkMult: 1.08, defMult: 1.08, label: 'Tri-Element Harmony (+8% ATK/DEF)' };
    }
    if (maxSame >= 2) {
        return { atkMult: 1.12, defMult: 1.0, label: 'Elemental Resonance (+12% ATK)' };
    }
    return { atkMult: 1.0, defMult: 1.0, label: 'Standard Squad' };
}

/**
 * Tracks exclusive ⚡ Boss Charge (0..100). Commits/saves do NOT charge it; only verified QA gates & Pomodoros do.
 */
export class BossChargeTracker {
    private charge: number;

    constructor(initial = 0) {
        this.charge = Math.max(0, Math.min(100, Math.floor(initial || 0)));
    }

    public getCharge(): number {
        return this.charge;
    }

    public recordQualityGate(gate: BossQualityGate, architectTier = 0): number {
        const base = BOSS_QUALITY_CHARGE[gate] ?? 0;
        const mult = 1 + Math.max(0, Math.min(3, architectTier)) * 0.15;
        const delta = Math.round(base * mult);
        this.charge = Math.min(100, this.charge + delta);
        return delta;
    }

    public isReadyToDeploy(): boolean {
        return this.charge >= 100;
    }

    public consumeForDeployment(): boolean {
        if (this.charge < 100) { return false; }
        this.charge = 0;
        return true;
    }
}

export function canDeployBossRaid(
    hasBossPortal: boolean,
    slayers: Pet[],
    bossCharge: number,
): { ok: boolean; reason?: string } {
    if (!hasBossPortal) {
        return { ok: false, reason: 'Build ⚡ Boss Portal (5,000G) in your garden first to challenge the Boss.' };
    }
    if (!Array.isArray(slayers) || slayers.length === 0) {
        return { ok: false, reason: 'Assign at least 1 ⚡ Boss Slayer before deploying.' };
    }
    if (bossCharge < 100) {
        return { ok: false, reason: `⚡ Boss Charge is ${Math.floor(bossCharge)}/100%. Pass QA gates or Pomodoros to charge!` };
    }
    return { ok: true };
}

export function createBossEncounter(
    slayerPets: Pet[],
    bossName = 'Mewtwo-X',
    bossLevel = 1,
    weaknessType = 'dark',
): BossEncounterState {
    if (slayerPets.length === 0) {
        throw new Error('At least 1 ⚡ Boss Slayer is required to enter Boss Raid 2.0.');
    }
    const maxHp = 600 + (bossLevel - 1) * 350;
    const slayers: BossSlayerCombatant[] = slayerPets.slice(0, 3).map((pet) => {
        const stats = getCombatStats(pet);
        const hp = 120 + stats.level * 4;
        return { name: pet.name, hp, maxHp: hp, energy: 60, atk: stats.atk };
    });
    return {
        bossName,
        bossLevel,
        weaknessType,
        hp: maxHp,
        maxHp,
        phase: 1,
        slayers,
        activeSlayerIdx: 0,
        qualityChain: 0,
        shieldUntilMs: 0,
        gatesPassed: 0,
        damageByTrainer: {},
        defeated: false,
    };
}

/**
 * Applies a live quality gate boost while a Boss Raid 2.0 encounter is active:
 * - Quality Chain scales active Slayer DMG (1.25x -> 1.5x)
 * - Overheal Shield up to 125% Max HP
 * - Quality Shield halves Boss counter-pulse damage for 5 minutes
 */
export function applyLiveQualityRegen(
    encounter: BossEncounterState,
    gate: BossQualityGate,
    trainerId: string,
    nowMs = Date.now(),
    isWeaknessHit = false,
): { damageDealt: number; healedHp: number; phase: 1 | 2 | 3; defeated: boolean } {
    if (encounter.defeated || encounter.slayers.length === 0) {
        return { damageDealt: 0, healedHp: 0, phase: encounter.phase, defeated: encounter.defeated };
    }
    const active = encounter.slayers[encounter.activeSlayerIdx] ?? encounter.slayers[0];
    encounter.qualityChain += 1;
    encounter.gatesPassed += 1;
    encounter.shieldUntilMs = nowMs + 5 * 60_000;

    // Overheal Shield up to 125% Max HP
    const overhealCap = Math.round(active.maxHp * 1.25);
    const healAmount = Math.round(active.maxHp * 0.30);
    const nextHp = Math.min(overhealCap, active.hp + healAmount);
    const healedHp = Math.max(0, nextHp - active.hp);
    active.hp = nextHp;
    active.energy = Math.min(100, active.energy + (BOSS_QUALITY_CHARGE[gate] ?? 20));

    const chainMult = encounter.qualityChain >= 3 ? 1.5 : encounter.qualityChain === 2 ? 1.25 : 1.0;
    const weakMult = isWeaknessHit ? 1.5 : 1.0;
    const rawDamage = Math.round(active.atk * 2.5 * chainMult * weakMult);
    encounter.hp = Math.max(0, encounter.hp - rawDamage);
    encounter.damageByTrainer[trainerId] = (encounter.damageByTrainer[trainerId] ?? 0) + rawDamage;
    encounter.lastHitBy = trainerId;

    const hpPct = (encounter.hp / encounter.maxHp) * 100;
    encounter.phase = hpPct <= 33 ? 3 : hpPct <= 66 ? 2 : 1;
    if (encounter.hp === 0) {
        encounter.defeated = true;
    }
    return {
        damageDealt: rawDamage,
        healedHp,
        phase: encounter.phase,
        defeated: encounter.defeated,
    };
}

/**
 * Resolves Boss counter-pulse attack with Quality Shield (-50% dmg) and Vanguard Relay auto-swap.
 */
export function resolveBossCounterPulse(
    encounter: BossEncounterState,
    baseBossDmg: number,
    nowMs = Date.now(),
): { damageTaken: number; relayedTo: string | null; wipeout: boolean } {
    if (encounter.defeated) {
        return { damageTaken: 0, relayedTo: null, wipeout: false };
    }
    const active = encounter.slayers[encounter.activeSlayerIdx];
    if (!active) {
        return { damageTaken: 0, relayedTo: null, wipeout: true };
    }
    const shieldMult = nowMs <= encounter.shieldUntilMs ? 0.5 : 1.0;
    const dmg = Math.max(1, Math.round(baseBossDmg * shieldMult));
    active.hp = Math.max(0, active.hp - dmg);

    if (active.hp > 0) {
        return { damageTaken: dmg, relayedTo: null, wipeout: false };
    }
    // Vanguard Relay: switch to next living Slayer
    const nextIdx = encounter.slayers.findIndex((s, i) => i !== encounter.activeSlayerIdx && s.hp > 0);
    if (nextIdx >= 0) {
        encounter.activeSlayerIdx = nextIdx;
        return { damageTaken: dmg, relayedTo: encounter.slayers[nextIdx].name, wipeout: false };
    }
    return { damageTaken: dmg, relayedTo: null, wipeout: true };
}

/**
 * Computes Boss Raid 2.0 rewards enforcing Anti-Free-Rider guard (minimum 2 QA gates passed).
 */
export function computeBossVictoryRewards(
    encounter: BossEncounterState,
    trainerId: string,
): { eligible: boolean; spriteCoins: number; xp: number; isMvp: boolean; isLastHit: boolean } {
    if (!encounter.defeated || encounter.gatesPassed < 2) {
        return { eligible: false, spriteCoins: 0, xp: 0, isMvp: false, isLastHit: false };
    }
    const entries = Object.entries(encounter.damageByTrainer);
    const topDamage = Math.max(0, ...entries.map(([, d]) => d));
    const isMvp = (encounter.damageByTrainer[trainerId] ?? 0) >= topDamage && topDamage > 0;
    const isLastHit = encounter.lastHitBy === trainerId;
    const baseCoins = Math.min(6, 3 + Math.floor((encounter.bossLevel - 1) / 2));
    return {
        eligible: true,
        spriteCoins: baseCoins + (isMvp ? 2 : 0) + (isLastHit ? 1 : 0),
        xp: 50,
        isMvp,
        isLastHit,
    };
}
