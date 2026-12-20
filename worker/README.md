# wPokemon Cloudflare Worker + D1 Backend

Lightweight, quota-protected Cloudflare Worker + D1 backend for automatic team multiplayer in **wPokemon**.

## Key Technologies and Libraries
- **Cloudflare Workers** (edge TypeScript runtime)
- **Cloudflare D1** (SQLite-compatible serverless database)
- **Web Crypto API** (SHA-256 token hashing and ETag generation)
- **Wrangler CLI** (deployment and D1 schema management)

## Setup & Deployment

1. Authenticate Wrangler:
   ```bash
   npx wrangler login
   ```
2. Create the D1 database and set `database_id` in `wrangler.toml`:
   ```bash
   npx wrangler d1 create wpokemon_team_db
   ```
3. Apply the schema:
   ```bash
   npm run d1:init
   ```
4. Deploy the Worker:
   ```bash
   npm run deploy
   ```

## Study Telemetry Endpoints (Opt-In)

The Worker also powers the anonymized 1-month controlled productivity study (`study_assignments` and `study_daily_metrics` tables in `schema.sql`):

- `GET /api/study/config?participantId=...` (ETag-cached remote defaults and authoritative `studyMode`)
- `POST /api/study/enroll` (50/50 `AB`/`BA` cohort balancing and opt-out support)
- `POST /api/study/sync` (incremental delta sync including WPipe quality metrics: `pylint_pass_count`, `coverage_pass_count`, `precommit_pass_count`, `clean_refactors`, `suppressions_removed` + automatic 10-active-day phase transition)
- `GET /api/study/overview` (cohort progress overview)
- `POST /api/team/activity` (tracks team missions including `qaPasses` and applies `1.25x` Weekly Boss damage when `wpipeCompliant` is active)
