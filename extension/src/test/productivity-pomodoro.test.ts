import { describe, it, expect } from 'vitest';
import {
    createEmptyWeeklyMetrics,
    getIsoWeekKey,
    computeWeeklyQualityScore,
    computeSeasonRank,
    computeStackMasteries,
    evaluateSecretEasterEggs,
    getAtomicCommitMultiplier,
    getTddCadenceMultiplier,
    getBugHunterGymRateMultiplier,
    renderWeeklyMarkdownSummary,
    renderWeeklySvgCard,
} from '../productivity-report';
import { SmartPomodoroEngine } from '../pomodoro';

describe('productivity-report & SmartPomodoroEngine', () => {
    it('computes ISO week, quality score, season rank, masteries, and easter eggs', () => {
        const week = getIsoWeekKey(new Date('2026-04-16T12:00:00Z'));
        expect(week).toMatch(/^2026-W\d{2}$/);

        const m = createEmptyWeeklyMetrics(week);
        m.commits = 20;
        m.conventionalCommits = 18;
        m.atomicCommits = 12;
        m.tddGreenCount = 10;
        m.pylintPasses = 6;
        m.coveragePasses = 5;
        m.preCommitPasses = 8;
        m.flowMinutes = 240;
        m.pomodorosCompleted = 6;
        m.realBreaksTaken = 6;
        m.zeroBugDays = 4;
        m.languages = { python: 30, typescript: 15, go: 4 };
        m.nightOwlCount = 3;
        m.fridayZeroBug = true;

        const score = computeWeeklyQualityScore(m);
        expect(score).toBeGreaterThan(420);
        expect(computeSeasonRank(score)).toMatch(/Platinum|Diamond/);
        expect(computeStackMasteries(m.languages)).toContain('Python Adept');
        expect(computeStackMasteries(m.languages)).toContain('TypeScript Apprentice');
        expect(evaluateSecretEasterEggs(m)).toEqual(['Night Owl', 'Zero-Bug Friday', 'Polyglot']);
        expect(getAtomicCommitMultiplier(150)).toBe(1.25);
        expect(getAtomicCommitMultiplier(250)).toBe(1.0);
        expect(getTddCadenceMultiplier(true)).toBe(1.2);
        expect(getBugHunterGymRateMultiplier(3)).toBe(0.3);
        expect(getBugHunterGymRateMultiplier(1)).toBe(0.2);

        expect(renderWeeklyMarkdownSummary(m, 'Wisrovi')).toContain('Commits:');
        expect(renderWeeklySvgCard(m, 'Wisrovi')).toContain('<svg');
    });

    it('transitions SmartPomodoroEngine via Smart Break Trigger and grants rested rewards', () => {
        const engine = new SmartPomodoroEngine('25/5', true);
        const t0 = 1_000_000;
        engine.onCodingActivity(t0);
        expect(engine.phase).toBe('focusing');
        expect(engine.getStatusBarText(t0)).toBe('$(clock) 25m');

        // Reaches 25m while still typing -> enters awaiting_pause instead of interrupting
        engine.onCodingActivity(t0 + 25 * 60_000 - 500);
        expect(engine.tick(t0 + 25 * 60_000)).toBeNull();
        expect(engine.phase).toBe('awaiting_pause');

        // After >= 3s pause, enters break automatically
        expect(engine.tick(t0 + 25 * 60_000 + 3_500)).toBeNull();
        expect(engine.phase).toBe('on_break');
        expect(engine.getStatusBarText(t0 + 25 * 60_000 + 3_500)).toBe('$(coffee) 5m');

        // Completing 5m break returns rewards
        const reward = engine.tick(t0 + 30 * 60_000 + 4_000);
        expect(reward).not.toBeNull();
        expect(reward!.completed).toBe(true);
        expect(reward!.arenaChargeBonus).toBe(10);
        expect(reward!.gymChargeBonus).toBe(2);
        expect(reward!.bossChargeBonus).toBe(15);
    });
});
