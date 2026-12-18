---
name: wpokemon-cloudflare-worker-backend
description: Cloudflare Worker REST API (worker/src/index.ts), D1 SQLite schema (worker/schema.sql), quota protection, and wrangler deployment.
---

# wPokemon Cloudflare Worker Backend

## Deployment Target
- **Worker URL**: `https://wpokemon-team-worker.wisrovi-rodriguez.workers.dev`
- **D1 Database**: `wpokemon_team_db` (`database_id = "bacdf962-9926-4d76-bcd6-9a673ff58133"` in `worker/wrangler.toml`)
- **Deploy Command**: `cd worker && npx wrangler deploy` (apply schema changes with `npx wrangler d1 execute wpokemon_team_db --remote --file=schema.sql`).

## D1 Schema (`worker/schema.sql`)
- Tables: `teams`, `trainers`, `raids`, `team_bosses`, `team_missions`, `tournaments`, `rate_limits`, `study_assignments`, `study_daily_metrics`.

## REST Endpoints (`worker/src/index.ts`)
- `GET /health`
- `POST /api/auth/register`
- `POST /api/teams/create`, `POST /api/teams/join`, `GET /api/teams/search`
- `GET /api/team/sync`
- `POST /api/save/sync`, `GET /api/save/sync` (delta-only cloud save)
- `POST /api/events/batch` (supports `force: true` raids)
- `POST /api/raids/resolve`
- `POST /api/tournament/auto`
- `GET /api/study/config`, `POST /api/study/enroll`, `POST /api/study/sync`, `GET /api/study/overview` (opt-in 1-month controlled productivity study)

## Quota Protection
- Enforces per-trainer rate limits (`rate_limits` table), delta-only save payloads, and batched event sync so free-tier D1/Worker daily limits are never saturated.
