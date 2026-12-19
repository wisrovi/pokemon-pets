export type RarityTier = 'base' | 'common' | 'uncommon' | 'rare' | 'legendary';

export interface RarityBonus {
    spriteCoins: number;
    arenaPowerMultiplier: number;
    bossDamageMultiplier: number;
}

export const ARENA_GLOBAL_COOLDOWN_MS = 15 * 60_000;

/**
 * Returns the Arena Charge required to passively launch a duel for a given Raider rarity.
 */
export function getArenaChargeThreshold(rarity: RarityTier = 'base'): number {
    if (rarity === 'legendary') { return 160; }
    if (rarity === 'rare') { return 130; }
    return 100;
}

/**
 * Computes passive Sprite Coin and combat bonuses based on the Raider's rarity tier.
 */
export function getRarityVictoryBonus(
    rarity: RarityTier = 'base',
    rng: () => number = Math.random,
): RarityBonus {
    switch (rarity) {
        case 'legendary':
            return { spriteCoins: 3, arenaPowerMultiplier: 1.20, bossDamageMultiplier: 1.50 };
        case 'rare':
            return { spriteCoins: 2, arenaPowerMultiplier: 1.12, bossDamageMultiplier: 1.20 };
        case 'uncommon': {
            const extra = rng() < 0.25 ? 1 : 0;
            return { spriteCoins: 1 + extra, arenaPowerMultiplier: 1.05, bossDamageMultiplier: 1.0 };
        }
        case 'common':
        case 'base':
        default:
            return { spriteCoins: 1, arenaPowerMultiplier: 1.0, bossDamageMultiplier: 1.0 };
    }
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

    public canLaunchDuel(rarity: RarityTier = 'base', nowMs: number = Date.now()): boolean {
        const threshold = getArenaChargeThreshold(rarity);
        if (this.charge < threshold) { return false; }
        if (this.lastDuelAtMs > 0 && (nowMs - this.lastDuelAtMs) < ARENA_GLOBAL_COOLDOWN_MS) {
            return false;
        }
        return true;
    }

    public consumeForDuel(rarity: RarityTier = 'base', nowMs: number = Date.now()): boolean {
        if (!this.canLaunchDuel(rarity, nowMs)) { return false; }
        const threshold = getArenaChargeThreshold(rarity);
        this.charge = Math.max(0, this.charge - threshold);
        this.lastDuelAtMs = nowMs;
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
