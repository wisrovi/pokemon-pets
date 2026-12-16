import * as assert from 'assert';
import { describe, it } from 'vitest';
import { CloudSyncService, DEFAULT_CLOUD_WORKER_URL, getDefaultCloudIdentity, RAIDER_COOLDOWN_MS } from '../cloud-sync';
import { handleWorkerRequest, type D1DatabaseLike, type D1PreparedStatementLike, type WorkerEnv } from '../../../worker/src/index';

/** Lightweight in-memory D1 mock for testing Worker SQL flows in Docker. */
function createMockD1(): D1DatabaseLike {
    const teams = new Map<string, any>();
    const trainers = new Map<string, any>();
    const raids = new Map<string, any>();
    const bosses = new Map<string, any>();
    const missions = new Map<string, any>();
    const tournaments = new Map<string, any>();
    const rateLimits = new Map<string, any>();

    function makeStmt(sql: string, args: unknown[] = []): D1PreparedStatementLike {
        const exec = async () => {
            const s = sql.trim();
            if (s.startsWith('SELECT code FROM teams WHERE code = ?')) {
                const row = teams.get(String(args[0]));
                return row ? [row] : [];
            }
            if (s.startsWith('SELECT code, name, owner_id FROM teams WHERE code = ?')) {
                const row = teams.get(String(args[0]));
                return row ? [row] : [];
            }
            if (s.startsWith('INSERT INTO teams')) {
                const [code, name, owner_id, is_public, created_at] = args as any[];
                teams.set(code, { code, name, owner_id, is_public, created_at });
                return [];
            }
            if (s.startsWith('UPDATE trainers SET team_code = ?, updated_at = ? WHERE id = ?')) {
                const [team_code, updated_at, id] = args as any[];
                const row = trainers.get(id);
                if (row) { Object.assign(row, { team_code, updated_at }); }
                return [];
            }
            if (s.startsWith('SELECT t.code, t.name, t.owner_id, COUNT(tr.id) AS members FROM teams')) {
                const qRaw = String(args[0] ?? '').toUpperCase();
                return [...teams.values()]
                    .filter(t => t.is_public === 1 || t.code === qRaw)
                    .map(t => ({
                        code: t.code,
                        name: t.name,
                        owner_id: t.owner_id,
                        members: [...trainers.values()].filter(tr => tr.team_code === t.code).length,
                    }));
            }
            if (s.startsWith('SELECT cloud_save_json FROM trainers WHERE id = ?')) {
                const t = trainers.get(String(args[0]));
                return t ? [{ cloud_save_json: t.cloud_save_json }] : [];
            }
            if (s.startsWith('SELECT id, team_code, display_name, token_hash FROM trainers WHERE id = ?')) {
                const row = trainers.get(String(args[0]));
                return row ? [row] : [];
            }
            if (s.startsWith('INSERT INTO trainers')) {
                const [id, team_code, display_name, token_hash, updated_at] = args as any[];
                trainers.set(id, { id, team_code, display_name, token_hash, raid_stars: 0, defense_medals: 0, code_score: 0, cloud_save_json: null, updated_at });
                return [];
            }
            if (s.startsWith('UPDATE trainers SET team_code = ?, display_name = ?, updated_at = ? WHERE id = ?')) {
                const [team_code, display_name, updated_at, id] = args as any[];
                const row = trainers.get(id);
                if (row) { Object.assign(row, { team_code, display_name, updated_at }); }
                return [];
            }
            if (s.startsWith('SELECT * FROM team_bosses')) {
                const row = bosses.get(`${args[0]}:${args[1]}`);
                return row ? [row] : [];
            }
            if (s.startsWith('INSERT OR IGNORE INTO team_bosses')) {
                const [team_code, week_key, boss_specie, boss_name, hp, max_hp, updated_at] = args as any[];
                const k = `${team_code}:${week_key}`;
                if (!bosses.has(k)) {
                    bosses.set(k, { team_code, week_key, boss_specie, boss_name, hp, max_hp, defeated_count: 0, updated_at });
                }
                return [];
            }
            if (s.startsWith('UPDATE team_bosses SET hp = ?')) {
                const [hp, defeatedInc, updated_at, team_code, week_key] = args as any[];
                const row = bosses.get(`${team_code}:${week_key}`);
                if (row) { row.hp = hp; row.defeated_count += defeatedInc; row.updated_at = updated_at; }
                return [];
            }
            if (s.startsWith('SELECT * FROM team_missions')) {
                const row = missions.get(`${args[0]}:${args[1]}`);
                return row ? [row] : [];
            }
            if (s.startsWith('INSERT OR IGNORE INTO team_missions')) {
                const [team_code, week_key, updated_at] = args as any[];
                const k = `${team_code}:${week_key}`;
                if (!missions.has(k)) {
                    missions.set(k, { team_code, week_key, goal_commits: 25, progress_commits: 0, updated_at });
                }
                return [];
            }
            if (s.startsWith('UPDATE team_missions SET progress_commits =')) {
                const [commits, updated_at, team_code, week_key] = args as any[];
                const row = missions.get(`${team_code}:${week_key}`);
                if (row) { row.progress_commits += commits; row.updated_at = updated_at; }
                return [];
            }
            if (s.startsWith('SELECT event_count, last_raid_at FROM rate_limits')) {
                const row = rateLimits.get(`${args[0]}:${args[1]}`);
                return row ? [row] : [];
            }
            if (s.startsWith('INSERT INTO rate_limits')) {
                const [trainer_id, day_key] = args as any[];
                rateLimits.set(`${trainer_id}:${day_key}`, { trainer_id, day_key, event_count: 0, last_raid_at: 0 });
                return [];
            }
            if (s.startsWith('UPDATE rate_limits SET event_count = event_count + 1')) {
                const row = rateLimits.get(`${args[0]}:${args[1]}`);
                if (row) { row.event_count += 1; }
                return [];
            }
            if (s.startsWith('UPDATE rate_limits SET last_raid_at = ?')) {
                const [last_raid_at, trainer_id, day_key] = args as any[];
                const row = rateLimits.get(`${trainer_id}:${day_key}`);
                if (row) { row.last_raid_at = last_raid_at; }
                return [];
            }
            if (s.startsWith('UPDATE trainers SET code_score = code_score + ?')) {
                const [gain, updated_at, id] = args as any[];
                const row = trainers.get(id);
                if (row) { row.code_score += gain; row.updated_at = updated_at; }
                return [];
            }
            if (s.startsWith('SELECT id, display_name FROM trainers WHERE team_code = ? AND id != ?')) {
                return [...trainers.values()].filter(t => t.team_code === args[0] && t.id !== args[1]);
            }
            if (s.startsWith('INSERT INTO raids')) {
                const [id, team_code, attacker_id, attacker_name, defender_id, defender_name, raider_specie, raider_name, raider_power, created_at] = args as any[];
                raids.set(id, { id, team_code, attacker_id, attacker_name, defender_id, defender_name, raider_specie, raider_name, raider_power, status: 'pending', created_at });
                return [];
            }
            if (s.startsWith("SELECT * FROM raids WHERE team_code = ? AND defender_id = ? AND status = 'pending'")) {
                return [...raids.values()].filter(r => r.team_code === args[0] && r.defender_id === args[1] && r.status === 'pending');
            }
            if (s.startsWith("SELECT * FROM raids WHERE team_code = ? AND (attacker_id = ? OR defender_id = ?) AND status = 'resolved'")) {
                return [...raids.values()].filter(r => r.team_code === args[0] && (r.attacker_id === args[1] || r.defender_id === args[2]) && r.status === 'resolved');
            }
            if (s.startsWith("SELECT * FROM raids WHERE id = ? AND defender_id = ? AND status = 'pending'")) {
                const r = raids.get(String(args[0]));
                return (r && r.defender_id === args[1] && r.status === 'pending') ? [r] : [];
            }
            if (s.startsWith("UPDATE raids SET status = 'resolved'")) {
                const [winner_id, summary, resolved_at, id] = args as any[];
                const r = raids.get(id);
                if (r) { Object.assign(r, { status: 'resolved', winner_id, summary, resolved_at }); }
                return [];
            }
            if (s.startsWith('UPDATE trainers SET defense_medals = defense_medals + 1')) {
                const t = trainers.get(String(args[0]));
                if (t) { t.defense_medals += 1; }
                return [];
            }
            if (s.startsWith('UPDATE trainers SET raid_stars = raid_stars + 1')) {
                const t = trainers.get(String(args[0]));
                if (t) { t.raid_stars += 1; }
                return [];
            }
            if (s.startsWith('UPDATE trainers SET cloud_save_json = ?')) {
                const [json, updated_at, id] = args as any[];
                const t = trainers.get(id);
                if (t) { t.cloud_save_json = json; t.updated_at = updated_at; }
                return [];
            }
            if (s.startsWith('SELECT cloud_save_json, updated_at FROM trainers')) {
                const t = trainers.get(String(args[0]));
                return t ? [t] : [];
            }
            if (s.startsWith('SELECT id, display_name, raid_stars, defense_medals, code_score FROM trainers')) {
                return [...trainers.values()].filter(t => t.team_code === args[0]);
            }
            if (s.startsWith('SELECT id, display_name, code_score, raid_stars FROM trainers')) {
                return [...trainers.values()].filter(t => t.team_code === args[0]).sort((a, b) => b.code_score - a.code_score);
            }
            if (s.startsWith('SELECT * FROM tournaments')) {
                const row = tournaments.get(`${args[0]}:${args[1]}`);
                return row ? [row] : [];
            }
            if (s.startsWith('INSERT OR IGNORE INTO tournaments')) {
                const [team_code, day_key, winner_id, winner_name, summary, created_at] = args as any[];
                tournaments.set(`${team_code}:${day_key}`, { team_code, day_key, winner_id, winner_name, summary, created_at });
                return [];
            }
            return [];
        };

        return {
            bind: (...values: unknown[]) => makeStmt(sql, values),
            first: async <T = Record<string, unknown>>() => ((await exec())[0] as T) ?? null,
            all: async <T = Record<string, unknown>>() => ({ results: (await exec()) as T[] }),
            run: async () => { await exec(); return { success: true }; },
        };
    }

    return { prepare: (sql: string) => makeStmt(sql) };
}

describe('Phase E: Cloudflare Worker + CloudSyncService', () => {
    it('registers trainers, enforces ETag 304 caching, dispatches Raiders with cooldown, and resolves raids', async () => {
        const db = createMockD1();
        const env: WorkerEnv = { DB: db, RAIDER_COOLDOWN_SECONDS: '900', MAX_EVENTS_PER_DAY: '5' };
        const t0 = 1_700_000_000_000;

        const req = (path: string, method: string, trainerId: string, token: string, body?: unknown, extra: Record<string, string> = {}) =>
            new Request(`https://worker.test${path}`, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    'X-Trainer-Id': trainerId,
                    'X-Team-Code': 'TEAM1',
                    'Authorization': `Bearer ${token}`,
                    ...extra,
                },
                body: body !== undefined ? JSON.stringify(body) : undefined,
            });

        // Register William & Raul
        const regW = await handleWorkerRequest(req('/api/auth/register', 'POST', 'william', 'secret_w_123', { displayName: 'William' }), env, t0);
        assert.strictEqual(regW.status, 200);
        const regR = await handleWorkerRequest(req('/api/auth/register', 'POST', 'raul', 'secret_r_123', { displayName: 'Raul' }), env, t0);
        assert.strictEqual(regR.status, 200);

        // Create group TEAM1 (duplicate creation returns 409)
        const grpCreate = await handleWorkerRequest(req('/api/teams/create', 'POST', 'william', 'secret_w_123', { code: 'TEAM1', name: 'eCapture Team' }), env, t0);
        assert.strictEqual(grpCreate.status, 200);
        const grpDup = await handleWorkerRequest(req('/api/teams/create', 'POST', 'raul', 'secret_r_123', { code: 'TEAM1', name: 'Dup' }), env, t0);
        assert.strictEqual(grpDup.status, 409);

        // Join nonexistent group returns 404; join TEAM1 succeeds and search lists it
        const joinBad = await handleWorkerRequest(req('/api/teams/join', 'POST', 'raul', 'secret_r_123', { code: 'NOPE' }), env, t0);
        assert.strictEqual(joinBad.status, 404);
        const joinOk = await handleWorkerRequest(req('/api/teams/join', 'POST', 'raul', 'secret_r_123', { code: 'TEAM1' }), env, t0);
        assert.strictEqual(joinOk.status, 200);
        const searchRes = await handleWorkerRequest(req('/api/teams/search?q=TEAM1', 'GET', 'raul', 'secret_r_123'), env, t0);
        const searchJson = await searchRes.json() as any;
        assert.strictEqual(searchJson.teams.length, 1);
        assert.strictEqual(searchJson.teams[0].members, 2);

        // Wrong token rejected with 403
        const badAuth = await handleWorkerRequest(req('/api/team/sync', 'GET', 'william', 'wrong_token_999'), env, t0);
        assert.strictEqual(badAuth.status, 403);

        // First sync returns 200 + ETag; second sync with If-None-Match returns 304
        const sync1 = await handleWorkerRequest(req('/api/team/sync', 'GET', 'raul', 'secret_r_123'), env, t0);
        assert.strictEqual(sync1.status, 200);
        const etag = sync1.headers.get('ETag')!;
        assert.ok(etag);
        const sync304 = await handleWorkerRequest(req('/api/team/sync', 'GET', 'raul', 'secret_r_123', undefined, { 'If-None-Match': etag }), env, t0);
        assert.strictEqual(sync304.status, 304);

        // William batches coding activity -> damages Boss & dispatches Raider to Raul
        const ev1 = await handleWorkerRequest(req('/api/events/batch', 'POST', 'william', 'secret_w_123', {
            commits: 2,
            testsPassed: 1,
            raider: { specie: 'charizard', name: 'Blaze', power: 85 },
        }), env, t0 + 1000);
        const ev1Json = await ev1.json() as any;
        assert.strictEqual(ev1Json.ok, true);
        assert.strictEqual(ev1Json.bossDamage, 50);
        assert.strictEqual(ev1Json.dispatchedRaid.targetId, 'raul');

        // Second batch 10s later respects 900s Raider cooldown (no second raid!)
        const ev2 = await handleWorkerRequest(req('/api/events/batch', 'POST', 'william', 'secret_w_123', {
            commits: 1,
            raider: { specie: 'charizard', name: 'Blaze', power: 85 },
        }), env, t0 + 10_000);
        const ev2Json = await ev2.json() as any;
        assert.strictEqual(ev2Json.dispatchedRaid, null);

        // Raul syncs and sees William's incoming Raider, then resolves it
        const raulSync = await handleWorkerRequest(req('/api/team/sync', 'GET', 'raul', 'secret_r_123'), env, t0 + 20_000);
        const raulJson = await raulSync.json() as any;
        assert.strictEqual(raulJson.incomingRaids.length, 1);
        assert.strictEqual(raulJson.incomingRaids[0].attacker_name, 'William');

        const resolveRes = await handleWorkerRequest(req('/api/raids/resolve', 'POST', 'raul', 'secret_r_123', {
            raidId: raulJson.incomingRaids[0].id,
            defenderWon: false,
            defenderPetName: 'Bulba',
        }), env, t0 + 21_000);
        assert.strictEqual(resolveRes.status, 200);

        // Cloud Save round-trip + Auto-Tournament
        const saveUp = await handleWorkerRequest(req('/api/save/sync', 'POST', 'william', 'secret_w_123', { money: 999 }), env, t0 + 22_000);
        assert.strictEqual(saveUp.status, 200);
        const saveDown = await handleWorkerRequest(req('/api/save/sync', 'GET', 'william', 'secret_w_123'), env, t0 + 23_000);
        const saveDownJson = await saveDown.json() as any;
        assert.ok(saveDownJson.saveJson.includes('999'));

        const tourney = await handleWorkerRequest(req('/api/tournament/auto', 'POST', 'william', 'secret_w_123'), env, t0 + 24_000);
        const tourneyJson = await tourney.json() as any;
        assert.strictEqual(tourneyJson.tournament.winner_id, 'william');

        // force: true dispatches a raid even inside cooldown
        const forced = await handleWorkerRequest(req('/api/events/batch', 'POST', 'william', 'secret_w_123', {
            commits: 0,
            testsPassed: 0,
            bugFixes: 0,
            force: true,
            raider: { specie: 'charizard', name: 'Blaze', power: 85 },
        }), env, t0 + 25_000);
        const forcedJson = await forced.json() as any;
        assert.strictEqual(forcedJson.dispatchedRaid.targetId, 'raul');
    });

    it('batches events and enforces window focus + cooldown in CloudSyncService', async () => {
        const db = createMockD1();
        const env: WorkerEnv = { DB: db, RAIDER_COOLDOWN_SECONDS: '900', MAX_EVENTS_PER_DAY: '50' };
        let now = 1_700_000_000_000;

        const mockFetch = (input: RequestInfo | URL, init?: RequestInit) => {
            return handleWorkerRequest(new Request(String(input), init), env, now);
        };

        const sync = new CloudSyncService(() => ({
            workerUrl: 'https://worker.test',
            teamCode: 'TEAM1',
            trainerId: 'william',
            trainerName: 'William',
            token: 'secret_token_1',
        }), mockFetch as typeof fetch);

        // Unfocused window skips polling
        assert.strictEqual(await sync.pollTeamSync(false, false, now), null);

        // Focused poll succeeds and caches ETag -> subsequent poll gets 304
        const p1 = await sync.pollTeamSync(true, false, now);
        assert.ok(p1 && !p1.notModified);
        now += 65_000;
        const p2 = await sync.pollTeamSync(true, false, now);
        assert.strictEqual(p2?.notModified, true);

        // Batching accumulates multiple events before single flush
        sync.queueActivity({ commits: 1 });
        sync.queueActivity({ testsPassed: 2 });
        assert.deepStrictEqual(sync.getPendingBatch(), { commits: 1, testsPassed: 2, bugFixes: 0 });
        const flushed = await sync.flushActivity({ specie: 'pikachu', name: 'Sparky', power: 60 }, now);
        assert.ok(flushed);
        assert.deepStrictEqual(sync.getPendingBatch(), { commits: 0, testsPassed: 0, bugFixes: 0 });
        assert.ok(RAIDER_COOLDOWN_MS === 900_000);

        // Delta Cloud Save skips unchanged saves and sends patch on partial change
        const up1 = await sync.uploadCloudSave(JSON.stringify({ money: 100, pets: ['Pika'] }));
        assert.strictEqual(up1.ok, true);
        assert.strictEqual(up1.delta, false);
        const upSame = await sync.uploadCloudSave(JSON.stringify({ money: 100, pets: ['Pika'] }));
        assert.strictEqual(upSame.skipped, true);
        const upDelta = await sync.uploadCloudSave(JSON.stringify({ money: 250, pets: ['Pika'] }));
        assert.strictEqual(upDelta.ok, true);
        assert.strictEqual(upDelta.delta, true);
        const down = await sync.downloadCloudSave();
        assert.ok(down?.saveJson?.includes('250') && down?.saveJson?.includes('Pika'));
    });

    /**
     * Validates that getDefaultCloudIdentity builds the automatic zero-config identity:
     * - workerUrl defaults to the deployed Cloudflare Worker URL
     * - trainerId uses `<whoami>@<hostname_first_6_chars>`
     * - trainerName uses `<whoami>`
     * - token uses `<hostname>` (padded to 6 chars only if shorter than 6 chars)
     */
    it('builds automatic cloud identity from username and hostname', () => {
        const identity = getDefaultCloudIdentity('william.rodriguez', 'workstation01');
        assert.strictEqual(identity.workerUrl, DEFAULT_CLOUD_WORKER_URL);
        assert.strictEqual(identity.trainerId, 'william.rodriguez@workst');
        assert.strictEqual(identity.trainerName, 'william.rodriguez');
        assert.strictEqual(identity.token, 'workstation01');

        const shortHost = getDefaultCloudIdentity('ana', 'pc1');
        assert.strictEqual(shortHost.trainerId, 'ana@pc1');
        assert.strictEqual(shortHost.trainerName, 'ana');
        assert.strictEqual(shortHost.token, 'pc1___');
    });
});
