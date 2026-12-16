export type FlowSnapshot = {
    inFlow: boolean;
    velocity: number;
    multiplier: number;
    bonusXp: number;
};

/**
 * Tracks keystroke velocity across sliding windows in memory (zero disk I/O)
 * to activate Flow Mode buffs when the developer codes at steady speed.
 */
export class KeystrokeFlowTracker {
    private readonly periods: number;
    private readonly thresholdPerPeriod: number;
    private periodValues: number[] = [];
    private currentKeystrokes = 0;
    private velocity = 0;

    constructor(periods = 6, thresholdPerPeriod = 18) {
        this.periods = Math.max(1, periods);
        this.thresholdPerPeriod = Math.max(1, thresholdPerPeriod);
    }

    recordKeystrokes(count = 1): void {
        if (count > 0) {
            this.currentKeystrokes += count;
        }
    }

    evaluateWindow(): FlowSnapshot {
        if (this.periodValues.length >= this.periods) {
            this.periodValues.shift();
        }
        this.periodValues.push(this.currentKeystrokes);
        const latest = this.currentKeystrokes;
        this.currentKeystrokes = 0;

        const sum = this.periodValues.reduce((acc, n) => acc + n, 0);
        this.velocity = Math.round((sum / this.periodValues.length) * 10) / 10;
        const inFlow = latest >= this.thresholdPerPeriod || this.velocity >= this.thresholdPerPeriod;
        const multiplier = inFlow ? Math.min(3, Math.max(1.5, Number((this.velocity / this.thresholdPerPeriod).toFixed(1)))) : 1;

        return {
            inFlow,
            velocity: this.velocity,
            multiplier,
            bonusXp: inFlow ? Math.round(2 * multiplier) : 0,
        };
    }
}
