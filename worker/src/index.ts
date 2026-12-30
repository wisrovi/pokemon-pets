export interface D1PreparedStatementLike {
    bind(...values: unknown[]): D1PreparedStatementLike;
    first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
    all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
    run(): Promise<{ success: boolean }>;
}

export interface D1DatabaseLike {
    prepare(query: string): D1PreparedStatementLike;
}

export interface WorkerEnv {
    DB: D1DatabaseLike;
    RAIDER_COOLDOWN_SECONDS?: string;
    MAX_EVENTS_PER_DAY?: string;
    STUDY_ADMIN_KEY?: string;
}

export const LATEST_ARENA_VERSION = '2.2.0';

const BOSS_ROSTER = [
    { specie: 'mewtwo', name: 'Mewtwo Shadow', maxHp: 500 },
    { specie: 'rayquaza', name: 'Sky Rayquaza', maxHp: 600 },
    { specie: 'tyranitar', name: 'Apex Tyranitar', maxHp: 450 },
    { specie: 'garchomp', name: 'Storm Garchomp', maxHp: 480 },
];

/** In-isolate ETag version cache to serve 304 without D1 reads on unchanged teams. */
const teamVersions = new Map<string, string>();

function bumpTeamVersion(teamCode: string, now: number): string {
    const tag = `"t-${teamCode}-${now}-${Math.random().toString(36).slice(2, 6)}"`;
    teamVersions.set(teamCode, tag);
    return tag;
}

function getTeamVersion(teamCode: string): string {
    let tag = teamVersions.get(teamCode);
    if (!tag) {
        tag = `"t-${teamCode}-init"`;
        teamVersions.set(teamCode, tag);
    }
    return tag;
}

function jsonResponse(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Trainer-Id, X-Team-Code, If-None-Match',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            ...extraHeaders,
        },
    });
}

async function sha256Hex(input: string): Promise<string> {
    const data = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
}

export function getWeekKey(nowMs: number): string {
    const d = new Date(nowMs);
    const jan1 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const days = Math.floor((d.getTime() - jan1.getTime()) / 86_400_000);
    const week = Math.ceil((days + jan1.getUTCDay() + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function getDayKey(nowMs: number): string {
    return new Date(nowMs).toISOString().slice(0, 10);
}

async function ensureWeeklyBossAndMission(db: D1DatabaseLike, teamCode: string, nowMs: number) {
    const weekKey = getWeekKey(nowMs);
    let boss = await db.prepare('SELECT * FROM team_bosses WHERE team_code = ? AND week_key = ?')
        .bind(teamCode, weekKey).first<Record<string, unknown>>();
    if (!boss) {
        const template = BOSS_ROSTER[Math.abs(weekKey.charCodeAt(weekKey.length - 1)) % BOSS_ROSTER.length];
        await db.prepare(
            'INSERT OR IGNORE INTO team_bosses (team_code, week_key, boss_specie, boss_name, hp, max_hp, defeated_count, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)'
        ).bind(teamCode, weekKey, template.specie, template.name, template.maxHp, template.maxHp, nowMs).run();
        boss = await db.prepare('SELECT * FROM team_bosses WHERE team_code = ? AND week_key = ?')
            .bind(teamCode, weekKey).first<Record<string, unknown>>();
    }

    let mission = await db.prepare('SELECT * FROM team_missions WHERE team_code = ? AND week_key = ?')
        .bind(teamCode, weekKey).first<Record<string, unknown>>();
    if (!mission) {
        await db.prepare(
            'INSERT OR IGNORE INTO team_missions (team_code, week_key, goal_commits, progress_commits, updated_at) VALUES (?, ?, 25, 0, ?)'
        ).bind(teamCode, weekKey, nowMs).run();
        mission = await db.prepare('SELECT * FROM team_missions WHERE team_code = ? AND week_key = ?')
            .bind(teamCode, weekKey).first<Record<string, unknown>>();
    }
    return { weekKey, boss, mission };
}

function sanitizeId(raw: string | null, maxLen = 40): string {
    return (raw ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, maxLen);
}

async function authenticate(request: Request, env: WorkerEnv) {
    const trainerId = sanitizeId(request.headers.get('X-Trainer-Id'));
    const teamCode = sanitizeId(request.headers.get('X-Team-Code'), 24);
    const authHeader = request.headers.get('Authorization') ?? '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!trainerId || !teamCode || token.length < 6) {
        return { ok: false as const, response: jsonResponse({ error: 'Missing trainer credentials' }, 401) };
    }
    const tokenHash = await sha256Hex(`${trainerId}:${token}`);
    const existing = await env.DB.prepare('SELECT id, team_code, display_name, token_hash FROM trainers WHERE id = ?')
        .bind(trainerId).first<{ id: string; team_code: string; display_name: string; token_hash: string }>();

    if (existing && existing.token_hash !== tokenHash) {
        return { ok: false as const, response: jsonResponse({ error: 'Invalid trainer token' }, 403) };
    }
    return { ok: true as const, trainerId, teamCode, tokenHash, existing };
}

export async function handleWorkerRequest(request: Request, env: WorkerEnv, nowMs = Date.now()): Promise<Response> {
    if (request.method === 'OPTIONS') {
        return jsonResponse({ ok: true }, 204);
    }

    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/health') {
        return jsonResponse({ ok: true, service: 'wpokemon-team-worker', arenaVersion: LATEST_ARENA_VERSION });
    }

    if (request.method === 'GET' && path.startsWith('/arena/download/')) {
        const binary = path.slice('/arena/download/'.length);
        const allowed = new Set(['wpokemon-arena-linux-x64', 'wpokemon-arena-win-x64.exe']);
        if (!allowed.has(binary)) {
            return jsonResponse({ error: 'Unknown arena binary' }, 404);
        }
        return Response.redirect(`https://github.com/wisrovi/pokemon-pets/raw/main/arena-native/${binary}`, 302);
    }

    if (path.startsWith('/api/study/')) {
        return handleStudyRequest(request, env, url, path, nowMs);
    }

    const auth = await authenticate(request, env);
    if (!auth.ok) { return auth.response; }
    const { trainerId, teamCode, tokenHash, existing } = auth;

    if (path === '/api/auth/register' && request.method === 'POST') {
        const body = await request.json().catch(() => ({})) as { displayName?: string };
        const displayName = (body.displayName ?? trainerId).trim().slice(0, 24) || trainerId;
        if (!existing) {
            await env.DB.prepare(
                'INSERT INTO trainers (id, team_code, display_name, token_hash, raid_stars, defense_medals, code_score, updated_at) VALUES (?, ?, ?, ?, 0, 0, 0, ?)'
            ).bind(trainerId, teamCode, displayName, tokenHash, nowMs).run();
        } else {
            await env.DB.prepare(
                'UPDATE trainers SET team_code = ?, display_name = ?, updated_at = ? WHERE id = ?'
            ).bind(teamCode, displayName, nowMs, trainerId).run();
        }
        const etag = bumpTeamVersion(teamCode, nowMs);
        return jsonResponse({ ok: true, trainerId, teamCode, displayName, etag });
    }

    if (!existing) {
        return jsonResponse({ error: 'Trainer not registered. Call /api/auth/register first.' }, 401);
    }

    if (path === '/api/teams/create' && request.method === 'POST') {
        const body = await request.json().catch(() => ({})) as { code?: string; name?: string; isPublic?: boolean };
        const code = sanitizeId((body.code ?? teamCode).toUpperCase(), 24);
        const name = (body.name ?? code).trim().slice(0, 32) || code;
        if (code.length < 3) {
            return jsonResponse({ error: 'Group code must be at least 3 characters' }, 400);
        }
        const dup = await env.DB.prepare('SELECT code FROM teams WHERE code = ?').bind(code).first();
        if (dup) {
            return jsonResponse({ error: `Group '${code}' already exists` }, 409);
        }
        const isPublic = body.isPublic === false ? 0 : 1;
        await env.DB.prepare(
            'INSERT INTO teams (code, name, owner_id, is_public, created_at) VALUES (?, ?, ?, ?, ?)'
        ).bind(code, name, trainerId, isPublic, nowMs).run();
        await env.DB.prepare('UPDATE trainers SET team_code = ?, updated_at = ? WHERE id = ?')
            .bind(code, nowMs, trainerId).run();
        const etag = bumpTeamVersion(code, nowMs);
        return jsonResponse({ ok: true, team: { code, name, owner_id: trainerId, is_public: isPublic }, etag });
    }

    if (path === '/api/teams/join' && request.method === 'POST') {
        const body = await request.json().catch(() => ({})) as { code?: string };
        const code = sanitizeId((body.code ?? '').toUpperCase(), 24);
        if (code.length < 3) {
            return jsonResponse({ error: 'Invalid group code' }, 400);
        }
        const team = await env.DB.prepare('SELECT code, name, owner_id FROM teams WHERE code = ?')
            .bind(code).first<{ code: string; name: string; owner_id: string }>();
        if (!team) {
            return jsonResponse({ error: `Group '${code}' not found` }, 404);
        }
        await env.DB.prepare('UPDATE trainers SET team_code = ?, updated_at = ? WHERE id = ?')
            .bind(code, nowMs, trainerId).run();
        const etag = bumpTeamVersion(code, nowMs);
        return jsonResponse({ ok: true, team, etag });
    }

    if (path === '/api/teams/search' && request.method === 'GET') {
        const q = (url.searchParams.get('q') ?? '').trim().slice(0, 24);
        const like = `%${q}%`;
        const rows = await env.DB.prepare(
            'SELECT t.code, t.name, t.owner_id, COUNT(tr.id) AS members FROM teams t LEFT JOIN trainers tr ON tr.team_code = t.code WHERE (t.is_public = 1 OR t.code = ?) AND (t.code LIKE ? OR t.name LIKE ?) GROUP BY t.code ORDER BY members DESC LIMIT 10'
        ).bind(q.toUpperCase(), like, like).all();
        return jsonResponse({ ok: true, teams: rows.results });
    }

    if (path === '/api/team/sync' && request.method === 'GET') {
        const currentTag = getTeamVersion(teamCode);
        const ifNoneMatch = request.headers.get('If-None-Match');
        if (ifNoneMatch && ifNoneMatch === currentTag) {
            return new Response(null, {
                status: 304,
                headers: {
                    'ETag': currentTag,
                    'Access-Control-Allow-Origin': '*',
                },
            });
        }

        const { boss, mission } = await ensureWeeklyBossAndMission(env.DB, teamCode, nowMs);
        const incomingRaids = await env.DB.prepare(
            "SELECT * FROM raids WHERE team_code = ? AND defender_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 5"
        ).bind(teamCode, trainerId).all();
        const recentResolved = await env.DB.prepare(
            "SELECT * FROM raids WHERE team_code = ? AND (attacker_id = ? OR defender_id = ?) AND status = 'resolved' ORDER BY resolved_at DESC LIMIT 5"
        ).bind(teamCode, trainerId, trainerId).all();
        const leaderboard = await env.DB.prepare(
            'SELECT id, display_name, raid_stars, defense_medals, code_score FROM trainers WHERE team_code = ? ORDER BY (code_score + raid_stars * 10 + defense_medals * 10) DESC LIMIT 10'
        ).bind(teamCode).all();
        const dayKey = getDayKey(nowMs);
        const latestTournament = await env.DB.prepare(
            'SELECT * FROM tournaments WHERE team_code = ? AND day_key = ?'
        ).bind(teamCode, dayKey).first();
        const activeBoost = await env.DB.prepare(
            'SELECT team_code, kind, patron_id, patron_name, expires_at FROM team_boosts WHERE team_code = ? AND expires_at > ?'
        ).bind(teamCode, nowMs).first();

        return jsonResponse({
            etag: currentTag,
            incomingRaids: incomingRaids.results,
            recentResolved: recentResolved.results,
            boss,
            mission,
            leaderboard: leaderboard.results,
            latestTournament,
            teamBoost: activeBoost ?? null,
        }, 200, { ETag: currentTag });
    }

    if (path === '/api/team/boost' && request.method === 'POST') {
        const body = await request.json() as { kind?: string; patronName?: string };
        const kind = body.kind === 'boss_damage' ? 'boss_damage' : 'xp';
        const patronName = (body.patronName ?? existing.display_name ?? trainerId).trim().slice(0, 40) || trainerId;
        const expiresAt = nowMs + 24 * 60 * 60 * 1000;
        await env.DB.prepare(
            'INSERT INTO team_boosts (team_code, kind, patron_id, patron_name, expires_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(team_code) DO UPDATE SET kind = excluded.kind, patron_id = excluded.patron_id, patron_name = excluded.patron_name, expires_at = excluded.expires_at, updated_at = excluded.updated_at'
        ).bind(teamCode, kind, trainerId, patronName, expiresAt, nowMs).run();
        bumpTeamVersion(teamCode);
        return jsonResponse({ ok: true, teamBoost: { team_code: teamCode, kind, patron_id: trainerId, patron_name: patronName, expires_at: expiresAt } });
    }

    if (path === '/api/save/sync' && request.method === 'POST') {
        const raw = await request.text();
        if (raw.length > 262_144) {
            return jsonResponse({ error: 'Cloud save exceeds 256KB limit' }, 413);
        }
        let nextJson = raw;
        let parsed: { patch?: Record<string, unknown> };
        try {
            parsed = JSON.parse(raw) as { patch?: Record<string, unknown> };
        } catch {
            return jsonResponse({ error: 'Invalid JSON' }, 400);
        }
        if (parsed && typeof parsed === 'object' && parsed.patch && typeof parsed.patch === 'object') {
            const cur = await env.DB.prepare('SELECT cloud_save_json FROM trainers WHERE id = ?')
                .bind(trainerId).first<{ cloud_save_json: string | null }>();
            let base: Record<string, unknown> = {};
            if (cur?.cloud_save_json) {
                try { base = JSON.parse(cur.cloud_save_json) as Record<string, unknown>; } catch { base = {}; }
            }
            nextJson = JSON.stringify({ ...base, ...parsed.patch });
        }
        await env.DB.prepare('UPDATE trainers SET cloud_save_json = ?, updated_at = ? WHERE id = ?')
            .bind(nextJson, nowMs, trainerId).run();
        return jsonResponse({ ok: true, updatedAt: nowMs, delta: Boolean(parsed?.patch) });
    }

    if (path === '/api/save/sync' && request.method === 'GET') {
        const row = await env.DB.prepare('SELECT cloud_save_json, updated_at FROM trainers WHERE id = ?')
            .bind(trainerId).first<{ cloud_save_json: string | null; updated_at: number }>();
        return jsonResponse({ ok: true, saveJson: row?.cloud_save_json ?? null, updatedAt: row?.updated_at ?? 0 });
    }

    if (path === '/api/events/batch' && request.method === 'POST') {
        const dayKey = getDayKey(nowMs);
        const maxEvents = Math.max(10, Number(env.MAX_EVENTS_PER_DAY ?? '120'));
        const cooldownMs = Math.max(60, Number(env.RAIDER_COOLDOWN_SECONDS ?? '900')) * 1000;

        let rl = await env.DB.prepare('SELECT event_count, last_raid_at FROM rate_limits WHERE trainer_id = ? AND day_key = ?')
            .bind(trainerId, dayKey).first<{ event_count: number; last_raid_at: number }>();
        if (!rl) {
            await env.DB.prepare('INSERT INTO rate_limits (trainer_id, day_key, event_count, last_raid_at) VALUES (?, ?, 0, 0)')
                .bind(trainerId, dayKey).run();
            rl = { event_count: 0, last_raid_at: 0 };
        }
        if (rl.event_count >= maxEvents) {
            return jsonResponse({ error: 'Daily quota protection limit reached' }, 429);
        }

        const body = await request.json().catch(() => ({})) as {
            commits?: number;
            testsPassed?: number;
            bugFixes?: number;
            qaPasses?: number;
            wpipeCompliant?: boolean;
            force?: boolean;
            targetId?: string;
            raider?: { specie: string; name: string; power: number };
        };
        const commits = Math.max(0, Math.min(20, Math.floor(body.commits ?? 0)));
        const testsPassed = Math.max(0, Math.min(20, Math.floor(body.testsPassed ?? 0)));
        const bugFixes = Math.max(0, Math.min(20, Math.floor(body.bugFixes ?? 0)));
        const qaPasses = Math.max(0, Math.min(20, Math.floor(body.qaPasses ?? 0)));
        const scoreGain = commits * 15 + testsPassed * 8 + bugFixes * 10 + qaPasses * 12;

        await env.DB.prepare('UPDATE rate_limits SET event_count = event_count + 1 WHERE trainer_id = ? AND day_key = ?')
            .bind(trainerId, dayKey).run();

        if (scoreGain > 0) {
            await env.DB.prepare('UPDATE trainers SET code_score = code_score + ?, updated_at = ? WHERE id = ?')
                .bind(scoreGain, nowMs, trainerId).run();
        }

        const { weekKey, boss } = await ensureWeeklyBossAndMission(env.DB, teamCode, nowMs);
        let bossDamage = commits * 20 + testsPassed * 10 + bugFixes * 12 + qaPasses * 15;
        if (body.wpipeCompliant && bossDamage > 0) {
            bossDamage = Math.round(bossDamage * 1.25);
        }
        if (boss && bossDamage > 0) {
            const currentHp = Number(boss.hp ?? 0);
            const maxHp = Number(boss.max_hp ?? 500);
            let nextHp = currentHp - bossDamage;
            let defeatedInc = 0;
            if (nextHp <= 0) {
                defeatedInc = 1;
                nextHp = maxHp;
            }
            await env.DB.prepare(
                'UPDATE team_bosses SET hp = ?, defeated_count = defeated_count + ?, updated_at = ? WHERE team_code = ? AND week_key = ?'
            ).bind(nextHp, defeatedInc, nowMs, teamCode, weekKey).run();
        }

        const missionInc = commits + qaPasses;
        if (missionInc > 0) {
            await env.DB.prepare(
                'UPDATE team_missions SET progress_commits = progress_commits + ?, updated_at = ? WHERE team_code = ? AND week_key = ?'
            ).bind(missionInc, nowMs, teamCode, weekKey).run();
        }

        let dispatchedRaid: Record<string, unknown> | null = null;
        const canRaid = body.raider && (Boolean(body.force) || (scoreGain > 0 && (nowMs - rl.last_raid_at >= cooldownMs)));
        if (canRaid && body.raider) {
            const activeTeam = await env.DB.prepare('SELECT code FROM teams WHERE code = ?').bind(teamCode).first();
            const teammates = activeTeam
                ? await env.DB.prepare('SELECT id, display_name FROM trainers WHERE team_code = ? AND id != ?')
                    .bind(teamCode, trainerId).all<{ id: string; display_name: string }>()
                : { results: [] as Array<{ id: string; display_name: string }> };
            if (teammates.results.length > 0) {
                const requestedTarget = body.targetId ? teammates.results.find(t => t.id === body.targetId) : undefined;
                const target = requestedTarget ?? teammates.results[Math.floor(Math.random() * teammates.results.length)];
                const raidId = `raid_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
                const specie = String(body.raider.specie ?? 'pikachu').slice(0, 32);
                const raiderName = String(body.raider.name ?? specie).slice(0, 24);
                const power = Math.max(10, Math.min(999, Math.floor(body.raider.power ?? 50)));
                await env.DB.prepare(
                    "INSERT INTO raids (id, team_code, attacker_id, attacker_name, defender_id, defender_name, raider_specie, raider_name, raider_power, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)"
                ).bind(raidId, teamCode, trainerId, existing.display_name, target.id, target.display_name, specie, raiderName, power, nowMs).run();
                await env.DB.prepare('UPDATE rate_limits SET last_raid_at = ? WHERE trainer_id = ? AND day_key = ?')
                    .bind(nowMs, trainerId, dayKey).run();
                dispatchedRaid = { id: raidId, targetId: target.id, targetName: target.display_name, raiderName };
            }
        }

        const etag = bumpTeamVersion(teamCode, nowMs);
        return jsonResponse({ ok: true, scoreGain, bossDamage, dispatchedRaid, etag });
    }

    if (path === '/api/raids/resolve' && request.method === 'POST') {
        const body = await request.json().catch(() => ({})) as {
            raidId?: string;
            defenderWon?: boolean;
            defenderPetName?: string;
        };
        const raidId = sanitizeId(body.raidId ?? '', 64);
        const raid = await env.DB.prepare(
            "SELECT * FROM raids WHERE id = ? AND defender_id = ? AND status = 'pending'"
        ).bind(raidId, trainerId).first<Record<string, unknown>>();
        if (!raid) {
            return jsonResponse({ error: 'Pending raid not found' }, 404);
        }

        const defenderWon = Boolean(body.defenderWon);
        const winnerId = defenderWon ? String(raid.defender_id) : String(raid.attacker_id);
        const defName = String(body.defenderPetName ?? 'Defender').slice(0, 24);
        const summary = defenderWon
            ? `${existing.display_name}'s ${defName} defended against ${raid.attacker_name}'s ${raid.raider_name}!`
            : `${raid.attacker_name}'s ${raid.raider_name} defeated ${existing.display_name}'s ${defName}!`;

        await env.DB.prepare(
            "UPDATE raids SET status = 'resolved', winner_id = ?, summary = ?, resolved_at = ? WHERE id = ?"
        ).bind(winnerId, summary, nowMs, raidId).run();

        if (defenderWon) {
            await env.DB.prepare('UPDATE trainers SET defense_medals = defense_medals + 1 WHERE id = ?')
                .bind(raid.defender_id).run();
        } else {
            await env.DB.prepare('UPDATE trainers SET raid_stars = raid_stars + 1 WHERE id = ?')
                .bind(raid.attacker_id).run();
        }

        const etag = bumpTeamVersion(teamCode, nowMs);
        return jsonResponse({ ok: true, winnerId, summary, etag });
    }

    if (path === '/api/tournament/auto' && request.method === 'POST') {
        const dayKey = getDayKey(nowMs);
        const existingTourney = await env.DB.prepare('SELECT * FROM tournaments WHERE team_code = ? AND day_key = ?')
            .bind(teamCode, dayKey).first();
        if (existingTourney) {
            return jsonResponse({ ok: true, tournament: existingTourney });
        }

        const top = await env.DB.prepare(
            'SELECT id, display_name, code_score, raid_stars FROM trainers WHERE team_code = ? ORDER BY (code_score + raid_stars * 10) DESC LIMIT 1'
        ).bind(teamCode).first<{ id: string; display_name: string; code_score: number; raid_stars: number }>();

        if (!top) {
            return jsonResponse({ ok: false, error: 'No trainers in team' }, 404);
        }

        const summary = `Auto-Tournament (${dayKey}): ${top.display_name} won with ${top.code_score} pts & ${top.raid_stars} ★!`;
        await env.DB.prepare(
            'INSERT OR IGNORE INTO tournaments (team_code, day_key, winner_id, winner_name, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)'
        ).bind(teamCode, dayKey, top.id, top.display_name, summary, nowMs).run();

        const etag = bumpTeamVersion(teamCode, nowMs);
        return jsonResponse({ ok: true, tournament: { team_code: teamCode, day_key: dayKey, winner_id: top.id, winner_name: top.display_name, summary }, etag });
    }

    return jsonResponse({ error: 'Not found' }, 404);
}

// ── Controlled Productivity Study Endpoints ──────────────────────────
async function handleStudyRequest(
    request: Request,
    env: WorkerEnv,
    url: URL,
    path: string,
    nowMs: number,
): Promise<Response> {
    if (path === '/api/study/config' && request.method === 'GET') {
        const participantId = sanitizeId(url.searchParams.get('participantId'), 64);
        const defaultRow = await env.DB.prepare('SELECT default_config_json, study_mode FROM study_assignments WHERE participant_id = ?')
            .bind('DEFAULT').first<{ default_config_json: string; study_mode: string }>();
        let globalDefaultConfig: Record<string, unknown> = {};
        if (defaultRow?.default_config_json) {
            try { globalDefaultConfig = JSON.parse(defaultRow.default_config_json); } catch { globalDefaultConfig = {}; }
        }

        const defaultStudyMode = defaultRow?.study_mode === 'baseline' ? 'baseline' : 'normal';

        if (!participantId) {
            return jsonResponse({ enrolled: false, studyMode: defaultStudyMode, defaultConfig: globalDefaultConfig });
        }

        const row = await env.DB.prepare('SELECT * FROM study_assignments WHERE participant_id = ?')
            .bind(participantId).first<Record<string, unknown>>();
        if (!row) {
            const etag = `"study-unreg-${participantId}-${defaultStudyMode}"`;
            if (request.headers.get('If-None-Match') === etag) {
                return new Response(null, { status: 304, headers: { 'Access-Control-Allow-Origin': '*', ETag: etag } });
            }
            return jsonResponse({ enrolled: false, studyMode: defaultStudyMode, defaultConfig: globalDefaultConfig }, 200, { ETag: etag });
        }

        let userDefaultConfig = { ...globalDefaultConfig };
        if (typeof row.default_config_json === 'string' && row.default_config_json !== '{}') {
            try { userDefaultConfig = { ...userDefaultConfig, ...JSON.parse(row.default_config_json) }; } catch { /* ignore */ }
        }

        const optedOut = Number(row.opted_out ?? 0) === 1;
        const completed = row.completed_at !== null && row.completed_at !== undefined;
        const effectiveMode = (optedOut || completed) ? 'normal' : String(row.study_mode ?? 'normal');
        const etag = `"study-${participantId}-${row.updated_at ?? 0}-${effectiveMode}"`;
        if (request.headers.get('If-None-Match') === etag) {
            return new Response(null, { status: 304, headers: { 'Access-Control-Allow-Origin': '*', ETag: etag } });
        }

        return jsonResponse({
            enrolled: true,
            participantId,
            cohort: String(row.cohort ?? 'AB'),
            studyMode: effectiveMode,
            phase: Number(row.phase ?? 1),
            targetActiveDays: Number(row.target_active_days ?? 10),
            activeDaysPhase1: Number(row.active_days_phase1 ?? 0),
            activeDaysPhase2: Number(row.active_days_phase2 ?? 0),
            optedOut,
            completed,
            defaultConfig: userDefaultConfig,
        }, 200, { ETag: etag });
    }

    if (path === '/api/study/enroll' && request.method === 'POST') {
        let body: { participantId?: string; isExistingUser?: boolean; optOut?: boolean };
        try { body = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON' }, 400); }
        const participantId = sanitizeId(body.participantId ?? '', 64);
        if (!participantId || participantId === 'DEFAULT') {
            return jsonResponse({ error: 'Invalid participantId' }, 400);
        }

        const existing = await env.DB.prepare('SELECT * FROM study_assignments WHERE participant_id = ?')
            .bind(participantId).first<Record<string, unknown>>();

        if (body.optOut === true) {
            if (existing) {
                await env.DB.prepare('UPDATE study_assignments SET opted_out = 1, study_mode = ?, updated_at = ? WHERE participant_id = ?')
                    .bind('normal', nowMs, participantId).run();
            }
            return jsonResponse({ ok: true, enrolled: Boolean(existing), optedOut: true, studyMode: 'normal' });
        }

        if (existing) {
            const optedOut = Number(existing.opted_out ?? 0) === 1;
            const completed = existing.completed_at !== null && existing.completed_at !== undefined;
            if (optedOut) {
                // Allow re-enrolling if user opted back in via command palette
                await env.DB.prepare('UPDATE study_assignments SET opted_out = 0, updated_at = ? WHERE participant_id = ?')
                    .bind(nowMs, participantId).run();
            }
            const effectiveMode = completed ? 'normal' : String(existing.study_mode ?? 'normal');
            return jsonResponse({
                ok: true,
                enrolled: true,
                participantId,
                cohort: String(existing.cohort ?? 'AB'),
                studyMode: effectiveMode,
                phase: Number(existing.phase ?? 1),
                targetActiveDays: Number(existing.target_active_days ?? 10),
                activeDaysPhase1: Number(existing.active_days_phase1 ?? 0),
                activeDaysPhase2: Number(existing.active_days_phase2 ?? 0),
                optedOut: false,
                completed,
            });
        }

        // Balance AB vs BA 50/50 across active participants
        const counts = await env.DB.prepare(
            "SELECT cohort, COUNT(*) as cnt FROM study_assignments WHERE participant_id != 'DEFAULT' AND opted_out = 0 GROUP BY cohort"
        ).all<{ cohort: string; cnt: number }>();
        let abCount = 0;
        let baCount = 0;
        for (const r of counts.results ?? []) {
            if (r.cohort === 'AB') { abCount = Number(r.cnt ?? 0); }
            if (r.cohort === 'BA') { baCount = Number(r.cnt ?? 0); }
        }
        const cohort = abCount <= baCount ? 'AB' : 'BA';
        const initialMode = cohort === 'AB' ? 'normal' : 'baseline';
        const isExistingUser = body.isExistingUser ? 1 : 0;

        await env.DB.prepare(
            `INSERT INTO study_assignments (
                participant_id, cohort, study_mode, phase, target_active_days,
                active_days_phase1, active_days_phase2, is_existing_user, opted_out,
                default_config_json, enrolled_at, updated_at
            ) VALUES (?, ?, ?, 1, 10, 0, 0, ?, 0, '{}', ?, ?)`
        ).bind(participantId, cohort, initialMode, isExistingUser, nowMs, nowMs).run();

        return jsonResponse({
            ok: true,
            enrolled: true,
            participantId,
            cohort,
            studyMode: initialMode,
            phase: 1,
            targetActiveDays: 10,
            activeDaysPhase1: 0,
            activeDaysPhase2: 0,
            optedOut: false,
            completed: false,
        });
    }

    if (path === '/api/study/sync' && request.method === 'POST') {
        let body: {
            participantId?: string;
            deviceId?: string;
            dayKey?: string;
            studyMode?: string;
            delta?: Record<string, number>;
        };
        try { body = await request.json(); } catch { return jsonResponse({ error: 'Invalid JSON' }, 400); }

        const participantId = sanitizeId(body.participantId ?? '', 64);
        const deviceId = sanitizeId(body.deviceId ?? 'default', 40) || 'default';
        const dayKey = /^\d{4}-\d{2}-\d{2}$/.test(String(body.dayKey ?? '')) ? String(body.dayKey) : getDayKey(nowMs);
        if (!participantId || participantId === 'DEFAULT') {
            return jsonResponse({ error: 'Invalid participantId' }, 400);
        }

        const assignment = await env.DB.prepare('SELECT * FROM study_assignments WHERE participant_id = ?')
            .bind(participantId).first<Record<string, unknown>>();
        if (!assignment || Number(assignment.opted_out ?? 0) === 1) {
            return jsonResponse({ ok: false, error: 'Participant not enrolled or opted out' }, 403);
        }

        const cohort = String(assignment.cohort ?? 'AB');
        const currentPhase = Number(assignment.phase ?? 1);
        const targetActiveDays = Math.max(1, Number(assignment.target_active_days ?? 10));
        const completed = assignment.completed_at !== null && assignment.completed_at !== undefined;
        const authoritativeMode = completed ? 'normal' : String(assignment.study_mode ?? 'normal');
        const reportedMode = (body.studyMode === 'baseline' || body.studyMode === 'normal') ? body.studyMode : authoritativeMode;

        const d = body.delta ?? {};
        const clamp = (v: unknown, max = 100_000) => Math.max(0, Math.min(max, Math.floor(Number(v ?? 0) || 0)));

        const commitsTotal = clamp(d.commitsTotal, 500);
        const conventionalCommits = clamp(d.conventionalCommits, 500);
        const pushesTotal = clamp(d.pushesTotal, 500);
        const savesCount = clamp(d.savesCount, 5000);
        const filesChanged = clamp(d.filesChanged, 5000);
        const linesChanged = clamp(d.linesChanged, 200_000);
        const tasksPassed = clamp(d.tasksPassed, 500);
        const tasksFailed = clamp(d.tasksFailed, 500);
        const errorsCleared = clamp(d.errorsCleared, 500);
        const flowTicks = clamp(d.flowTicks, 1440);
        const activeTicks = clamp(d.activeTicks, 1440);
        const aiEstimatedTokens = clamp(d.aiEstimatedTokens, 5_000_000);
        const shadowDuels = clamp(d.shadowDuels, 500);
        const webviewOpenSeconds = clamp(d.webviewOpenSeconds, 86_400);
        const pylintPassCount = clamp(d.pylintPassCount, 500);
        const pylintFailCount = clamp(d.pylintFailCount, 500);
        const coveragePassCount = clamp(d.coveragePassCount, 500);
        const precommitPassCount = clamp(d.precommitPassCount, 500);
        const precommitFailCount = clamp(d.precommitFailCount, 500);
        const cleanRefactors = clamp(d.cleanRefactors, 500);
        const suppressionsRemoved = clamp(d.suppressionsRemoved, 500);

        await env.DB.prepare(
            `INSERT INTO study_daily_metrics (
                participant_id, device_id, day_key, study_mode, cohort,
                commits_total, conventional_commits, pushes_total, saves_count,
                files_changed, lines_changed, tasks_passed, tasks_failed, errors_cleared,
                flow_ticks, active_ticks, ai_estimated_tokens, shadow_duels, webview_open_seconds,
                pylint_pass_count, pylint_fail_count, coverage_pass_count,
                precommit_pass_count, precommit_fail_count, clean_refactors, suppressions_removed,
                is_active_day, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
            ON CONFLICT(participant_id, device_id, day_key, study_mode) DO UPDATE SET
                commits_total = commits_total + excluded.commits_total,
                conventional_commits = conventional_commits + excluded.conventional_commits,
                pushes_total = pushes_total + excluded.pushes_total,
                saves_count = saves_count + excluded.saves_count,
                files_changed = files_changed + excluded.files_changed,
                lines_changed = lines_changed + excluded.lines_changed,
                tasks_passed = tasks_passed + excluded.tasks_passed,
                tasks_failed = tasks_failed + excluded.tasks_failed,
                errors_cleared = errors_cleared + excluded.errors_cleared,
                flow_ticks = flow_ticks + excluded.flow_ticks,
                active_ticks = active_ticks + excluded.active_ticks,
                ai_estimated_tokens = MAX(ai_estimated_tokens, excluded.ai_estimated_tokens),
                shadow_duels = shadow_duels + excluded.shadow_duels,
                webview_open_seconds = webview_open_seconds + excluded.webview_open_seconds,
                pylint_pass_count = pylint_pass_count + excluded.pylint_pass_count,
                pylint_fail_count = pylint_fail_count + excluded.pylint_fail_count,
                coverage_pass_count = coverage_pass_count + excluded.coverage_pass_count,
                precommit_pass_count = precommit_pass_count + excluded.precommit_pass_count,
                precommit_fail_count = precommit_fail_count + excluded.precommit_fail_count,
                clean_refactors = clean_refactors + excluded.clean_refactors,
                suppressions_removed = suppressions_removed + excluded.suppressions_removed,
                updated_at = excluded.updated_at`
        ).bind(
            participantId, deviceId, dayKey, reportedMode, cohort,
            commitsTotal, conventionalCommits, pushesTotal, savesCount,
            filesChanged, linesChanged, tasksPassed, tasksFailed, errorsCleared,
            flowTicks, activeTicks, aiEstimatedTokens, shadowDuels, webviewOpenSeconds,
            pylintPassCount, pylintFailCount, coveragePassCount,
            precommitPassCount, precommitFailCount, cleanRefactors, suppressionsRemoved,
            nowMs
        ).run();

        // Recompute is_active_day across all devices for this participant/day/mode
        const daySum = await env.DB.prepare(
            'SELECT SUM(active_ticks) as act, SUM(commits_total) as cmts FROM study_daily_metrics WHERE participant_id = ? AND day_key = ? AND study_mode = ?'
        ).bind(participantId, dayKey, reportedMode).first<{ act: number; cmts: number }>();
        const isActiveDay = (Number(daySum?.act ?? 0) >= 15 || Number(daySum?.cmts ?? 0) >= 1) ? 1 : 0;
        await env.DB.prepare(
            'UPDATE study_daily_metrics SET is_active_day = ? WHERE participant_id = ? AND day_key = ? AND study_mode = ?'
        ).bind(isActiveDay, participantId, dayKey, reportedMode).run();

        // Count distinct active days per mode
        const phase1Mode = cohort === 'AB' ? 'normal' : 'baseline';
        const phase2Mode = cohort === 'AB' ? 'baseline' : 'normal';
        const p1Res = await env.DB.prepare(
            'SELECT COUNT(DISTINCT day_key) as cnt FROM study_daily_metrics WHERE participant_id = ? AND study_mode = ? AND is_active_day = 1'
        ).bind(participantId, phase1Mode).first<{ cnt: number }>();
        const p2Res = await env.DB.prepare(
            'SELECT COUNT(DISTINCT day_key) as cnt FROM study_daily_metrics WHERE participant_id = ? AND study_mode = ? AND is_active_day = 1'
        ).bind(participantId, phase2Mode).first<{ cnt: number }>();

        const activeDaysPhase1 = Number(p1Res?.cnt ?? 0);
        const activeDaysPhase2 = Number(p2Res?.cnt ?? 0);

        let nextPhase = currentPhase;
        let nextMode = authoritativeMode;
        let justSwitched = false;
        let justCompleted = false;

        if (!completed && currentPhase === 1 && activeDaysPhase1 >= targetActiveDays) {
            nextPhase = 2;
            nextMode = phase2Mode;
            justSwitched = true;
            await env.DB.prepare(
                'UPDATE study_assignments SET phase = 2, study_mode = ?, active_days_phase1 = ?, active_days_phase2 = ?, switched_at = ?, updated_at = ? WHERE participant_id = ?'
            ).bind(nextMode, activeDaysPhase1, activeDaysPhase2, nowMs, nowMs, participantId).run();
        } else if (!completed && currentPhase === 2 && activeDaysPhase2 >= targetActiveDays) {
            nextMode = 'normal';
            justCompleted = true;
            await env.DB.prepare(
                'UPDATE study_assignments SET study_mode = ?, active_days_phase1 = ?, active_days_phase2 = ?, completed_at = ?, updated_at = ? WHERE participant_id = ?'
            ).bind('normal', activeDaysPhase1, activeDaysPhase2, nowMs, nowMs, participantId).run();
        } else {
            await env.DB.prepare(
                'UPDATE study_assignments SET active_days_phase1 = ?, active_days_phase2 = ?, updated_at = ? WHERE participant_id = ?'
            ).bind(activeDaysPhase1, activeDaysPhase2, nowMs, participantId).run();
        }

        return jsonResponse({
            ok: true,
            studyMode: nextMode,
            phase: nextPhase,
            targetActiveDays,
            activeDaysPhase1,
            activeDaysPhase2,
            justSwitched,
            justCompleted,
            completed: completed || justCompleted,
        });
    }

    if (path === '/api/study/overview' && request.method === 'GET') {
        if (env.STUDY_ADMIN_KEY) {
            const provided = request.headers.get('X-Study-Admin-Key') ?? url.searchParams.get('key') ?? '';
            if (provided !== env.STUDY_ADMIN_KEY) {
                return jsonResponse({ error: 'Unauthorized' }, 401);
            }
        }
        const participants = await env.DB.prepare(
            "SELECT participant_id, cohort, study_mode, phase, target_active_days, active_days_phase1, active_days_phase2, is_existing_user, opted_out, enrolled_at, switched_at, completed_at FROM study_assignments WHERE participant_id != 'DEFAULT' ORDER BY enrolled_at DESC"
        ).all<Record<string, unknown>>();
        const rows = participants.results ?? [];
        const ab = rows.filter(r => r.cohort === 'AB' && Number(r.opted_out ?? 0) === 0).length;
        const ba = rows.filter(r => r.cohort === 'BA' && Number(r.opted_out ?? 0) === 0).length;
        const completed = rows.filter(r => r.completed_at !== null && r.completed_at !== undefined).length;
        return jsonResponse({
            totalEnrolled: rows.length,
            activeCohorts: { AB: ab, BA: ba },
            completedCount: completed,
            participants: rows,
        });
    }

    return jsonResponse({ error: 'Not found' }, 404);
}

export default {
    async fetch(request: Request, env: WorkerEnv): Promise<Response> {
        return handleWorkerRequest(request, env);
    },
};
