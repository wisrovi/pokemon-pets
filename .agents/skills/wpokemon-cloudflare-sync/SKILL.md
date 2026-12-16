---
name: wpokemon-cloudflare-sync
description: Architecture, quota protection, group management, delta Cloud Save, and deployment workflow for the wPokemon Cloudflare Worker + D1 backend.
---

# wPokemon Cloudflare Workers + D1 Team Sync

## Live Infrastructure
- **Worker URL**: `https://wpokemon-team-worker.wisrovi-rodriguez.workers.dev`
- **D1 Database**: `wpokemon_team_db` (`bacdf962-9926-4d76-bcd6-9a673ff58133`)
- **Files**: `worker/wrangler.toml`, `worker/schema.sql`, `worker/src/index.ts`, `src/cloud-sync.ts`.

## Quota & Security Protections
1. **Opt-in by default**: `CloudSyncService.isConfigured()` returns `false` unless `cloudWorkerUrl`, `teamCode`, `trainerId`, and `token` (min 6 chars) are set (`0` requests when unconfigured).
2. **Token storage**: Stored in `context.secrets` (`wpokemon.cloudToken`) with `context.globalState` fallback (`wpokemon.cloudTokenFallback`) for HTTP `code-server` containers. Hashed with SHA-256 (`token_hash`) in D1; never stored in Git or `save.json`.
3. **Node 16 compatibility**: `src/cloud-sync.ts` uses `defaultHttpFetch` (`globalThis.fetch` with `node:http`/`node:https` fallback) so it activates cleanly on older `code-server` runtimes.
4. **ETag `304` & Delta Cloud Save**: `GET /api/team/sync` uses `If-None-Match` (`teamVersions`) for `304` responses; `uploadCloudSave()` skips unchanged saves (`0` writes) and sends `{ patch }` deltas when only some keys changed.
5. **Rate limits & cooldowns**: `MAX_EVENTS_PER_DAY = 120`, `RAIDER_COOLDOWN_SECONDS = 900` (15m auto-cooldown; manual `force: true` bypasses cooldown while keeping daily cap).

## Group Isolation & Raider Flow
- **Tables**: `teams` (`code`, `name`, `owner_id`, `is_public`), `trainers`, `raids`, `team_bosses`, `team_missions`, `tournaments`, `rate_limits`.
- **Group endpoints**: `POST /api/teams/create` (returns `409` on duplicate), `POST /api/teams/join` (`404` if missing), `GET /api/teams/search?q=...`.
- **Raider departure/return**: `raider_departed` hides the Raider (`active = false`, `awayRaiding = true`) in its home garden; `incoming_raider` spawns it with `⚔ De: <attackerName>` in the teammate's garden; `raider_returned` restores it home.

## Deploying Worker Updates
```bash
cd worker
npx -y wrangler@3 d1 execute wpokemon_team_db --remote --file=./schema.sql --yes
echo n | npx -y wrangler@3 deploy
rm -f src/index.js
```
