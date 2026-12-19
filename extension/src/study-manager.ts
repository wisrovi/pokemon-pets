import * as crypto from 'node:crypto';
import * as http from 'node:http';
import * as https from 'node:https';
import * as os from 'node:os';
import { DEFAULT_CLOUD_WORKER_URL } from './cloud-sync';

export type StudyMode = 'baseline' | 'normal';
export type StudyCohort = 'AB' | 'BA';
export type StudyConsent = 'unset' | 'accepted' | 'declined';

export interface StudyDelta {
    commitsTotal: number;
    conventionalCommits: number;
    pushesTotal: number;
    savesCount: number;
    filesChanged: number;
    linesChanged: number;
    tasksPassed: number;
    tasksFailed: number;
    errorsCleared: number;
    flowTicks: number;
    activeTicks: number;
    aiEstimatedTokens: number;
    shadowDuels: number;
    webviewOpenSeconds: number;
    pylintPassCount: number;
    pylintFailCount: number;
    coveragePassCount: number;
    precommitPassCount: number;
    precommitFailCount: number;
    cleanRefactors: number;
    suppressionsRemoved: number;
}

export interface StudyRemoteState {
    enrolled: boolean;
    cohort: StudyCohort;
    studyMode: StudyMode;
    phase: number;
    targetActiveDays: number;
    activeDaysPhase1: number;
    activeDaysPhase2: number;
    optedOut: boolean;
    completed: boolean;
    defaultConfig: Record<string, unknown>;
    etag?: string;
}

export interface StudySyncResult {
    ok: boolean;
    studyMode?: StudyMode;
    phase?: number;
    targetActiveDays?: number;
    activeDaysPhase1?: number;
    activeDaysPhase2?: number;
    justSwitched?: boolean;
    justCompleted?: boolean;
    completed?: boolean;
}

export interface StudyStateStore {
    get<T>(key: string, defaultValue: T): T;
    update(key: string, value: unknown): PromiseLike<void> | void;
}

export type FetchResponseLike = {
    ok: boolean;
    status: number;
    headers?: { get?(name: string): string | null };
    json(): Promise<any>;
};

export type StudyFetchLike = (
    url: string,
    init?: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number },
) => Promise<FetchResponseLike>;

export function emptyStudyDelta(): StudyDelta {
    return {
        commitsTotal: 0,
        conventionalCommits: 0,
        pushesTotal: 0,
        savesCount: 0,
        filesChanged: 0,
        linesChanged: 0,
        tasksPassed: 0,
        tasksFailed: 0,
        errorsCleared: 0,
        flowTicks: 0,
        activeTicks: 0,
        aiEstimatedTokens: 0,
        shadowDuels: 0,
        webviewOpenSeconds: 0,
        pylintPassCount: 0,
        pylintFailCount: 0,
        coveragePassCount: 0,
        precommitPassCount: 0,
        precommitFailCount: 0,
        cleanRefactors: 0,
        suppressionsRemoved: 0,
    };
}

export function hasNonZeroDelta(d: StudyDelta): boolean {
    return (
        d.commitsTotal > 0 ||
        d.pushesTotal > 0 ||
        d.savesCount > 0 ||
        d.filesChanged > 0 ||
        d.tasksPassed > 0 ||
        d.tasksFailed > 0 ||
        d.errorsCleared > 0 ||
        d.flowTicks > 0 ||
        d.activeTicks > 0 ||
        d.aiEstimatedTokens > 0 ||
        d.shadowDuels > 0 ||
        d.webviewOpenSeconds > 0 ||
        d.pylintPassCount > 0 ||
        d.pylintFailCount > 0 ||
        d.coveragePassCount > 0 ||
        d.precommitPassCount > 0 ||
        d.precommitFailCount > 0 ||
        d.cleanRefactors > 0 ||
        d.suppressionsRemoved > 0
    );
}

function defaultStudyFetch(
    urlStr: string,
    init?: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number },
): Promise<FetchResponseLike> {
    const timeoutMs = init?.timeoutMs ?? 2500;
    return new Promise((resolve, reject) => {
        try {
            const url = new URL(urlStr);
            const client = url.protocol === 'https:' ? https : http;
            const req = client.request(
                url,
                {
                    method: init?.method ?? 'GET',
                    timeout: timeoutMs,
                    headers: init?.headers,
                },
                res => {
                    const chunks: Buffer[] = [];
                    res.on('data', chunk => chunks.push(Buffer.from(chunk)));
                    res.on('end', () => {
                        const text = Buffer.concat(chunks).toString('utf8');
                        const etagHeader = typeof res.headers.etag === 'string' ? res.headers.etag : null;
                        resolve({
                            ok: (res.statusCode ?? 500) >= 200 && (res.statusCode ?? 500) < 300,
                            status: res.statusCode ?? 500,
                            headers: {
                                get: (name: string) => (name.toLowerCase() === 'etag' ? etagHeader : null),
                            },
                            json: async () => (text ? JSON.parse(text) : {}),
                        });
                    });
                },
            );
            req.on('error', reject);
            req.on('timeout', () => {
                req.destroy(new Error('Request timeout'));
            });
            if (init?.body) {
                req.write(init.body);
            }
            req.end();
        } catch (err) {
            reject(err);
        }
    });
}

const KEY_PARTICIPANT_ID = 'wpokemon.study.participantId';
const KEY_DEVICE_ID = 'wpokemon.study.deviceId';
const KEY_CONSENT = 'wpokemon.study.consent';
const KEY_REMOTE_STATE = 'wpokemon.study.remoteState';
const KEY_PENDING_DAY = 'wpokemon.study.pendingDay';
const KEY_PENDING_DELTA = 'wpokemon.study.pendingDelta';
const KEY_PENDING_ARCHIVE = 'wpokemon.study.pendingArchive';

export const ALLOWED_REMOTE_DEFAULT_KEYS = new Set([
    'autoDuelCommitThreshold',
    'autoDuelAiTokensThreshold',
    'aiCritBonusCapPct',
    'rewards.enabled',
    'rewards.saveCooldownSeconds',
    'rewards.commitGold',
    'rewards.pushGold',
]);

/**
 * Manages the opt-in 1-month controlled productivity study:
 * - Non-blocking remote config & authoritative `studyMode` ('baseline' vs 'normal')
 * - Pull-once defaults that never overwrite user-customized local settings
 * - Multi-device/multi-window safe incremental delta accumulation and D1 sync
 */
export class StudyManager {
    private readonly store: StudyStateStore;
    private readonly workerUrl: string;
    private readonly fetchFn: StudyFetchLike;
    private remoteState: StudyRemoteState;
    private pendingDay: string;
    private pendingDelta: StudyDelta;
    private pendingArchive: Array<{ day: string; mode: StudyMode; delta: StudyDelta }>;
    private flushing = false;

    constructor(
        store: StudyStateStore,
        workerUrl: string = DEFAULT_CLOUD_WORKER_URL,
        fetchFn: StudyFetchLike = defaultStudyFetch,
    ) {
        this.store = store;
        this.workerUrl = workerUrl.replace(/\/+$/, '');
        this.fetchFn = fetchFn;
        this.remoteState = this.store.get<StudyRemoteState>(KEY_REMOTE_STATE, {
            enrolled: false,
            cohort: 'AB',
            studyMode: 'normal',
            phase: 1,
            targetActiveDays: 10,
            activeDaysPhase1: 0,
            activeDaysPhase2: 0,
            optedOut: false,
            completed: false,
            defaultConfig: {},
        });
        this.pendingDay = this.store.get<string>(KEY_PENDING_DAY, StudyManager.todayKey());
        this.pendingDelta = {
            ...emptyStudyDelta(),
            ...this.store.get<Partial<StudyDelta>>(KEY_PENDING_DELTA, {}),
        };
        this.pendingArchive = this.store.get<Array<{ day: string; mode: StudyMode; delta: StudyDelta }>>(KEY_PENDING_ARCHIVE, []);
    }

    public static todayKey(nowMs: number = Date.now()): string {
        const d = new Date(nowMs);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    public getParticipantId(): string {
        let id = this.store.get<string>(KEY_PARTICIPANT_ID, '');
        if (!id) {
            id = 'p_' + crypto.createHash('sha256').update(crypto.randomUUID()).digest('hex').slice(0, 20);
            void this.store.update(KEY_PARTICIPANT_ID, id);
        }
        return id;
    }

    public getDeviceId(): string {
        let id = this.store.get<string>(KEY_DEVICE_ID, '');
        if (!id) {
            const raw = `${os.hostname()}:${os.platform()}:${crypto.randomUUID()}`;
            id = 'd_' + crypto.createHash('sha256').update(raw).digest('hex').slice(0, 12);
            void this.store.update(KEY_DEVICE_ID, id);
        }
        return id;
    }

    public getConsent(): StudyConsent {
        return this.store.get<StudyConsent>(KEY_CONSENT, 'unset');
    }

    public async setConsent(consent: StudyConsent): Promise<void> {
        await this.store.update(KEY_CONSENT, consent);
    }

    public getRemoteState(): StudyRemoteState {
        return { ...this.remoteState };
    }

    /**
     * Authoritative effective mode for this VS Code instance.
     * Always returns 'normal' unless the user explicitly opted in AND is in an active 'baseline' phase.
     */
    public getEffectiveMode(): StudyMode {
        if (this.getConsent() !== 'accepted') { return 'normal'; }
        if (!this.remoteState.enrolled || this.remoteState.optedOut || this.remoteState.completed) {
            return 'normal';
        }
        return this.remoteState.studyMode === 'baseline' ? 'baseline' : 'normal';
    }

    public isBaselineMode(): boolean {
        return this.getEffectiveMode() === 'baseline';
    }

    public isParticipating(): boolean {
        return this.getConsent() === 'accepted'
            && this.remoteState.enrolled
            && !this.remoteState.optedOut
            && !this.remoteState.completed;
    }

    /**
     * Non-blocking startup sync: fetches remote defaults and authoritative `studyMode`
     * using ETag caching. Falls back gracefully to cached state if offline.
     */
    public async refreshConfig(): Promise<StudyRemoteState> {
        const participantId = this.getParticipantId();
        const url = `${this.workerUrl}/api/study/config?participantId=${encodeURIComponent(participantId)}`;
        const headers: Record<string, string> = {};
        if (this.remoteState.etag) {
            headers['If-None-Match'] = this.remoteState.etag;
        }
        try {
            const res = await this.fetchFn(url, { method: 'GET', headers, timeoutMs: 2500 });
            if (res.status === 304) {
                return this.getRemoteState();
            }
            if (!res.ok) {
                return this.getRemoteState();
            }
            const data = await res.json();
            const etag = res.headers?.get?.('etag') ?? this.remoteState.etag;
            this.remoteState = {
                enrolled: Boolean(data.enrolled),
                cohort: data.cohort === 'BA' ? 'BA' : 'AB',
                studyMode: data.studyMode === 'baseline' ? 'baseline' : 'normal',
                phase: Number(data.phase ?? 1),
                targetActiveDays: Number(data.targetActiveDays ?? 10),
                activeDaysPhase1: Number(data.activeDaysPhase1 ?? 0),
                activeDaysPhase2: Number(data.activeDaysPhase2 ?? 0),
                optedOut: Boolean(data.optedOut),
                completed: Boolean(data.completed),
                defaultConfig: (data.defaultConfig && typeof data.defaultConfig === 'object') ? data.defaultConfig : {},
                etag: etag ?? undefined,
            };
            await this.store.update(KEY_REMOTE_STATE, this.remoteState);
        } catch {
            // Offline or timeout: keep cached remoteState
        }
        return this.getRemoteState();
    }

    /**
     * Applies remote default settings ONLY for keys the user has NOT customized locally.
     */
    public async applyRemoteDefaults(
        defaultConfig: Record<string, unknown>,
        hasLocalOverride: (key: string) => boolean,
        updateSetting: (key: string, value: unknown) => PromiseLike<void> | void,
    ): Promise<string[]> {
        const applied: string[] = [];
        for (const [key, value] of Object.entries(defaultConfig)) {
            if (!ALLOWED_REMOTE_DEFAULT_KEYS.has(key)) { continue; }
            if (hasLocalOverride(key)) { continue; }
            await updateSetting(key, value);
            applied.push(key);
        }
        return applied;
    }

    public async enroll(isExistingUser: boolean): Promise<StudyRemoteState | null> {
        const participantId = this.getParticipantId();
        try {
            const res = await this.fetchFn(`${this.workerUrl}/api/study/enroll`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ participantId, isExistingUser }),
                timeoutMs: 4000,
            });
            if (!res.ok) { return null; }
            const data = await res.json();
            await this.setConsent('accepted');
            this.remoteState = {
                ...this.remoteState,
                enrolled: Boolean(data.enrolled ?? true),
                cohort: data.cohort === 'BA' ? 'BA' : 'AB',
                studyMode: data.studyMode === 'baseline' ? 'baseline' : 'normal',
                phase: Number(data.phase ?? 1),
                targetActiveDays: Number(data.targetActiveDays ?? 10),
                activeDaysPhase1: Number(data.activeDaysPhase1 ?? 0),
                activeDaysPhase2: Number(data.activeDaysPhase2 ?? 0),
                optedOut: Boolean(data.optedOut),
                completed: Boolean(data.completed),
            };
            await this.store.update(KEY_REMOTE_STATE, this.remoteState);
            return this.getRemoteState();
        } catch {
            return null;
        }
    }

    public async optOut(): Promise<boolean> {
        await this.setConsent('declined');
        this.remoteState = {
            ...this.remoteState,
            optedOut: true,
            studyMode: 'normal',
        };
        await this.store.update(KEY_REMOTE_STATE, this.remoteState);
        try {
            await this.fetchFn(`${this.workerUrl}/api/study/enroll`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ participantId: this.getParticipantId(), optOut: true }),
                timeoutMs: 3000,
            });
            return true;
        } catch {
            return false;
        }
    }

    // ── Metric recording (only accumulates when participating) ────────────

    private ensureDayRollover(nowMs: number = Date.now()): void {
        const today = StudyManager.todayKey(nowMs);
        if (this.pendingDay !== today) {
            if (hasNonZeroDelta(this.pendingDelta)) {
                const existing = this.pendingArchive.find(
                    e => e.day === this.pendingDay && e.mode === this.getEffectiveMode(),
                );
                if (existing) {
                    for (const k of Object.keys(this.pendingDelta) as Array<keyof StudyDelta>) {
                        if (k === 'aiEstimatedTokens') {
                            existing.delta[k] = Math.max(existing.delta[k] ?? 0, this.pendingDelta[k]);
                        } else {
                            existing.delta[k] = (existing.delta[k] ?? 0) + (this.pendingDelta[k] ?? 0);
                        }
                    }
                } else {
                    this.pendingArchive.push({
                        day: this.pendingDay,
                        mode: this.getEffectiveMode(),
                        delta: { ...this.pendingDelta },
                    });
                }
                if (this.pendingArchive.length > 30) {
                    this.pendingArchive = this.pendingArchive.slice(-30);
                }
                void this.store.update(KEY_PENDING_ARCHIVE, this.pendingArchive);
            }
            this.pendingDay = today;
            this.pendingDelta = emptyStudyDelta();
            void this.store.update(KEY_PENDING_DAY, this.pendingDay);
            void this.store.update(KEY_PENDING_DELTA, this.pendingDelta);
        }
    }

    private persistDelta(): void {
        void this.store.update(KEY_PENDING_DAY, this.pendingDay);
        void this.store.update(KEY_PENDING_DELTA, this.pendingDelta);
    }

    public recordCommit(isConventional: boolean, filesChanged = 0, linesChanged = 0): void {
        if (!this.isParticipating()) { return; }
        this.ensureDayRollover();
        this.pendingDelta.commitsTotal += 1;
        if (isConventional) { this.pendingDelta.conventionalCommits += 1; }
        this.pendingDelta.filesChanged += Math.max(0, Math.floor(filesChanged));
        this.pendingDelta.linesChanged += Math.max(0, Math.floor(linesChanged));
        this.persistDelta();
    }

    public recordPush(): void {
        if (!this.isParticipating()) { return; }
        this.ensureDayRollover();
        this.pendingDelta.pushesTotal += 1;
        this.persistDelta();
    }

    public recordSave(): void {
        if (!this.isParticipating()) { return; }
        this.ensureDayRollover();
        this.pendingDelta.savesCount += 1;
        this.persistDelta();
    }

    public recordTaskResult(passed: boolean): void {
        if (!this.isParticipating()) { return; }
        this.ensureDayRollover();
        if (passed) {
            this.pendingDelta.tasksPassed += 1;
        } else {
            this.pendingDelta.tasksFailed += 1;
        }
        this.persistDelta();
    }

    public recordErrorCleared(): void {
        if (!this.isParticipating()) { return; }
        this.ensureDayRollover();
        this.pendingDelta.errorsCleared += 1;
        this.persistDelta();
    }

    public recordTick(inFlow: boolean, hadActivity: boolean, webviewOpenSeconds = 0): void {
        if (!this.isParticipating()) { return; }
        this.ensureDayRollover();
        if (inFlow) { this.pendingDelta.flowTicks += 1; }
        if (hadActivity) { this.pendingDelta.activeTicks += 1; }
        if (webviewOpenSeconds > 0) {
            this.pendingDelta.webviewOpenSeconds += Math.floor(webviewOpenSeconds);
        }
        this.persistDelta();
    }

    public recordAiTokens(tokens: number): void {
        if (!this.isParticipating()) { return; }
        this.ensureDayRollover();
        this.pendingDelta.aiEstimatedTokens = Math.max(
            this.pendingDelta.aiEstimatedTokens,
            Math.max(0, Math.floor(tokens)),
        );
        this.persistDelta();
    }

    public recordShadowDuel(): void {
        if (!this.isParticipating()) { return; }
        this.ensureDayRollover();
        this.pendingDelta.shadowDuels += 1;
        this.persistDelta();
    }

    public recordQualityGate(counts: Partial<Pick<StudyDelta,
        'pylintPassCount' | 'pylintFailCount' | 'coveragePassCount' |
        'precommitPassCount' | 'precommitFailCount' | 'cleanRefactors' | 'suppressionsRemoved'>>): void {
        if (!this.isParticipating()) { return; }
        this.ensureDayRollover();
        this.pendingDelta.pylintPassCount += Math.max(0, Math.floor(counts.pylintPassCount ?? 0));
        this.pendingDelta.pylintFailCount += Math.max(0, Math.floor(counts.pylintFailCount ?? 0));
        this.pendingDelta.coveragePassCount += Math.max(0, Math.floor(counts.coveragePassCount ?? 0));
        this.pendingDelta.precommitPassCount += Math.max(0, Math.floor(counts.precommitPassCount ?? 0));
        this.pendingDelta.precommitFailCount += Math.max(0, Math.floor(counts.precommitFailCount ?? 0));
        this.pendingDelta.cleanRefactors += Math.max(0, Math.floor(counts.cleanRefactors ?? 0));
        this.pendingDelta.suppressionsRemoved += Math.max(0, Math.floor(counts.suppressionsRemoved ?? 0));
        this.persistDelta();
    }

    public getPendingDelta(): StudyDelta {
        return { ...this.pendingDelta };
    }

    public async flushDelta(): Promise<StudySyncResult | null> {
        if (!this.isParticipating() || this.flushing) { return null; }
        if (this.pendingArchive.length === 0 && !hasNonZeroDelta(this.pendingDelta)) { return null; }

        this.flushing = true;
        let lastResult: StudySyncResult | null = null;
        try {
            // Flush any archived prior-day buckets first so midnight rollover never loses data
            while (this.pendingArchive.length > 0) {
                const entry = this.pendingArchive[0];
                const archRes = await this.fetchFn(`${this.workerUrl}/api/study/sync`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        participantId: this.getParticipantId(),
                        deviceId: this.getDeviceId(),
                        dayKey: entry.day,
                        studyMode: entry.mode,
                        delta: entry.delta,
                    }),
                    timeoutMs: 4000,
                });
                if (!archRes.ok) { break; }
                this.pendingArchive.shift();
                void this.store.update(KEY_PENDING_ARCHIVE, this.pendingArchive);
            }

            if (!hasNonZeroDelta(this.pendingDelta)) { return lastResult; }
            const snapshotDay = this.pendingDay;
            const snapshotDelta = { ...this.pendingDelta };
            const mode = this.getEffectiveMode();

            const res = await this.fetchFn(`${this.workerUrl}/api/study/sync`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    participantId: this.getParticipantId(),
                    deviceId: this.getDeviceId(),
                    dayKey: snapshotDay,
                    studyMode: mode,
                    delta: snapshotDelta,
                }),
                timeoutMs: 4000,
            });
            if (!res.ok) { return null; }
            const data = await res.json();

            // Only subtract from current pendingDelta if day did not roll over mid-flight
            if (this.pendingDay === snapshotDay) {
                this.pendingDelta.commitsTotal = Math.max(0, this.pendingDelta.commitsTotal - snapshotDelta.commitsTotal);
                this.pendingDelta.conventionalCommits = Math.max(0, this.pendingDelta.conventionalCommits - snapshotDelta.conventionalCommits);
                this.pendingDelta.pushesTotal = Math.max(0, this.pendingDelta.pushesTotal - snapshotDelta.pushesTotal);
                this.pendingDelta.savesCount = Math.max(0, this.pendingDelta.savesCount - snapshotDelta.savesCount);
                this.pendingDelta.filesChanged = Math.max(0, this.pendingDelta.filesChanged - snapshotDelta.filesChanged);
                this.pendingDelta.linesChanged = Math.max(0, this.pendingDelta.linesChanged - snapshotDelta.linesChanged);
                this.pendingDelta.tasksPassed = Math.max(0, this.pendingDelta.tasksPassed - snapshotDelta.tasksPassed);
                this.pendingDelta.tasksFailed = Math.max(0, this.pendingDelta.tasksFailed - snapshotDelta.tasksFailed);
                this.pendingDelta.errorsCleared = Math.max(0, this.pendingDelta.errorsCleared - snapshotDelta.errorsCleared);
                this.pendingDelta.flowTicks = Math.max(0, this.pendingDelta.flowTicks - snapshotDelta.flowTicks);
                this.pendingDelta.activeTicks = Math.max(0, this.pendingDelta.activeTicks - snapshotDelta.activeTicks);
                this.pendingDelta.shadowDuels = Math.max(0, this.pendingDelta.shadowDuels - snapshotDelta.shadowDuels);
                this.pendingDelta.webviewOpenSeconds = Math.max(0, this.pendingDelta.webviewOpenSeconds - snapshotDelta.webviewOpenSeconds);
                this.pendingDelta.pylintPassCount = Math.max(0, this.pendingDelta.pylintPassCount - snapshotDelta.pylintPassCount);
                this.pendingDelta.pylintFailCount = Math.max(0, this.pendingDelta.pylintFailCount - snapshotDelta.pylintFailCount);
                this.pendingDelta.coveragePassCount = Math.max(0, this.pendingDelta.coveragePassCount - snapshotDelta.coveragePassCount);
                this.pendingDelta.precommitPassCount = Math.max(0, this.pendingDelta.precommitPassCount - snapshotDelta.precommitPassCount);
                this.pendingDelta.precommitFailCount = Math.max(0, this.pendingDelta.precommitFailCount - snapshotDelta.precommitFailCount);
                this.pendingDelta.cleanRefactors = Math.max(0, this.pendingDelta.cleanRefactors - snapshotDelta.cleanRefactors);
                this.pendingDelta.suppressionsRemoved = Math.max(0, this.pendingDelta.suppressionsRemoved - snapshotDelta.suppressionsRemoved);
                this.persistDelta();
            }

            this.remoteState = {
                ...this.remoteState,
                studyMode: data.studyMode === 'baseline' ? 'baseline' : 'normal',
                phase: Number(data.phase ?? this.remoteState.phase),
                targetActiveDays: Number(data.targetActiveDays ?? this.remoteState.targetActiveDays),
                activeDaysPhase1: Number(data.activeDaysPhase1 ?? this.remoteState.activeDaysPhase1),
                activeDaysPhase2: Number(data.activeDaysPhase2 ?? this.remoteState.activeDaysPhase2),
                completed: Boolean(data.completed ?? this.remoteState.completed),
            };
            await this.store.update(KEY_REMOTE_STATE, this.remoteState);

            lastResult = {
                ok: true,
                studyMode: this.remoteState.studyMode,
                phase: this.remoteState.phase,
                targetActiveDays: this.remoteState.targetActiveDays,
                activeDaysPhase1: this.remoteState.activeDaysPhase1,
                activeDaysPhase2: this.remoteState.activeDaysPhase2,
                justSwitched: Boolean(data.justSwitched),
                justCompleted: Boolean(data.justCompleted),
                completed: this.remoteState.completed,
            };
            return lastResult;
        } catch {
            return null;
        } finally {
            this.flushing = false;
        }
    }
}
