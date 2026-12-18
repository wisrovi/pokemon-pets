import * as http from 'node:http';
import * as https from 'node:https';
import * as os from 'node:os';

export const DEFAULT_CLOUD_WORKER_URL = 'https://wpokemon-team-worker.wisrovi-rodriguez.workers.dev';

export type DefaultCloudIdentity = {
    workerUrl: string;
    trainerId: string;
    trainerName: string;
    token: string;
};

/**
 * Computes automatic zero-config Cloud identity from local OS user and hostname.
 */
export function getDefaultCloudIdentity(
    username?: string,
    hostname?: string,
): DefaultCloudIdentity {
    let resolvedUser = (username ?? '').trim();
    if (!resolvedUser) {
        try {
            resolvedUser = os.userInfo().username.trim();
        } catch {
            resolvedUser = (process.env.USER || process.env.USERNAME || 'trainer').trim();
        }
    }
    if (!resolvedUser) {
        resolvedUser = 'trainer';
    }
    const resolvedHost = (hostname ?? os.hostname() ?? 'localhost').trim() || 'localhost';
    const shortHost = resolvedHost.slice(0, 6);
    const token = resolvedHost.length >= 6 ? resolvedHost : resolvedHost.padEnd(6, '_');
    return {
        workerUrl: DEFAULT_CLOUD_WORKER_URL,
        trainerId: `${resolvedUser}@${shortHost}`,
        trainerName: resolvedUser,
        token,
    };
}

export type CloudConfig = {
    workerUrl: string;
    teamCode: string;
    trainerId: string;
    trainerName: string;
    token: string;
};

export type IncomingRaid = {
    id: string;
    team_code: string;
    attacker_id: string;
    attacker_name: string;
    defender_id: string;
    defender_name: string;
    raider_specie: string;
    raider_name: string;
    raider_power: number;
    status: string;
    created_at: number;
};

export type TeamSyncPayload = {
    notModified?: boolean;
    etag?: string;
    incomingRaids: IncomingRaid[];
    recentResolved: Array<{ id: string; summary: string; winner_id: string; attacker_id: string; defender_id: string }>;
    boss?: { boss_specie: string; boss_name: string; hp: number; max_hp: number; defeated_count: number };
    mission?: { goal_commits: number; progress_commits: number };
    leaderboard: Array<{ id: string; display_name: string; raid_stars: number; defense_medals: number; code_score: number }>;
    latestTournament?: { summary: string; winner_name: string } | null;
};

export const RAIDER_COOLDOWN_MS = 15 * 60 * 1000;
export const POLL_MIN_INTERVAL_MS = 15 * 1000;

type FetchResponseLike = {
    ok: boolean;
    status: number;
    json(): Promise<any>;
};
type FetchLike = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<FetchResponseLike>;

/** Works on both Node 18+ (global fetch) and older VS Code / code-server Node 16 runtimes. */
function defaultHttpFetch(url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }): Promise<FetchResponseLike> {
    if (typeof globalThis.fetch === 'function') {
        return globalThis.fetch(url, init);
    }
    return new Promise((resolve, reject) => {
        const parsed = new URL(url);
        const mod = parsed.protocol === 'https:' ? https : http;
        const req = mod.request(parsed, {
            method: init?.method ?? 'GET',
            headers: init?.headers,
        }, res => {
            const chunks: Buffer[] = [];
            res.on('data', c => chunks.push(Buffer.from(c)));
            res.on('end', () => {
                const status = res.statusCode ?? 500;
                const text = Buffer.concat(chunks).toString('utf8');
                resolve({
                    ok: status >= 200 && status < 300,
                    status,
                    json: async () => {
                        if (!text.trim()) { return {}; }
                        try { return JSON.parse(text); } catch { return {}; }
                    },
                });
            });
        });
        req.on('error', reject);
        if (init?.body) { req.write(init.body); }
        req.end();
    });
}

export class CloudSyncService {
    private lastEtag = '';
    private lastPollAt = 0;
    private lastRaiderAt = 0;
    private lastUploadedSnapshot: Record<string, unknown> | null = null;
    private pendingBatch = { commits: 0, testsPassed: 0, bugFixes: 0 };
    private registered = false;

    constructor(
        private getConfig: () => CloudConfig | null,
        private fetchFn: FetchLike = defaultHttpFetch,
    ) {}

    public isConfigured(): boolean {
        const cfg = this.getConfig();
        return Boolean(cfg && cfg.workerUrl && cfg.teamCode && cfg.trainerId && cfg.token.length >= 6);
    }

    public queueActivity(delta: { commits?: number; testsPassed?: number; bugFixes?: number }): void {
        this.pendingBatch.commits += Math.max(0, Math.floor(delta.commits ?? 0));
        this.pendingBatch.testsPassed += Math.max(0, Math.floor(delta.testsPassed ?? 0));
        this.pendingBatch.bugFixes += Math.max(0, Math.floor(delta.bugFixes ?? 0));
    }

    public getPendingBatch() {
        return { ...this.pendingBatch };
    }

    private buildHeaders(cfg: CloudConfig, extra: Record<string, string> = {}): Record<string, string> {
        return {
            'Content-Type': 'application/json',
            'X-Trainer-Id': cfg.trainerId,
            'X-Team-Code': cfg.teamCode,
            'Authorization': `Bearer ${cfg.token}`,
            ...extra,
        };
    }

    private baseUrl(cfg: CloudConfig): string {
        return cfg.workerUrl.replace(/\/+$/, '');
    }

    public async ensureRegistered(): Promise<boolean> {
        const cfg = this.getConfig();
        if (!cfg || !this.isConfigured()) { return false; }
        if (this.registered) { return true; }
        const res = await this.fetchFn(`${this.baseUrl(cfg)}/api/auth/register`, {
            method: 'POST',
            headers: this.buildHeaders(cfg),
            body: JSON.stringify({ displayName: cfg.trainerName || cfg.trainerId }),
        });
        if (res.ok) {
            this.registered = true;
            return true;
        }
        return false;
    }

    public resetRegistration(): void {
        this.registered = false;
        this.lastEtag = '';
    }

    public async pollTeamSync(
        isWindowFocused: boolean,
        force = false,
        nowMs = Date.now(),
        isWebviewVisible = false,
    ): Promise<TeamSyncPayload | null> {
        if (!isWindowFocused && !isWebviewVisible && !force) { return null; }
        if (!force && nowMs - this.lastPollAt < POLL_MIN_INTERVAL_MS) { return null; }
        const cfg = this.getConfig();
        if (!cfg || !this.isConfigured()) { return null; }
        if (!(await this.ensureRegistered())) { return null; }

        this.lastPollAt = nowMs;
        const headers = this.buildHeaders(cfg, this.lastEtag ? { 'If-None-Match': this.lastEtag } : {});
        const res = await this.fetchFn(`${this.baseUrl(cfg)}/api/team/sync`, { method: 'GET', headers });
        if (res.status === 304) {
            return { notModified: true, incomingRaids: [], recentResolved: [], leaderboard: [] };
        }
        if (!res.ok) { return null; }
        const data = await res.json() as TeamSyncPayload;
        if (data.etag) { this.lastEtag = data.etag; }
        return data;
    }

    public async flushActivity(
        raiderPet: { specie: string; name: string; power: number } | null,
        nowMs = Date.now(),
    ): Promise<{ dispatchedRaid?: { targetName: string; raiderName: string } | null; bossDamage?: number } | null> {
        const { commits, testsPassed, bugFixes } = this.pendingBatch;
        if (commits === 0 && testsPassed === 0 && bugFixes === 0) { return null; }
        const cfg = this.getConfig();
        if (!cfg || !this.isConfigured()) { return null; }
        if (!(await this.ensureRegistered())) { return null; }

        const canSendRaider = Boolean(raiderPet && (nowMs - this.lastRaiderAt >= RAIDER_COOLDOWN_MS));
        const payload = {
            commits,
            testsPassed,
            bugFixes,
            raider: canSendRaider ? raiderPet : undefined,
        };
        const res = await this.fetchFn(`${this.baseUrl(cfg)}/api/events/batch`, {
            method: 'POST',
            headers: this.buildHeaders(cfg),
            body: JSON.stringify(payload),
        });
        if (!res.ok) { return null; }

        this.pendingBatch = { commits: 0, testsPassed: 0, bugFixes: 0 };
        const data = await res.json() as { etag?: string; dispatchedRaid?: { targetName: string; raiderName: string } | null; bossDamage?: number };
        if (data.etag) { this.lastEtag = data.etag; }
        if (data.dispatchedRaid) { this.lastRaiderAt = nowMs; }
        return data;
    }

    public async forceRaid(
        raiderPet: { specie: string; name: string; power: number },
        nowMs = Date.now(),
        targetId?: string,
    ): Promise<{ dispatchedRaid?: { id?: string; targetName: string; raiderName: string } | null; error?: string } | null> {
        const cfg = this.getConfig();
        if (!cfg || !this.isConfigured()) { return { error: 'Not configured' }; }
        if (!(await this.ensureRegistered())) { return { error: 'Auth failed' }; }
        const res = await this.fetchFn(`${this.baseUrl(cfg)}/api/events/batch`, {
            method: 'POST',
            headers: this.buildHeaders(cfg),
            body: JSON.stringify({ commits: 0, testsPassed: 0, bugFixes: 0, force: true, targetId: targetId || undefined, raider: raiderPet }),
        });
        const data = await res.json().catch(() => ({})) as { etag?: string; error?: string; dispatchedRaid?: { id?: string; targetName: string; raiderName: string } | null };
        if (data.etag) { this.lastEtag = data.etag; }
        if (data.dispatchedRaid) { this.lastRaiderAt = nowMs; }
        return data;
    }

    public async resolveRaid(raidId: string, defenderWon: boolean, defenderPetName: string): Promise<{ summary?: string; etag?: string } | null> {
        const cfg = this.getConfig();
        if (!cfg || !this.isConfigured()) { return null; }
        const res = await this.fetchFn(`${this.baseUrl(cfg)}/api/raids/resolve`, {
            method: 'POST',
            headers: this.buildHeaders(cfg),
            body: JSON.stringify({ raidId, defenderWon, defenderPetName }),
        });
        if (!res.ok) { return null; }
        const data = await res.json() as { summary?: string; etag?: string };
        if (data.etag) { this.lastEtag = data.etag; }
        return data;
    }

    public async uploadCloudSave(saveJson: string): Promise<{ ok: boolean; skipped?: boolean; delta?: boolean }> {
        const cfg = this.getConfig();
        if (!cfg || !this.isConfigured()) { return { ok: false }; }
        if (!(await this.ensureRegistered())) { return { ok: false }; }

        let parsed: Record<string, unknown>;
        try {
            parsed = JSON.parse(saveJson) as Record<string, unknown>;
        } catch {
            return { ok: false };
        }
        let payloadBody = saveJson;
        let isDelta = false;
        if (this.lastUploadedSnapshot) {
            const patch: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(parsed)) {
                if (JSON.stringify(this.lastUploadedSnapshot[k]) !== JSON.stringify(v)) {
                    patch[k] = v;
                }
            }
            if (Object.keys(patch).length === 0) {
                return { ok: true, skipped: true };
            }
            payloadBody = JSON.stringify({ patch });
            isDelta = true;
        }

        const res = await this.fetchFn(`${this.baseUrl(cfg)}/api/save/sync`, {
            method: 'POST',
            headers: this.buildHeaders(cfg),
            body: payloadBody,
        });
        if (res.ok) {
            this.lastUploadedSnapshot = parsed;
        }
        return { ok: res.ok, delta: isDelta };
    }

    public async createTeam(code: string, name: string, isPublic = true): Promise<{ ok: boolean; error?: string; team?: { code: string; name: string } }> {
        const cfg = this.getConfig();
        if (!cfg || !this.isConfigured()) { return { ok: false, error: 'Not configured' }; }
        if (!(await this.ensureRegistered())) { return { ok: false, error: 'Auth failed' }; }
        const res = await this.fetchFn(`${this.baseUrl(cfg)}/api/teams/create`, {
            method: 'POST',
            headers: this.buildHeaders(cfg),
            body: JSON.stringify({ code, name, isPublic }),
        });
        const data = await res.json().catch(() => ({})) as { ok?: boolean; error?: string; team?: { code: string; name: string }; etag?: string };
        if (data.etag) { this.lastEtag = data.etag; }
        return { ok: res.ok && Boolean(data.ok), error: data.error, team: data.team };
    }

    public async joinTeam(code: string): Promise<{ ok: boolean; error?: string; team?: { code: string; name: string } }> {
        const cfg = this.getConfig();
        if (!cfg || !this.isConfigured()) { return { ok: false, error: 'Not configured' }; }
        if (!(await this.ensureRegistered())) { return { ok: false, error: 'Auth failed' }; }
        const res = await this.fetchFn(`${this.baseUrl(cfg)}/api/teams/join`, {
            method: 'POST',
            headers: this.buildHeaders(cfg),
            body: JSON.stringify({ code }),
        });
        const data = await res.json().catch(() => ({})) as { ok?: boolean; error?: string; team?: { code: string; name: string }; etag?: string };
        if (data.etag) { this.lastEtag = data.etag; }
        return { ok: res.ok && Boolean(data.ok), error: data.error, team: data.team };
    }

    public async searchTeams(query = ''): Promise<Array<{ code: string; name: string; members: number }>> {
        const cfg = this.getConfig();
        if (!cfg || !this.isConfigured()) { return []; }
        if (!(await this.ensureRegistered())) { return []; }
        const res = await this.fetchFn(`${this.baseUrl(cfg)}/api/teams/search?q=${encodeURIComponent(query)}`, {
            method: 'GET',
            headers: this.buildHeaders(cfg),
        });
        if (!res.ok) { return []; }
        const data = await res.json().catch(() => ({})) as { teams?: Array<{ code: string; name: string; members: number }> };
        return Array.isArray(data.teams) ? data.teams : [];
    }

    public async downloadCloudSave(): Promise<{ saveJson: string | null; updatedAt: number } | null> {
        const cfg = this.getConfig();
        if (!cfg || !this.isConfigured()) { return null; }
        if (!(await this.ensureRegistered())) { return null; }
        const res = await this.fetchFn(`${this.baseUrl(cfg)}/api/save/sync`, {
            method: 'GET',
            headers: this.buildHeaders(cfg),
        });
        if (!res.ok) { return null; }
        return await res.json() as { saveJson: string | null; updatedAt: number };
    }

    public async triggerAutoTournament(): Promise<{ tournament?: { summary: string; winner_name: string } } | null> {
        const cfg = this.getConfig();
        if (!cfg || !this.isConfigured()) { return null; }
        if (!(await this.ensureRegistered())) { return null; }
        const res = await this.fetchFn(`${this.baseUrl(cfg)}/api/tournament/auto`, {
            method: 'POST',
            headers: this.buildHeaders(cfg),
        });
        if (!res.ok) { return null; }
        return await res.json() as { tournament?: { summary: string; winner_name: string } };
    }
}
