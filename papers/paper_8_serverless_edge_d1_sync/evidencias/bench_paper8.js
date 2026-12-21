const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const esbuild = require(path.resolve(__dirname, '../../../extension/node_modules/esbuild'));

// Compile worker/src/index.ts to a temporary CommonJS module so we benchmark the exact worker logic
const tmpWorkerJs = path.join(__dirname, '.tmp_worker.cjs');
esbuild.buildSync({
    entryPoints: [path.resolve(__dirname, '../../../worker/src/index.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: tmpWorkerJs,
    target: 'node22',
});

const { handleWorkerRequest } = require(tmpWorkerJs);
const { CloudSyncService } = require(path.resolve(__dirname, '../../../extension/out/cloud-sync.js'));

function createInstrumentedD1() {
    const tables = {
        teams: new Map(),
        trainers: new Map(),
        raids: new Map(),
        team_bosses: new Map(),
        team_missions: new Map(),
        tournaments: new Map(),
        rate_limits: new Map(),
    };
    const stats = { reads: 0, writes: 0 };

    function makeStmt(sql) {
        let params = [];
        return {
            bind(...args) { params = args; return this; },
            async first() {
                stats.reads++;
                const q = sql.trim();
                if (q.startsWith('SELECT id, team_code, display_name, token_hash FROM trainers WHERE id = ?')) {
                    return tables.trainers.get(params[0]) || null;
                }
                if (q.startsWith('SELECT code FROM teams WHERE code = ?')) {
                    return tables.teams.get(params[0]) || null;
                }
                if (q.startsWith('SELECT * FROM team_bosses WHERE team_code = ? AND week_key = ?')) {
                    return tables.team_bosses.get(`${params[0]}:${params[1]}`) || null;
                }
                if (q.startsWith('SELECT * FROM team_missions WHERE team_code = ? AND week_key = ?')) {
                    return tables.team_missions.get(`${params[0]}:${params[1]}`) || null;
                }
                if (q.startsWith('SELECT * FROM tournaments WHERE team_code = ? AND day_key = ?')) {
                    return tables.tournaments.get(`${params[0]}:${params[1]}`) || null;
                }
                if (q.startsWith('SELECT cloud_save_json FROM trainers WHERE id = ?')) {
                    const t = tables.trainers.get(params[0]);
                    return t ? { cloud_save_json: t.cloud_save_json ?? null } : null;
                }
                if (q.startsWith('SELECT cloud_save_json, updated_at FROM trainers WHERE id = ?')) {
                    const t = tables.trainers.get(params[0]);
                    return t ? { cloud_save_json: t.cloud_save_json ?? null, updated_at: t.updated_at } : null;
                }
                if (q.startsWith('SELECT event_count, last_raid_at FROM rate_limits WHERE trainer_id = ? AND day_key = ?')) {
                    return tables.rate_limits.get(`${params[0]}:${params[1]}`) || null;
                }
                return null;
            },
            async all() {
                stats.reads++;
                const q = sql.trim();
                if (q.includes('FROM raids') && q.includes("status = 'pending'")) {
                    const res = [...tables.raids.values()].filter(r => r.team_code === params[0] && r.defender_id === params[1] && r.status === 'pending').slice(0, 5);
                    return { results: res };
                }
                if (q.includes('FROM raids') && q.includes("status = 'resolved'")) {
                    const res = [...tables.raids.values()].filter(r => r.team_code === params[0] && r.status === 'resolved').slice(0, 5);
                    return { results: res };
                }
                if (q.includes('FROM trainers WHERE team_code = ? ORDER BY')) {
                    const res = [...tables.trainers.values()].filter(t => t.team_code === params[0]).slice(0, 10);
                    return { results: res };
                }
                return { results: [] };
            },
            async run() {
                stats.writes++;
                const q = sql.trim();
                if (q.startsWith('INSERT INTO trainers')) {
                    tables.trainers.set(params[0], {
                        id: params[0], team_code: params[1], display_name: params[2],
                        token_hash: params[3], raid_stars: 0, defense_medals: 0, code_score: 0,
                        cloud_save_json: null, updated_at: params[4],
                    });
                } else if (q.startsWith('INSERT INTO teams')) {
                    tables.teams.set(params[0], { code: params[0], name: params[1], owner_id: params[2], is_public: params[3], created_at: params[4] });
                } else if (q.startsWith('INSERT OR IGNORE INTO team_bosses')) {
                    const k = `${params[0]}:${params[1]}`;
                    if (!tables.team_bosses.has(k)) {
                        tables.team_bosses.set(k, { team_code: params[0], week_key: params[1], boss_specie: params[2], boss_name: params[3], hp: params[4], max_hp: params[5], defeated_count: 0, updated_at: params[6] });
                    }
                } else if (q.startsWith('INSERT OR IGNORE INTO team_missions')) {
                    const k = `${params[0]}:${params[1]}`;
                    if (!tables.team_missions.has(k)) {
                        tables.team_missions.set(k, { team_code: params[0], week_key: params[1], goal_commits: 25, progress_commits: 0, updated_at: params[2] });
                    }
                } else if (q.startsWith('UPDATE trainers SET cloud_save_json')) {
                    const t = tables.trainers.get(params[2]);
                    if (t) { t.cloud_save_json = params[0]; t.updated_at = params[1]; }
                } else if (q.startsWith('INSERT INTO rate_limits')) {
                    tables.rate_limits.set(`${params[0]}:${params[1]}`, { trainer_id: params[0], day_key: params[1], event_count: 0, last_raid_at: 0 });
                } else if (q.startsWith('UPDATE rate_limits SET event_count = event_count + 1')) {
                    const rl = tables.rate_limits.get(`${params[0]}:${params[1]}`);
                    if (rl) { rl.event_count += 1; }
                } else if (q.startsWith('UPDATE trainers SET code_score')) {
                    const t = tables.trainers.get(params[2]);
                    if (t) { t.code_score += params[0]; t.updated_at = params[1]; }
                } else if (q.startsWith('UPDATE team_bosses SET hp')) {
                    const b = tables.team_bosses.get(`${params[3]}:${params[4]}`);
                    if (b) { b.hp = params[0]; b.defeated_count += params[1]; b.updated_at = params[2]; }
                } else if (q.startsWith('UPDATE team_missions SET progress_commits')) {
                    const m = tables.team_missions.get(`${params[2]}:${params[3]}`);
                    if (m) { m.progress_commits += params[0]; m.updated_at = params[1]; }
                }
                return { success: true };
            },
        };
    }

    return {
        db: { prepare: (sql) => makeStmt(sql) },
        stats,
        resetStats() { stats.reads = 0; stats.writes = 0; },
    };
}

function percentiles(arr) {
    const s = [...arr].sort((a, b) => a - b);
    const mean = s.reduce((a, b) => a + b, 0) / s.length;
    const p50 = s[Math.floor(s.length * 0.5)];
    const p95 = s[Math.floor(s.length * 0.95)];
    const p99 = s[Math.floor(s.length * 0.99)];
    return {
        mean_us: Number((mean * 1000).toFixed(2)),
        p50_us: Number((p50 * 1000).toFixed(2)),
        p95_us: Number((p95 * 1000).toFixed(2)),
        p99_us: Number((p99 * 1000).toFixed(2)),
    };
}

async function run() {
    const d1 = createInstrumentedD1();
    const env = { DB: d1.db, MAX_EVENTS_PER_DAY: '120', RAIDER_COOLDOWN_SECONDS: '900' };
    const cfg = { workerUrl: 'https://worker.local', teamCode: 'WPIPE', trainerId: 'dev1@host', trainerName: 'dev1', token: 'secret123' };

    const workerFetch = async (url, init = {}) => {
        const req = new Request(url, { method: init.method || 'GET', headers: init.headers, body: init.body });
        const res = await handleWorkerRequest(req, env, Date.now());
        const text = await res.text();
        return {
            ok: res.ok,
            status: res.status,
            byteLength: Buffer.byteLength(text, 'utf8'),
            json: async () => (text ? JSON.parse(text) : {}),
        };
    };

    // Register trainer and create team
    const syncWithEtag = new CloudSyncService(() => cfg, workerFetch);
    await syncWithEtag.ensureRegistered();
    await workerFetch('https://worker.local/api/teams/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Trainer-Id': cfg.trainerId, 'X-Team-Code': cfg.teamCode, Authorization: `Bearer ${cfg.token}` },
        body: JSON.stringify({ code: 'WPIPE', name: 'WPipe Team' }),
    });

    // 1. Poll Sync Ablation: 100 polls with 4 mutations (at polls 20, 40, 60, 80)
    d1.resetStats();
    const etagLat = [];
    let etag304Count = 0;
    let etag200Count = 0;
    let etagBytes = 0;
    let now = 1_700_000_000_000;

    for (let i = 0; i < 100; i++) {
        if (i > 0 && i % 20 === 0) {
            syncWithEtag.queueActivity({ commits: 1 });
            await syncWithEtag.flushActivity(null, now);
        }
        now += 20_000;
        const headers = { 'X-Trainer-Id': cfg.trainerId, 'X-Team-Code': cfg.teamCode, Authorization: `Bearer ${cfg.token}` };
        const t0 = performance.now();
        const res = await syncWithEtag.pollTeamSync(true, false, now, true);
        etagLat.push(performance.now() - t0);
        if (res && res.notModified) {
            etag304Count++;
        } else {
            etag200Count++;
            etagBytes += Buffer.byteLength(JSON.stringify(res || {}), 'utf8');
        }
    }
    const etagReads = d1.stats.reads;
    const etagWrites = d1.stats.writes;

    // Baseline: 100 polls WITHOUT If-None-Match
    d1.resetStats();
    const noEtagLat = [];
    let noEtagBytes = 0;
    for (let i = 0; i < 100; i++) {
        if (i > 0 && i % 20 === 0) {
            await workerFetch('https://worker.local/api/events/batch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Trainer-Id': cfg.trainerId, 'X-Team-Code': cfg.teamCode, Authorization: `Bearer ${cfg.token}` },
                body: JSON.stringify({ commits: 1 }),
            });
        }
        const t0 = performance.now();
        const r = await workerFetch('https://worker.local/api/team/sync', {
            method: 'GET',
            headers: { 'X-Trainer-Id': cfg.trainerId, 'X-Team-Code': cfg.teamCode, Authorization: `Bearer ${cfg.token}` },
        });
        noEtagLat.push(performance.now() - t0);
        noEtagBytes += r.byteLength;
    }
    const noEtagReads = d1.stats.reads;

    // 2. Delta Cloud Save vs Full Snapshot
    const fullSave = {
        version: 2,
        money: 12500,
        pets: Array.from({ length: 6 }, (_, i) => ({ name: `Pet${i}`, specie: 'pikachu', level: 15, hp: 120, maxHp: 120, xp: 340, stamina: 100 })),
        decoration: Array.from({ length: 24 }, (_, i) => ({ id: `dec_${i}`, type: 'tree', x: i * 16, y: 120 })),
        plants: Array.from({ length: 12 }, (_, i) => ({ id: `berry_${i}`, phase: 2, x: i * 20, y: 200 })),
        inventory: { poke_ball: 15, rare_candy: 4, berry: 12 },
    };
    const fullJson = JSON.stringify(fullSave);
    const fullBytes = Buffer.byteLength(fullJson, 'utf8');
    await workerFetch('https://worker.local/api/save/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Trainer-Id': cfg.trainerId, 'X-Team-Code': cfg.teamCode, Authorization: `Bearer ${cfg.token}` },
        body: fullJson,
    });

    const deltaPatch = JSON.stringify({ patch: { money: 12750, inventory: { poke_ball: 14, rare_candy: 4, berry: 12 } } });
    const deltaBytes = Buffer.byteLength(deltaPatch, 'utf8');
    const deltaRes = await workerFetch('https://worker.local/api/save/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Trainer-Id': cfg.trainerId, 'X-Team-Code': cfg.teamCode, Authorization: `Bearer ${cfg.token}` },
        body: deltaPatch,
    });

    // Oversized 413 test (>262,144 bytes)
    const oversized = JSON.stringify({ blob: 'x'.repeat(270_000) });
    const oversizedRes = await workerFetch('https://worker.local/api/save/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Trainer-Id': cfg.trainerId, 'X-Team-Code': cfg.teamCode, Authorization: `Bearer ${cfg.token}` },
        body: oversized,
    });

    // 3. Daily Rate Limit Protection (MAX_EVENTS_PER_DAY = 120)
    const rlCfg = { ...cfg, trainerId: 'rl_tester@host' };
    await workerFetch('https://worker.local/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Trainer-Id': rlCfg.trainerId, 'X-Team-Code': rlCfg.teamCode, Authorization: `Bearer ${rlCfg.token}` },
        body: JSON.stringify({ displayName: 'rl_tester' }),
    });
    let rl200 = 0;
    let rl429 = 0;
    for (let i = 0; i < 125; i++) {
        const r = await workerFetch('https://worker.local/api/events/batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Trainer-Id': rlCfg.trainerId, 'X-Team-Code': rlCfg.teamCode, Authorization: `Bearer ${rlCfg.token}` },
            body: JSON.stringify({ commits: 1 }),
        });
        if (r.status === 200) rl200++;
        else if (r.status === 429) rl429++;
    }

    const report = {
        runtime: process.version,
        ablation_etag_polling_100: {
            with_etag: {
                polls_304: etag304Count,
                polls_200: etag200Count,
                d1_reads: etagReads,
                d1_writes: etagWrites,
                payload_bytes: etagBytes,
                ...percentiles(etagLat),
            },
            without_etag: {
                polls_200: 100,
                d1_reads: noEtagReads,
                payload_bytes: noEtagBytes,
                ...percentiles(noEtagLat),
            },
            d1_read_reduction_pct: Number((((noEtagReads - etagReads) / noEtagReads) * 100).toFixed(2)),
            bandwidth_reduction_pct: Number((((noEtagBytes - etagBytes) / noEtagBytes) * 100).toFixed(2)),
        },
        delta_cloud_save: {
            full_snapshot_bytes: fullBytes,
            delta_patch_bytes: deltaBytes,
            payload_reduction_pct: Number((((fullBytes - deltaBytes) / fullBytes) * 100).toFixed(2)),
            delta_status: deltaRes.status,
            oversized_status: oversizedRes.status,
        },
        quota_protection: {
            max_events_per_day: 120,
            total_requests: 125,
            accepted_200: rl200,
            rejected_429: rl429,
        },
    };

    fs.writeFileSync(path.join(__dirname, 'bench_paper8.json'), JSON.stringify(report, null, 2));
    try { fs.unlinkSync(tmpWorkerJs); } catch {}
    console.log(JSON.stringify(report, null, 2));
}

run().catch(err => { console.error(err); process.exit(1); });
