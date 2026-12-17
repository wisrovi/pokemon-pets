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
}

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
        return jsonResponse({ ok: true, service: 'wpokemon-team-worker' });
    }

    if (request.method === 'GET' && path.startsWith('/arena/download/')) {
        const binary = path.slice('/arena/download/'.length);
        const allowed = new Set(['wpokemon-arena-linux-x64', 'wpokemon-arena-win-x64.exe']);
        if (!allowed.has(binary)) {
            return jsonResponse({ error: 'Unknown arena binary' }, 404);
        }
        return Response.redirect(`https://github.com/wisrovi/pokemon-pets/raw/main/arena-native/${binary}`, 302);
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

        return jsonResponse({
            etag: currentTag,
            incomingRaids: incomingRaids.results,
            recentResolved: recentResolved.results,
            boss,
            mission,
            leaderboard: leaderboard.results,
            latestTournament,
        }, 200, { ETag: currentTag });
    }

    if (path === '/api/save/sync' && request.method === 'POST') {
        const raw = await request.text();
        if (raw.length > 262_144) {
            return jsonResponse({ error: 'Cloud save exceeds 256KB limit' }, 413);
        }
        let nextJson = raw;
        const parsed = JSON.parse(raw) as { patch?: Record<string, unknown> };
        if (parsed && typeof parsed === 'object' && parsed.patch && typeof parsed.patch === 'object') {
            const cur = await env.DB.prepare('SELECT cloud_save_json FROM trainers WHERE id = ?')
                .bind(trainerId).first<{ cloud_save_json: string | null }>();
            const base = cur?.cloud_save_json ? JSON.parse(cur.cloud_save_json) as Record<string, unknown> : {};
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
            force?: boolean;
            targetId?: string;
            raider?: { specie: string; name: string; power: number };
        };
        const commits = Math.max(0, Math.min(20, Math.floor(body.commits ?? 0)));
        const testsPassed = Math.max(0, Math.min(20, Math.floor(body.testsPassed ?? 0)));
        const bugFixes = Math.max(0, Math.min(20, Math.floor(body.bugFixes ?? 0)));
        const scoreGain = commits * 15 + testsPassed * 8 + bugFixes * 10;

        await env.DB.prepare('UPDATE rate_limits SET event_count = event_count + 1 WHERE trainer_id = ? AND day_key = ?')
            .bind(trainerId, dayKey).run();

        if (scoreGain > 0) {
            await env.DB.prepare('UPDATE trainers SET code_score = code_score + ?, updated_at = ? WHERE id = ?')
                .bind(scoreGain, nowMs, trainerId).run();
        }

        const { weekKey, boss } = await ensureWeeklyBossAndMission(env.DB, teamCode, nowMs);
        let bossDamage = commits * 20 + testsPassed * 10 + bugFixes * 12;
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

        if (commits > 0) {
            await env.DB.prepare(
                'UPDATE team_missions SET progress_commits = progress_commits + ?, updated_at = ? WHERE team_code = ? AND week_key = ?'
            ).bind(commits, nowMs, teamCode, weekKey).run();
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

export default {
    async fetch(request: Request, env: WorkerEnv): Promise<Response> {
        return handleWorkerRequest(request, env);
    },
};
