export type RarityTier = 'base' | 'common' | 'uncommon' | 'rare' | 'legendary';

export interface RarityBonus {
    spriteCoins: number;
    defeatSpriteCoins: number;
    arenaPowerMultiplier: number;
    bossDamageMultiplier: number;
    critBonusPct: number;
}

export interface RarityBonusOptions {
    isShiny?: boolean;
    rng?: () => number;
}

export const ARENA_GLOBAL_COOLDOWN_MS = 15 * 60_000;

/**
 * Returns the Arena Charge required to passively launch a duel for a given Raider rarity and Shiny status.
 */
export function getArenaChargeThreshold(rarity: RarityTier = 'base', isShiny = false): number {
    if (rarity === 'legendary') { return isShiny ? 90 : 95; }
    return isShiny ? 95 : 100;
}

/**
 * Computes passive Sprite Coin, defeat consolation, crit, and combat bonuses based on
 * the Raider's rarity tier and whether it is Shiny.
 */
export function getRarityVictoryBonus(
    rarity: RarityTier = 'base',
    rngOrOptions: (() => number) | RarityBonusOptions = Math.random,
    rngFallback: () => number = Math.random,
): RarityBonus {
    const isShiny = typeof rngOrOptions === 'object' && rngOrOptions !== null ? Boolean(rngOrOptions.isShiny) : false;
    const rng = typeof rngOrOptions === 'function'
        ? rngOrOptions
        : (rngOrOptions?.rng ?? rngFallback);

    if (rarity === 'legendary' && isShiny) {
        return {
            spriteCoins: 8,
            defeatSpriteCoins: 2,
            arenaPowerMultiplier: 1.60,
            bossDamageMultiplier: 2.25,
            critBonusPct: 15,
        };
    }

    let base: RarityBonus;
    switch (rarity) {
        case 'legendary':
            base = {
                spriteCoins: 6,
                defeatSpriteCoins: 1,
                arenaPowerMultiplier: 1.40,
                bossDamageMultiplier: 1.80,
                critBonusPct: 10,
            };
            break;
        case 'rare':
            base = {
                spriteCoins: 4,
                defeatSpriteCoins: rng() < 0.25 ? 1 : 0,
                arenaPowerMultiplier: 1.25,
                bossDamageMultiplier: 1.40,
                critBonusPct: 5,
            };
            break;
        case 'uncommon':
            base = {
                spriteCoins: 2 + (rng() < 0.25 ? 1 : 0),
                defeatSpriteCoins: 0,
                arenaPowerMultiplier: 1.15,
                bossDamageMultiplier: 1.20,
                critBonusPct: 2,
            };
            break;
        case 'common':
            base = {
                spriteCoins: 1 + (rng() < 0.30 ? 1 : 0),
                defeatSpriteCoins: 0,
                arenaPowerMultiplier: 1.05,
                bossDamageMultiplier: 1.05,
                critBonusPct: 0,
            };
            break;
        case 'base':
        default:
            base = {
                spriteCoins: 1,
                defeatSpriteCoins: 0,
                arenaPowerMultiplier: 1.00,
                bossDamageMultiplier: 1.00,
                critBonusPct: 0,
            };
            break;
    }

    if (!isShiny) {
        return base;
    }

    return {
        spriteCoins: base.spriteCoins + 2,
        defeatSpriteCoins: Math.max(base.defeatSpriteCoins, rng() < 0.50 ? 1 : 0),
        arenaPowerMultiplier: Number((base.arenaPowerMultiplier + 0.12).toFixed(2)),
        bossDamageMultiplier: Number((base.bossDamageMultiplier + 0.20).toFixed(2)),
        critBonusPct: base.critBonusPct + 5,
    };
}

export type ChargeEventType =
    | 'flow'
    | 'task'
    | 'commit'
    | 'errors'
    | 'push'
    | 'ai'
    | 'wpipe_lint_pass'
    | 'wpipe_coverage_pass'
    | 'wpipe_precommit_pass'
    | 'wpipe_clean_refactor';

const EVENT_REWARD: Record<ChargeEventType, { amount: number; cooldownMs: number }> = {
    flow: { amount: 8, cooldownMs: 55_000 },
    task: { amount: 25, cooldownMs: 5 * 60_000 },
    commit: { amount: 20, cooldownMs: 5 * 60_000 },
    errors: { amount: 15, cooldownMs: 5 * 60_000 },
    push: { amount: 15, cooldownMs: 15 * 60_000 },
    ai: { amount: 25, cooldownMs: 60_000 },
    wpipe_lint_pass: { amount: 30, cooldownMs: 5 * 60_000 },
    wpipe_coverage_pass: { amount: 40, cooldownMs: 5 * 60_000 },
    wpipe_precommit_pass: { amount: 25, cooldownMs: 5 * 60_000 },
    wpipe_clean_refactor: { amount: 35, cooldownMs: 60_000 },
};

/**
 * Tracks passive Arena Charge (0..160) with per-event anti-spam cooldowns
 * so commit+push spam cannot farm duels, while steady coding naturally
 * triggers 1 duel every ~15-25 minutes.
 */
export class ArenaChargeTracker {
    private charge: number;
    private lastDuelAtMs = 0;
    private readonly lastEventAt = new Map<ChargeEventType, number>();

    constructor(initialCharge = 0) {
        const safe = Number.isFinite(initialCharge) ? Math.floor(initialCharge) : 0;
        this.charge = Math.max(0, Math.min(200, safe));
    }

    public getCharge(): number {
        return this.charge;
    }

    public recordEvent(
        type: ChargeEventType,
        nowMs: number = Date.now(),
        multiplier: number = 1,
    ): number {
        const rule = EVENT_REWARD[type];
        const prev = this.lastEventAt.get(type) ?? 0;
        if (prev > 0 && (nowMs - prev) < rule.cooldownMs) {
            return 0;
        }
        this.lastEventAt.set(type, nowMs);
        const before = this.charge;
        const safeMult = Number.isFinite(multiplier) ? Math.max(0, Math.min(2, multiplier)) : 1;
        const delta = Math.round(rule.amount * safeMult);
        this.charge = Math.min(200, this.charge + delta);
        return this.charge - before;
    }

    public canLaunchDuel(rarity: RarityTier = 'base', nowMs: number = Date.now(), isShiny = false): boolean {
        const threshold = getArenaChargeThreshold(rarity, isShiny);
        if (this.charge < threshold) { return false; }
        if (this.lastDuelAtMs > 0 && (nowMs - this.lastDuelAtMs) < ARENA_GLOBAL_COOLDOWN_MS) {
            return false;
        }
        return true;
    }

    public consumeForDuel(rarity: RarityTier = 'base', nowMs: number = Date.now(), isShiny = false): boolean {
        if (!this.canLaunchDuel(rarity, nowMs, isShiny)) { return false; }
        const threshold = getArenaChargeThreshold(rarity, isShiny);
        this.charge = Math.max(0, this.charge - threshold);
        this.lastDuelAtMs = nowMs;
        return true;
    }
}

export const GYM_CHARGE_THRESHOLD = 100;
export const GYM_CHARGE_RATE = 0.2; // 5x slower than Arena charge

/**
 * Tracks passive Gym PvP battery charge, filling 5x slower than Arena duels
 * whenever the player has at least one Gym with >= 1 defender assigned.
 */
export class GymChargeTracker {
    private charge: number;

    constructor(initialCharge = 0) {
        const safe = Number.isFinite(initialCharge) ? initialCharge : 0;
        this.charge = Math.max(0, Math.min(GYM_CHARGE_THRESHOLD, Math.round(safe * 100) / 100));
    }

    public getCharge(): number {
        return this.charge;
    }

    public getPercent(): number {
        return Math.min(100, Math.floor((this.charge / GYM_CHARGE_THRESHOLD) * 100));
    }

    public isReady(): boolean {
        return this.charge >= GYM_CHARGE_THRESHOLD;
    }

    public addFromArenaDelta(arenaDelta: number, hasArmedGym: boolean): number {
        if (!hasArmedGym || !Number.isFinite(arenaDelta) || arenaDelta <= 0) { return 0; }
        const before = this.charge;
        const next = Math.min(GYM_CHARGE_THRESHOLD, this.charge + arenaDelta * GYM_CHARGE_RATE);
        this.charge = Math.round(next * 100) / 100;
        return Math.round((this.charge - before) * 100) / 100;
    }

    public consume(): boolean {
        if (!this.isReady()) { return false; }
        this.charge = 0;
        return true;
    }
}

export const ANTI_BURNOUT_MIN_FLOW_MS = 60 * 60_000;
export const ANTI_BURNOUT_MIN_BREAK_MS = 5 * 60_000;

/**
 * Tracks continuous Flow coding streaks and grants a passive `rested` defender
 * buff when the developer takes a real 5-10 min break after >= 60 min of Flow.
 */
export class AntiBurnoutRestTracker {
    private flowStartMs = 0;
    private lastFlowMs = 0;

    public evaluate(inFlow: boolean, nowMs: number = Date.now()): boolean {
        if (inFlow) {
            if (this.flowStartMs === 0) {
                this.flowStartMs = nowMs;
            }
            this.lastFlowMs = nowMs;
            return false;
        }
        if (this.flowStartMs > 0 && this.lastFlowMs > 0) {
            const flowDuration = this.lastFlowMs - this.flowStartMs;
            const idleDuration = nowMs - this.lastFlowMs;
            if (flowDuration >= ANTI_BURNOUT_MIN_FLOW_MS && idleDuration >= ANTI_BURNOUT_MIN_BREAK_MS) {
                this.flowStartMs = 0;
                this.lastFlowMs = 0;
                return true;
            }
        }
        return false;
    }
}
