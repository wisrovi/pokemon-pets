import { describe, expect, it, vi } from 'vitest';
import {
    StudyManager,
    type StudyFetchLike,
    type StudyStateStore,
} from '../study-manager';

/**
 * Creates an in-memory StudyStateStore simulating VS Code's ExtensionContext.globalState.
 */
function createMemoryStore(initial: Record<string, unknown> = {}): StudyStateStore {
    const map = new Map<string, unknown>(Object.entries(initial));
    return {
        get<T>(key: string, defaultValue: T): T {
            return map.has(key) ? (map.get(key) as T) : defaultValue;
        },
        update(key: string, value: unknown): void {
            map.set(key, value);
        },
    };
}

describe('StudyManager', () => {
    /**
     * Validates that users who have not opted in (consent = 'unset' or 'declined')
     * always remain in 'normal' mode and never accumulate study metrics.
     */
    it('stays in normal mode and skips recording when consent is unset or declined', async () => {
        const store = createMemoryStore();
        const mgr = new StudyManager(store, 'https://example.workers.dev');

        expect(mgr.getConsent()).toBe('unset');
        expect(mgr.getEffectiveMode()).toBe('normal');
        expect(mgr.isBaselineMode()).toBe(false);
        expect(mgr.isParticipating()).toBe(false);

        mgr.recordCommit(true, 2, 15);
        mgr.recordSave();
        mgr.recordShadowDuel();
        expect(mgr.getPendingDelta().commitsTotal).toBe(0);
        expect(mgr.getPendingDelta().shadowDuels).toBe(0);

        await mgr.setConsent('declined');
        expect(mgr.getConsent()).toBe('declined');
        expect(mgr.isParticipating()).toBe(false);
    });

    /**
     * Validates that enroll() registers the participant, sets consent to 'accepted',
     * and activates 'baseline' mode when assigned to Cohort BA Phase 1.
     */
    it('enrolls participant and activates baseline mode for Cohort BA Phase 1', async () => {
        const store = createMemoryStore();
        const mockFetch: StudyFetchLike = vi.fn(async () => ({
            ok: true,
            status: 200,
            json: async () => ({
                ok: true,
                enrolled: true,
                cohort: 'BA',
                studyMode: 'baseline',
                phase: 1,
                targetActiveDays: 10,
                activeDaysPhase1: 0,
                activeDaysPhase2: 0,
                optedOut: false,
                completed: false,
            }),
        }));

        const mgr = new StudyManager(store, 'https://example.workers.dev', mockFetch);
        const state = await mgr.enroll(false);

        expect(state).not.toBeNull();
        expect(state?.cohort).toBe('BA');
        expect(mgr.getConsent()).toBe('accepted');
        expect(mgr.isParticipating()).toBe(true);
        expect(mgr.isBaselineMode()).toBe(true);
        expect(mgr.getEffectiveMode()).toBe('baseline');
    });

    /**
     * Validates that remote default configuration is applied ONLY for allowed keys
     * where the user has not set a local override, and never overwrites local customizations.
     */
    it('applies remote defaults only when user has no local override', async () => {
        const store = createMemoryStore();
        const mgr = new StudyManager(store, 'https://example.workers.dev');
        const updated: Record<string, unknown> = {};

        const applied = await mgr.applyRemoteDefaults(
            {
                autoDuelCommitThreshold: 50,
                'rewards.commitGold': 150,
                'unknown.dangerousKey': 'nope',
            },
            key => key === 'rewards.commitGold',
            (key, val) => { updated[key] = val; },
        );

        expect(applied).toEqual(['autoDuelCommitThreshold']);
        expect(updated).toEqual({ autoDuelCommitThreshold: 50 });
    });

    /**
     * Validates that refreshConfig() uses ETag caching (304 Not Modified) and
     * gracefully falls back to the cached state when the network is offline.
     */
    it('caches ETag on refreshConfig and falls back gracefully when offline', async () => {
        const store = createMemoryStore();
        let callCount = 0;
        const mockFetch: StudyFetchLike = vi.fn(async (_url, init) => {
            callCount++;
            if (callCount === 1) {
                return {
                    ok: true,
                    status: 200,
                    headers: { get: (n: string) => (n.toLowerCase() === 'etag' ? '"etag-1"' : null) },
                    json: async () => ({
                        enrolled: true,
                        cohort: 'AB',
                        studyMode: 'normal',
                        phase: 1,
                        targetActiveDays: 10,
                        activeDaysPhase1: 4,
                        activeDaysPhase2: 0,
                        optedOut: false,
                        completed: false,
                        defaultConfig: { autoDuelCommitThreshold: 100 },
                    }),
                };
            }
            if (callCount === 2) {
                expect(init?.headers?.['If-None-Match']).toBe('"etag-1"');
                return { ok: false, status: 304, json: async () => ({}) };
            }
            throw new Error('Network offline');
        });

        const mgr = new StudyManager(store, 'https://example.workers.dev', mockFetch);
        const s1 = await mgr.refreshConfig();
        expect(s1.activeDaysPhase1).toBe(4);
        expect(s1.etag).toBe('"etag-1"');

        const s2 = await mgr.refreshConfig();
        expect(s2.activeDaysPhase1).toBe(4);

        const s3 = await mgr.refreshConfig();
        expect(s3.activeDaysPhase1).toBe(4);
    });

    /**
     * Validates that metric recording accumulates deltas while participating,
     * flushes them to /api/study/sync, subtracts flushed counts, and handles
     * automatic phase switching reported by the server.
     */
    it('records metrics, flushes incremental deltas, and handles phase switch', async () => {
        const store = createMemoryStore({
            'wpokemon.study.consent': 'accepted',
            'wpokemon.study.remoteState': {
                enrolled: true,
                cohort: 'BA',
                studyMode: 'baseline',
                phase: 1,
                targetActiveDays: 10,
                activeDaysPhase1: 9,
                activeDaysPhase2: 0,
                optedOut: false,
                completed: false,
                defaultConfig: {},
            },
        });

        let capturedBody: any = null;
        const mockFetch: StudyFetchLike = vi.fn(async (_url, init) => {
            capturedBody = JSON.parse(init?.body ?? '{}');
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    ok: true,
                    studyMode: 'normal',
                    phase: 2,
                    targetActiveDays: 10,
                    activeDaysPhase1: 10,
                    activeDaysPhase2: 0,
                    justSwitched: true,
                    justCompleted: false,
                    completed: false,
                }),
            };
        });

        const mgr = new StudyManager(store, 'https://example.workers.dev', mockFetch);
        expect(mgr.isBaselineMode()).toBe(true);

        mgr.recordCommit(true, 3, 42);
        mgr.recordPush();
        mgr.recordSave();
        mgr.recordTaskResult(true);
        mgr.recordTaskResult(false);
        mgr.recordErrorCleared();
        mgr.recordTick(true, true, 60);
        mgr.recordAiTokens(12500);
        mgr.recordShadowDuel();

        const syncRes = await mgr.flushDelta();
        expect(syncRes?.ok).toBe(true);
        expect(syncRes?.justSwitched).toBe(true);
        expect(mgr.isBaselineMode()).toBe(false);
        expect(mgr.getEffectiveMode()).toBe('normal');

        expect(capturedBody.studyMode).toBe('baseline');
        expect(capturedBody.delta.commitsTotal).toBe(1);
        expect(capturedBody.delta.conventionalCommits).toBe(1);
        expect(capturedBody.delta.tasksPassed).toBe(1);
        expect(capturedBody.delta.tasksFailed).toBe(1);
        expect(capturedBody.delta.shadowDuels).toBe(1);
        expect(capturedBody.delta.aiEstimatedTokens).toBe(12500);

        // Flushed counters should be zeroed out
        expect(mgr.getPendingDelta().commitsTotal).toBe(0);
        expect(mgr.getPendingDelta().shadowDuels).toBe(0);
    });

    /**
     * Validates that optOut() immediately restores 'normal' mode and notifies the Worker.
     */
    it('restores normal mode immediately on optOut()', async () => {
        const store = createMemoryStore({
            'wpokemon.study.consent': 'accepted',
            'wpokemon.study.remoteState': {
                enrolled: true,
                cohort: 'BA',
                studyMode: 'baseline',
                phase: 1,
                targetActiveDays: 10,
                activeDaysPhase1: 2,
                activeDaysPhase2: 0,
                optedOut: false,
                completed: false,
                defaultConfig: {},
            },
        });
        const mockFetch: StudyFetchLike = vi.fn(async () => ({
            ok: true,
            status: 200,
            json: async () => ({ ok: true, optedOut: true, studyMode: 'normal' }),
        }));

        const mgr = new StudyManager(store, 'https://example.workers.dev', mockFetch);
        expect(mgr.isBaselineMode()).toBe(true);

        const ok = await mgr.optOut();
        expect(ok).toBe(true);
        expect(mgr.isBaselineMode()).toBe(false);
        expect(mgr.isParticipating()).toBe(false);
        expect(mgr.getEffectiveMode()).toBe('normal');
    });

    /**
     * Validates that rolling over past midnight archives yesterday's unflushed delta
     * and flushes it with yesterday's dayKey before syncing today's delta.
     */
    it('archives and flushes prior-day delta across midnight rollover', async () => {
        const store = createMemoryStore({
            'wpokemon.study.consent': 'accepted',
            'wpokemon.study.pendingDay': '2026-12-17',
            'wpokemon.study.pendingDelta': {
                commitsTotal: 3,
                conventionalCommits: 2,
                pushesTotal: 1,
                savesCount: 0,
                filesChanged: 0,
                linesChanged: 0,
                tasksPassed: 0,
                tasksFailed: 0,
                errorsCleared: 0,
                flowTicks: 0,
                activeTicks: 20,
                aiEstimatedTokens: 0,
                shadowDuels: 0,
                webviewOpenSeconds: 0,
            },
            'wpokemon.study.remoteState': {
                enrolled: true,
                cohort: 'AB',
                studyMode: 'normal',
                phase: 1,
                targetActiveDays: 10,
                activeDaysPhase1: 0,
                activeDaysPhase2: 0,
                optedOut: false,
                completed: false,
                defaultConfig: {},
            },
        });

        const sentDays: string[] = [];
        const mockFetch: StudyFetchLike = vi.fn(async (_url, init) => {
            const body = JSON.parse(init?.body ?? '{}');
            sentDays.push(body.dayKey);
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    ok: true,
                    studyMode: 'normal',
                    phase: 1,
                    targetActiveDays: 10,
                    activeDaysPhase1: sentDays.length,
                    activeDaysPhase2: 0,
                }),
            };
        });

        const mgr = new StudyManager(store, 'https://example.workers.dev', mockFetch);
        // Trigger today's rollover by recording a save today
        mgr.recordSave();
        await mgr.flushDelta();

        expect(sentDays).toEqual(['2026-12-17', StudyManager.todayKey()]);
        expect(mgr.getPendingDelta().commitsTotal).toBe(0);
        expect(mgr.getPendingDelta().savesCount).toBe(0);
    });
});
