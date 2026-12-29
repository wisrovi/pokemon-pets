export type PomodoroPreset = '25/5' | '50/10';
export type PomodoroPhase = 'idle' | 'focusing' | 'awaiting_pause' | 'on_break';

export interface PomodoroRewardResult {
    completed: boolean;
    arenaChargeBonus: number;
    gymChargeBonus: number;
    bossChargeBonus: number;
    restedDurationMs: number;
}

const SMART_PAUSE_IDLE_MS = 3_000;
const SMART_PAUSE_MAX_GRACE_MS = 180_000;
const RESTED_BUFF_MS = 30 * 60_000;

export class SmartPomodoroEngine {
    public phase: PomodoroPhase = 'idle';
    public preset: PomodoroPreset = '25/5';
    public autoStartOnTyping: boolean = true;
    private phaseStartedAt: number = 0;
    private lastActivityAt: number = 0;
    private awaitingPauseSince: number = 0;

    constructor(preset: PomodoroPreset = '25/5', autoStartOnTyping = true) {
        this.preset = preset;
        this.autoStartOnTyping = autoStartOnTyping;
    }

    public getWorkMs(): number {
        return (this.preset === '50/10' ? 50 : 25) * 60_000;
    }

    public getBreakMs(): number {
        return (this.preset === '50/10' ? 10 : 5) * 60_000;
    }

    public startFocus(now: number = Date.now()): void {
        this.phase = 'focusing';
        this.phaseStartedAt = now;
        this.lastActivityAt = now;
        this.awaitingPauseSince = 0;
    }

    public onCodingActivity(now: number = Date.now()): void {
        this.lastActivityAt = now;
        if (this.phase === 'idle' && this.autoStartOnTyping) {
            this.startFocus(now);
        }
    }

    public tick(now: number = Date.now()): PomodoroRewardResult | null {
        if (this.phase === 'focusing') {
            if (now - this.phaseStartedAt >= this.getWorkMs()) {
                this.phase = 'awaiting_pause';
                this.awaitingPauseSince = now;
            }
            return null;
        }
        if (this.phase === 'awaiting_pause') {
            const idleEnough = now - this.lastActivityAt >= SMART_PAUSE_IDLE_MS;
            const graceExpired = now - this.awaitingPauseSince >= SMART_PAUSE_MAX_GRACE_MS;
            if (idleEnough || graceExpired) {
                this.phase = 'on_break';
                this.phaseStartedAt = now;
            }
            return null;
        }
        if (this.phase === 'on_break') {
            if (now - this.phaseStartedAt >= this.getBreakMs()) {
                this.phase = 'idle';
                return {
                    completed: true,
                    arenaChargeBonus: 10,
                    gymChargeBonus: 2,
                    bossChargeBonus: 15,
                    restedDurationMs: RESTED_BUFF_MS,
                };
            }
        }
        return null;
    }

    public getRemainingMinutes(now: number = Date.now()): number {
        if (this.phase === 'focusing') {
            const rem = Math.max(0, this.getWorkMs() - (now - this.phaseStartedAt));
            return Math.ceil(rem / 60_000);
        }
        if (this.phase === 'on_break') {
            const rem = Math.max(0, this.getBreakMs() - (now - this.phaseStartedAt));
            return Math.ceil(rem / 60_000);
        }
        return 0;
    }

    /**
     * Zero-distraction status bar label showing only minutes (no ticking seconds).
     */
    public getStatusBarText(now: number = Date.now()): string {
        if (this.phase === 'focusing') {
            return `$(clock) ${this.getRemainingMinutes(now)}m`;
        }
        if (this.phase === 'awaiting_pause') {
            return '$(clock) Break ready';
        }
        if (this.phase === 'on_break') {
            return `$(coffee) ${this.getRemainingMinutes(now)}m`;
        }
        return '$(clock) Pomodoro';
    }
}
