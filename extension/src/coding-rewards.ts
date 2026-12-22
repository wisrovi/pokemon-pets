export interface CodingRewardsConfig {
    enabled: boolean;
    saveGold: number;
    savesPerFriendship: number;
    saveCooldownSeconds: number;
    commitGold: number;
    pushGold: number;
    pushCandy: number;
    pushFriendship: number;
}

export interface RewardEvent {
    gold: number;
    /** Pet index → friendship gained. */
    friendship: Map<number, number>;
    /** Pet index that should receive a candy, or -1 if none. */
    candyPetIndex: number;
}

const CONVENTIONAL_RE = /^(?:\[(?:FEATURE|FIX|DOCS|REFACTOR|TEST|CHORE|STYLE|PERF|BUILD|CI)\]|(?:feat|fix|docs|refactor|test|chore|style|perf|build|ci)(?:\([^)]+\))?:)/i;

/** Returns true when a commit message follows Conventional Commits or bracketed tag format. */
export function isConventionalCommitMessage(message?: string): boolean {
    if (typeof message !== 'string') { return false; }
    return CONVENTIONAL_RE.test(message.trim());
}

export interface CleanRefactorReward {
    qualified: boolean;
    spriteCoins: number;
    xp: number;
}

/**
 * Evaluates whether a refactor/commit qualifies for the Clean Refactor bonus
 * (net line reduction with passing tests).
 */
export function evaluateCleanRefactor(insertions: number, deletions: number, testsPassed: boolean): CleanRefactorReward {
    const ins = Math.max(0, Math.floor(insertions));
    const del = Math.max(0, Math.floor(deletions));
    if (testsPassed && del > ins && del >= 10) {
        return { qualified: true, spriteCoins: 3, xp: 15 };
    }
    return { qualified: false, spriteCoins: 0, xp: 0 };
}

export const WEEKLY_QUALITY_MISSIONS = [
    { id: 'clean_refactors_3', title: 'Complete 3 Clean Refactors (deletions > insertions + tests green)', target: 3, rewardCoins: 10 },
    { id: 'precommit_streak_5', title: 'Pass pre-commit hooks on 5 consecutive coding days', target: 5, rewardCoins: 15 },
    { id: 'test_suites_10', title: 'Run 10 green Docker/unit test suites', target: 10, rewardCoins: 12 },
] as const;

/**
 * Tracks file-save events and calculates rewards.
 * Manages per-file cooldowns to prevent abuse.
 */
export class CodingRewardsTracker {
    /** Hard upper bound on tracked per-file cooldowns. */
    private static readonly MAX_COOLDOWN_ENTRIES = 500;

    /** file path → last rewarded timestamp (ms). */
    private readonly cooldowns = new Map<string, number>();
    /** Running count of rewarded saves (for friendship threshold). */
    private saveCount = 0;
    private lastTaskRewardTime = 0;
    private lastDiagRewardTime = 0;
    private lastBranchRewardTime = 0;

    /** Process a file-save event. Returns a reward, or undefined if on cooldown / disabled. */
    public onFileSave(filePath: string, petCount: number, config: CodingRewardsConfig): RewardEvent | undefined {
        if (!config.enabled || petCount === 0) { return undefined; }

        const now = Date.now();
        const cooldownMs = config.saveCooldownSeconds * 1000;
        const lastTime = this.cooldowns.get(filePath);
        if (lastTime !== undefined && (now - lastTime) < cooldownMs) {
            return undefined; // still on cooldown for this file
        }
        this.cooldowns.set(filePath, now);
        this.pruneCooldowns(now, cooldownMs);

        this.saveCount++;

        const gold = Math.max(0, Number.isFinite(config.saveGold) ? config.saveGold : 0);
        const friendship = new Map<number, number>();

        // Every N saves, +1 friendship to a random pet
        if (config.savesPerFriendship > 0 && (this.saveCount % config.savesPerFriendship) === 0) {
            const idx = Math.floor(Math.random() * petCount);
            friendship.set(idx, 1);
        }

        return { gold, friendship, candyPetIndex: -1 };
    }

    /**
     * Prunes expired cooldown entries once the map grows past 200 files, and
     * hard-caps the map by evicting the oldest entries (Map preserves
     * insertion order) - long cooldowns can otherwise keep every entry alive.
     */
    private pruneCooldowns(now: number, cooldownMs: number): void {
        if (this.cooldowns.size <= 200) { return; }
        for (const [path, ts] of this.cooldowns) {
            if ((now - ts) >= cooldownMs) { this.cooldowns.delete(path); }
        }
        const excess = this.cooldowns.size - CodingRewardsTracker.MAX_COOLDOWN_ENTRIES;
        if (excess <= 0) { return; }
        let removed = 0;
        for (const key of this.cooldowns.keys()) {
            if (removed++ >= excess) { break; }
            this.cooldowns.delete(key);
        }
    }

    /** Process a git-commit event. Grants +25% gold & +1 friendship for Conventional Commits. */
    public onGitCommit(petCount: number, config: CodingRewardsConfig, commitMessage?: string): RewardEvent | undefined {
        if (!config.enabled || petCount === 0 || config.commitGold <= 0) { return undefined; }

        const conventional = isConventionalCommitMessage(commitMessage);
        const gold = conventional ? Math.round(config.commitGold * 1.25) : config.commitGold;
        const friendship = new Map<number, number>();
        if (conventional) {
            friendship.set(Math.floor(Math.random() * petCount), 1);
        }
        return { gold, friendship, candyPetIndex: -1 };
    }

    /** Process switching Git branches with a 60s cooldown. */
    public onGitBranchSwitch(petCount: number, config: CodingRewardsConfig, now: number = Date.now()): RewardEvent | undefined {
        if (!config.enabled || petCount === 0) { return undefined; }
        if (now - this.lastBranchRewardTime < 60_000) { return undefined; }
        this.lastBranchRewardTime = now;
        return { gold: 15, friendship: new Map<number, number>(), candyPetIndex: -1 };
    }

    /** Process a git-push event. Returns a reward, or undefined if disabled. */
    public onGitPush(petCount: number, config: CodingRewardsConfig): RewardEvent | undefined {
        if (!config.enabled || petCount === 0) { return undefined; }

        const friendship = new Map<number, number>();
        if (config.pushFriendship > 0) {
            for (let i = 0; i < petCount; i++) {
                friendship.set(i, config.pushFriendship);
            }
        }

        const candyPetIndex = config.pushCandy > 0 && petCount > 0
            ? Math.floor(Math.random() * petCount)
            : -1;

        return { gold: config.pushGold, friendship, candyPetIndex };
    }

    /** Process a successful VS Code build/test task (exit code 0) with a 60s cooldown. */
    public onTaskSuccess(petCount: number, config: CodingRewardsConfig, now: number = Date.now()): RewardEvent | undefined {
        if (!config.enabled || petCount === 0) { return undefined; }
        if (now - this.lastTaskRewardTime < 60_000) { return undefined; }
        this.lastTaskRewardTime = now;
        return { gold: 25, friendship: new Map<number, number>(), candyPetIndex: -1 };
    }

    /** Process clearing all workspace diagnostics errors (>0 -> 0) with a 60s cooldown. */
    public onErrorsCleared(
        prevErrors: number,
        nextErrors: number,
        petCount: number,
        config: CodingRewardsConfig,
        now: number = Date.now(),
    ): RewardEvent | undefined {
        if (!config.enabled || petCount === 0) { return undefined; }
        if (prevErrors <= 0 || nextErrors !== 0) { return undefined; }
        if (now - this.lastDiagRewardTime < 60_000) { return undefined; }
        this.lastDiagRewardTime = now;
        return { gold: 10, friendship: new Map<number, number>(), candyPetIndex: -1 };
    }
}
