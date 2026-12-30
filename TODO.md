# wPokemon TODO

## Study Mode Cleanup (After 1-Month Study Completes)
- [ ] Replace the private forced-study build (`wpokemon-1.9.0-forced-study.vsix`) installed on local VS Code and `code-server` containers (`code-server-code-server-1-1`, `code-server-2`, `code-server-3`) with the normal opt-in public build (`wpokemon-1.9.0.vsix` or Marketplace release):
  ```bash
  code --install-extension wpokemon-1.9.0.vsix --force
  for c in code-server-code-server-1-1 code-server-2 code-server-3; do
    docker cp wpokemon-1.9.0.vsix "$c:/tmp/wpokemon-1.9.0.vsix"
    docker exec "$c" code-server --install-extension /tmp/wpokemon-1.9.0.vsix --force
    docker restart "$c"
  done
  ```
- [ ] Reset the `DEFAULT` row in Cloudflare D1 back to `'normal'` once the study concludes:
  ```bash
  cd worker && npx --yes wrangler@3.99.0 d1 execute wpokemon_team_db --remote \
    --command "UPDATE study_assignments SET study_mode='normal' WHERE participant_id='DEFAULT';" --yes
  ```
- [ ] Export the study dataset and generate the statistical report:
  ```bash
  cd worker && npx --yes wrangler@3.99.0 d1 execute wpokemon_team_db --remote \
    --command "SELECT * FROM study_daily_metrics;" --json > ../study_export.json
  cd .. && python3 scripts/analyze_study.py study_export.json --min-days 5
  ```
- [ ] Delete temporary `wpokemon-1.9.0-forced-study.vsix` and `wpokemon-1.8.3*.vsix` artifacts once no longer needed.

## LAN P2P & Multi-Instance Connectivity
- [x] **Fix isolated container LAN Hub binding (`src/lan-p2p.ts`)**: When Docker `code-server` containers start before local VS Code (or without restarting after VSIX install), `tryStartOrAttachHub()` binds an isolated `0.0.0.0:47835` hub inside each container and never re-probes the host gateway (`172.17.0.1` / container default gateway e.g. `172.24.0.1`). Periodically re-probe host candidates even if a local hub was started, and dynamically include the container's default gateway from `/proc/net/route`.
- [x] **Default/Unified LAN Squad**: Ensure `code-server` instances and local VS Code share the same `teamCode` (e.g. `TEAM1`) so neighbors appear immediately without "No LAN connections".
- [x] **Distinguish `Team Sync & Raids` neighbor labels & verify local Native Arena raid routing**: All 3 neighbors in `Team Sync & Raids` display identically as `⚔ Raid wisrovi (:47822)` (making it impossible to tell which button targets local VS Code vs another container), and raids initiated from `code-server` containers ran in `🌿 Farm` fallback in headless Chrome without incrementing local `wpokemon-arena` (`127.0.0.1:47840/stats` `duelsReceived` remained at `6`), even though direct `POST /duel/start` to `127.0.0.1:47840` successfully launches `/tmp/wpokemon_ebiten_overlay_*`.
- [x] **Manual `Team Sync & Raids` peer raid buttons (`force_raid`) blocked by passive-only Arena Charge stub**: Clicking a discovered LAN peer button in `Team Sync & Raids` (`extension/media/main.js` posts `{ type: 'force_raid', targetId: p.instanceId }`) hits `force_raid` in `extension/src/extension.ts`, which now only emits `⚡ Arena duels are 100% passive! Keep coding to fill Arena Charge (cur/need).` instead of dispatching the LAN raid to `targetId`. As a result, manual QA raids from `code-server` containers no longer trigger duels in local `wpokemon-arena`.

## UI & HUD
- [x] **Fix missing coin sprite in `Wallet toggler` menu**: The coin/monedas sprite is not visible in the `Wallet toggler` menu/HUD.

## Passive Productivity & WPipe Quality Gates Plan (Post-Study Roadmap)
### Phase 1 — Passive WPipe Quality Gates Observer (`extension/src/quality-gates.ts`)
- [x] **Zero-friction file-save checks (`onDidSaveTextDocument`)**:
  - Track `.py` line count (`<= 200` lines, Rule 9) and detect clean refactors when an oversized file drops to `<= 200` lines.
  - Detect forbidden compliance bypasses (`# pylint: disable`, `# type: ignore`, `# noqa`, `# nosec`, `# pragma: no cover`, `# fmt: off`, `# isort: skip/split`, Rule 17) and `hasattr`/`getattr` usage (Rule 7).
  - Detect floating dependency versions (`>=`, `~=`) in `requirements.txt` (Rule 15).
- [x] **Passive command/task outcome observer (`onDidEndTaskProcess` & Terminal Shell Integration)**:
  - Parse `pylint` score (`>= 9.3/10`, Rule 4).
  - Parse `pytest` / `run_tests_docker.sh` / `make pytest` exit code and coverage (`> 80%`, Rule 5).
  - Observe `mypy`, `black`, `isort`, and `pre-commit` exit codes (`0`, Rules 3 & 6).
- [x] **Composite workspace gate state (`WPipeGateStatus`)**: Track `fullGreen`, pending thresholds, and latest scores silently with zero popups.

### Phase 2 — Passive Rewards, Ambient Weather & Anti-Burnout (`arena-charge.ts`, `extension.ts`, `media/`)
- [x] **Quality-weighted `ArenaChargeTracker` events**:
  - Grant higher passive Arena Charge & Sprite Coins for `coverage > 80%` and `pylint >= 9.3` runs.
  - Grant a one-time passive clean-refactor bonus when a `.py` file is reduced to `<= 200` lines or a forbidden suppression is genuinely removed.
  - Gate commit multipliers passively: full multiplier when touched files are compliant, minimal reward if forbidden suppressions or oversized edits remain.
- [x] **Silent ambient weather & passive buffs**:
  - Sunny garden + passive `WPipe Compliant` combat buff when all active quality gates are green; subtle clouds/rain when a threshold is pending (zero toast spam).
  - Automatic notification/toast suppression while `KeystrokeFlowTracker` detects active Flow.
  - Automatic `rested` defender buff after a real 5–10 min idle break following >60–90 min of continuous Flow (anti-burnout).
- [x] **Stealth-first Native Arena progressive reveal (`arena-native/cmd/overlay/main.go`)**:
  - Spawn arena fighters ultra-stealthy by default (very faint opacity ~`0.15`, smaller scale ~`0.50`, minimal HUD) so passive battles never distract during coding.
  - Each click on a fighter progressively reveals it over ~5 clicks (`0.15 → 1.0` opacity, `0.50 → 1.0` normal scale, full HUD), while keeping the panic corner to hide.

### Phase 3 — Team Missions & Study Analytics (`worker/`, `study-manager.ts`, `scripts/analyze_study.py`)
- [x] **Additive D1 `study_daily_metrics` counters**: Track anonymous `pylint_pass_count` (`>= 9.3`), `pylint_fail_count`, `coverage_pass_count` (`> 80%`), `precommit_pass_count`, `precommit_fail_count`, `clean_refactors`, and `suppressions_removed`.
- [x] **QA-aligned Team Missions & Boss multiplier (`worker/src/index.ts`)**: Count team QA/`pre-commit` passes in `team_missions` and apply a Weekly Boss damage multiplier when `WPipe Compliant` is active.
- [x] **Statistical rigor in `scripts/analyze_study.py`**: Filter non-working holidays and report median, mean, confidence intervals, and first-try `pre-commit` / `pylint >= 9.3` pass rates.

### Phase 4 — Passive Resilience (`sprite-cache.ts`, `study-manager.ts`)
- [x] **Automatic LRU cap in `SpriteCache`**: Bound cached extended PNGs on disk automatically without manual cleanup.
- [x] **Offline daily metrics compaction**: Consolidate queued daily study telemetry cleanly across offline sessions.

## v2.1.0 — Living Transparent Boss, Monday LAN Sync & Commit Reliability (Done)
- [x] **El Sendero X11 Anti-Flicker (`arena-native/cmd/overlay/companion.go`)**: Tune to `24 TPS`, disable vsync, and slim strip height (`sizePx + 42`) to stop terminal flicker.
- [x] **100% Transparent Living Boss Overlay (`arena-native/cmd/overlay/boss_overlay.go`)**: Remove capsule end-circles and dark card rectangle; Boss patrols, turns (`dirLeft`/`dirRight`/`dirDown`), breathes, and pulses an aura in battle.
- [x] **Deterministic Monday Boss Rotation & LAN P2P Sync (`boss-raid.ts`, `lan-p2p.ts`)**: Rotate among 12 weekly Bosses every Monday 00:00 UTC and sync `LanBossState` (`/hub/sync` & `/hub/boss/damage`).
- [x] **12 Boss Settings (`wpokemon.boss*`) & Dawn Stone**: Opacity, size (`32–128`), corner, species (`auto`/manual), custom name, speed, HP/Slayers/Charge/Badge toggles, `bossLanSync`, `bossBaseHp`, and `Dawn Stone` rename.
- [x] **Local QA & Pomodoro Boss Charge + Upstream-less Commit Fix (`extension.ts`)**: Wire local `pytest`/`pylint`/`pre-commit`/Pomodoro to `bossCharge` and detect commits on local branches without `upstream` (even when `commitGold === 0`).

## v2.2.0 — Cooperative Boss Raid, Live Slayers Overlay & Multi-Repo Flow (Planned)
- [ ] **Auto-Deploy Boss Assault at 100% Charge**: Automatically trigger a Boss Slayer assault wave when `bossCharge === 100%`, `Boss Portal` is built, and ≥1 `Boss Slayer` is assigned; dispatch shared damage to LAN + reward Sprite Coins, XP, and weekly trophy on defeat.
- [ ] **Progressive Enrage Mode (`Lv.2`, `Lv.3`...)**: When defeated within the same week, respawn the weekly Boss at higher level with `+25%` HP and boosted Sprite Coin rewards.
- [ ] **Interactive `⚡ Boss Portal` Dashboard**: Clicking the Portal in the garden opens a compact modal with live LAN Boss HP, `defeatedCount`, `lastHitBy`, team MVP, assigned Slayers, and an offline loot claim button.
- [ ] **Mini Boss Slayers in Native Overlay (`arena-native`)**: During `Fighting` state, render assigned Boss Slayers lunging with floating damage numbers alongside the Boss at configured opacity.
- [ ] **Real LAN Teammate Visits & Pomodoro Indicator in El Sendero**: Use live `lanP2P.getActivePeers()` species & trainer names for the `15%` friendly visit, show subtle Pomodoro countdown at matching opacity, and add `Stealth Focus` meeting-mode toggle to hide all native overlays.
- [ ] **Multi-Repo Git Deduplication & Hybrid Cloud+LAN Boss Sync**: Deduplicate `watchGitActivity()` by `repoRoot` with repo name tags in toasts/reports, and unify weekly Boss HP between LAN P2P and Cloudflare Worker (`team_bosses`).
- [ ] **Smart Native Overlay Status LED (8×8 px)**: Tiny corner LED in the Garden Webview (`🟢` active, `🟡` outdated vs Cloudflare `arenaVersion` or `lastOverlayError`, `🔴` offline, `🔵` updating, `⚪`/hidden on unsupported headless/remote), with 1-click smart actions (start/update/QuickPick) and zero UI clutter.
- [ ] **Cloudflare Worker `arenaVersion` Endpoint Field (`worker/src/index.ts`)**: Expose latest `arenaVersion` in `/health` so the LED detects new binary releases on Cloudflare immediately without waiting for a VSIX update.

## Productivity-Safe Gold Sink Master Plan (for >500k G Veterans)
### Phase 1 — Immediate Gold Sinks (`v2.2.0`, 100% Passive & Zero FOMO)
- [ ] **Passive Patron Cashback (`goldSpentTotal`)**: Automatically grant **+1 Sprite Coin** for every **75,000 G** spent in the shop (zero extra menus or timers).
- [ ] **Instant Mystery Capsules (5,000 G & 20,000 G)**: One-click instant text result (`Abrir x1` / `Abrir x5`) with zero slot-machine animations or FOMO clocks; drops rare berries, fertilizers, XP candies, evolution stones, or rare Eggs (hatched by coding).
- [ ] **Voluntary Golden Prestige (500,000 G)**: Optional one-click exchange for players with `>= 500k G` granting an exclusive Prestige Emblem, **+15 Sprite Coins**, and a Special/Shiny Egg (hatched by coding).

### Phase 2 — Visual Prestige & Non-Expiring QoL (`v2.3.0`)
- [ ] **Permanent Luxury Garden Decor & Weather (50k – 150k G)**: One-time permanent unlocks (Golden Statue, Starlight Fountain, Royal Path, *Starfall* ambient weather).
- [ ] **Cosmetic Pet Auras (40k G)**: Purely visual particles (`gold`, `flame`, `starlight`) rendered in the Garden and El Sendero (zero combat stat impact).
- [ ] **Non-Expiring Passive QoL Charges (30k G)**: Packs of **100 auto-harvest/replant charges** that never expire by wall-clock time and only consume while coding.

### Phase 3 — Cooperative Social Sinks (`v2.4.0`, Worker + LAN P2P)
- [ ] **Team Boost Patronage (50k G)**: Sponsor a 24h cooperative team buff (`+20% Garden XP` or `+15% Weekly Boss damage`) with patron credit.
- [ ] **Golden Sendero Gifts (10k G/pack)**: Upgrade El Sendero friend visits to deliver `+50G` / rare berries with Patron badge on the visitor nameplate.
