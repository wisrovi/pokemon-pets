# wPokemon (`wpipe.wpokemon`) — Agent Knowledge Base

## Project Overview
**wPokemon** is a VS Code extension (published under `wpipe.wpokemon`) that renders an interactive pixel-art Pokémon garden, local Pokémon Gyms, coding-activity rewards, and optional Cloudflare Workers + D1 team multiplayer (`⚔ Raider` cross-garden battles, Weekly Auto-Raid Boss, Team Missions, Delta Cloud Save, and Auto-Tournaments).

## Repository Layout
- `extension/src/`: Extension host TypeScript code (`extension.ts`, `models.ts`, `save-manager.ts`, `window-session.ts`, `gym.ts`, `cloud-sync.ts`, `study-manager.ts`, `arena-charge.ts`, `sprite-cache.ts`, `day-night.ts`, `plant-growth.ts`, `coding-rewards.ts`, `achievements.ts`, `evolution.ts`, `gift-code.ts`, `streak.ts`, `telemetry.ts`, `webview-provider.ts`).
- `extension/media/`: Webview HTML/CSS/Canvas 2D/WebGL2 game engine (`main.html`, `main.css`, `main.js`, `extended-pokedex.json`, `core/`, `characters/pets.js`, `decoration/`, `sprites/`).
- `scripts/`: Automation & analysis scripts (`sync_pokedex.py`, `analyze_study.py`).
- `worker/`: Cloudflare Worker + D1 backend (`src/index.ts`, `schema.sql`, `wrangler.toml`, `package.json`).
  - Live Worker: `https://wpokemon-team-worker.wisrovi-rodriguez.workers.dev`
  - Live D1 DB: `wpokemon_team_db` (`bacdf962-9926-4d76-bcd6-9a673ff58133`)
- `extension/src/test/`: Vitest unit test suites (29 files, 946 tests).
- `.agents/skills/`: Project-specific agent skills (`wpokemon-architecture`, `wpokemon-cloudflare-sync`, `wpokemon-testing-and-release`).

## Mandatory Workflows
1. **Unit Tests (Docker Only)**: Always run `./extension/run_tests_docker.sh` after any code change (`29` test files, `946` tests).
2. **Packaging VSIX**: Use a temporary `npm --prefix` wrapper (`/tmp/vsce_bin/npm`) with `vsce package --no-git-tag-version --allow-missing-repository --no-dependencies -o wpokemon-<version>.vsix`.
3. **Live Verification**: Install the `.vsix` in `code-server` containers (`code-server --install-extension ... --force`), restart, and verify `0` extension JS errors via `chrome-devtools` MCP. Also install in local VS Code (`code --install-extension ... --force`).
4. **Publishing Updates**: Bump `version` in `package.json`, repackage, and upload the updated `.vsix` to Visual Studio Marketplace (`https://marketplace.visualstudio.com/manage/publishers/wpipe`) using `chrome-devtools` MCP after every extension update.
5. **Git Commits**: One file per commit (`git add -- <file> && git commit -m "[TAG] English message"`), never commit secrets/tokens. Push via `git -c credential.helper='!gh auth git-credential' push https://github.com/wisrovi/pokemon-pets.git main`.
