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
