# Change Log

## [v2.2.0] - Smart Overlay LED, Gold Sinks (Cashback, Capsules & Prestige), Cosmetic Auras & Cooperative Boss Assault

- **Smart Native Overlay Status LED (`8×8 px`)**: Added a tiny non-intrusive status dot in the Garden HUD (`🟢` active, `🟡` outdated vs Cloudflare `arenaVersion` or `lastOverlayError`, `🔴` offline, `🔵` updating, `⚪`/hidden on unsupported headless/remote) with 1-click start/update/QuickPick actions.
- **Productivity-Safe Gold Sinks (`extended-shop.ts`)**:
  - **Patron Cashback (`goldSpentTotal`)**: Automatically awards `+1 Sprite Coin` for every `75,000 G` spent in the shop.
  - **Instant Mystery Capsules (`5k G` / `20k G`, `x1` / `x5`)**: Zero-animation instant rewards (berries, fertilizers, XP candies, evolution stones, or rare Eggs hatched by coding).
  - **Voluntary Golden Prestige (`500k G`)**: Grants a Prestige Emblem, `+15 Sprite Coins`, and a Shiny Egg.
  - **Non-Expiring Auto-Harvest Pack (`30k G`)** & **Cosmetic Pet Auras (`40k G`)** (`gold`, `flame`, `starlight`) rendered in El Sendero.
  - **Team Boost Patronage (`50k G`)**: Sponsor a 24h team buff (`+20% Garden XP` or `+15% Boss Damage`) via Cloudflare Worker (`/api/team/boost`).
- **Cooperative Boss Assault Auto-Deploy**: Automatically deploys Slayer assault waves at `100% bossCharge` when `Boss Portal` and Slayers are active, awarding Sprite Coins and XP on Boss defeat.

## [v2.1.3] - Smooth El Sendero Animations, Force Binary Update & Updated Icon

- **Lively El Sendero Animations & Turning**: Fixed `friend` visitor and `npc` encounter animations so they walk, turn (`dirLeft`/`dirRight`/`dirDown`), hop when greeting/sparring, and animate at ~4.8 FPS with subtle idle breathing instead of sliding frozen.
- **Force Update Native Arena Binary (`wpokemon.forceUpdateNativeArena`)**: Added a dedicated command to shut down the running daemon, clear `.wpokemon-arena.version`, and force-download + restart the latest `wpokemon-arena` binary from Cloudflare.

## [v2.1.2] - Visitor Nameplates, Taskbar Hiding, Overlay Diagnostics & Idle Sleep

- **Permanent Visitor Nameplates in El Sendero**: Visiting teammates' Pokémon in El Sendero now display a dedicated sky-cyan nameplate above their sprite for their entire visit (plus a golden gift sparkle when awarding `+10G`).
- **Custom Overlay Icon, `WM_CLASS` & Linux Taskbar Hiding**: Embedded the wPokemon window icon (`ebiten.SetWindowIcon`), set X11 `WM_CLASS` (`wpokemon`) so docks never show `Ebitengine-Application` or a generic gear icon, and enforced EWMH `_NET_WM_STATE_SKIP_TASKBAR` + `_NET_WM_STATE_SKIP_PAGER`.
- **Overlay Launch Reliability & Diagnostics**: Extracted `embed_overlay.bin` alongside the main binary (`~/.wpokemon/bin/`) before falling back to `/tmp` (fixing `noexec /tmp` failures on Linux), captured overlay `stderr` into `/health` (`companionAlive`, `lastOverlayError`), and added `wPokemon: Check Native Overlay (Diagnostics)`.
- **Idle Sleep & Coding Reactions**: El Sendero companions now rest with `Zzz` after ~75s of inactivity (waking immediately on typing) and show subtle `Check!` reactions when code errors are detected.

## [v2.1.0] - Living Transparent Boss, Monday LAN Sync, Commit Tracking Fix & X11 Anti-Flicker

- **Living 100% Transparent Boss Overlay (`arena-native`)**: Removed the dark box/border and capsule end-circles from the Boss Hover-to-Inspect overlay; the Boss now patrols, turns (`dirLeft`/`dirRight`/`dirDown`), breathes, and pulses an aura in battle directly over your transparent desktop.
- **Monday Weekly Boss Rotation & LAN P2P Sync**: Added deterministic Monday 00:00 UTC rotation across 12 iconic Bosses (`WEEKLY_BOSS_POOL`) and shared `LanBossState` (`/hub/sync` & `/hub/boss/damage`) so all teammates on the same LAN fight the same Boss and share HP progress.
- **12 Boss Settings (`wpokemon.boss*`)**: Configurable opacity, size (`32–128 px`), screen corner (`top-right`, `top-left`, `bottom-right`, `bottom-left`), species (`auto` or manual), custom name, movement speed, HP/Slayers/Charge/Badge visibility toggles, `bossLanSync`, and `bossBaseHp`.
- **Local QA & Pomodoro Boss Charge**: Connected local `pytest` (`>80%` coverage / green TDD), `pylint`, `pre-commit`, and Pomodoro completion directly to `bossCharge` (plus automatic LAN Boss damage when deployed).
- **Reliable Commit & Productivity Tracking**: Fixed commit detection on local branches without a published `upstream`, and ensured commits always count toward productivity & Arena charge even when `commitGold` is `0`.
- **X11 Terminal Anti-Flicker & Dawn Stone**: Tuned El Sendero overlay to `24 TPS`, disabled vsync, slimmed strip height (`sizePx + 42`) to eliminate terminal flicker, and renamed `Ice Stone` to **Dawn Stone** (preserving `ice_stone` save compatibility).

## [v2.0.2] - El Sendero (2D Living Desk Companion) & 1-Click Item Equip

- **El Sendero (2D Living Companion in `arena-native`)**: Replaced straight-line 1D pacing with a 2D depth strip (`~108px`), random `(x, y)` waypoints, 4-direction animations (`dirDown` looking at you on pauses/cursor proximity, `dirUp`, lateral profile), fading footprints, and typing-speed attenuation.
- **Living Trail Props**: Added green berry bushes with **8–15 red berries** (eaten one by one every **3–8s**), puddles (`Splash!`), swaying wildflowers (`Sniff...` / `Achoo!`), rocks & logs (jump, dodge, or perch `Lookout!`), butterflies, and drifting cloud shadows.
- **NPC Encounters & Friendly Team Visits**: `5%` chance of a stealthy `10–15s` wild NPC duel (`200%` power advantage → `+5G` / `+10 XP`), and `15%` chance of a `4s` friendly visit from a teammate's Pokémon (`+10G` daily gift) logged in your **Trail Log**.
- **1-Click `🎒 Equip` in `#petHud`**: Added an instant equip/evolution stone picker directly inside the Pokémon menu (`equip_item_direct`), without having to chase moving pets across the garden.

## [v2.0.1] - Boss Portal Drag/Render Fix, House Menus, Desktop Companion & Agent MCP Bridge

- **Boss Portal Drag & Render Fix**: Added dedicated `BossPortalObject` (`32×36 px` pixel-art portal) with `ignoreWalls: true` drag-to-move and sell support in Build Mode (`move_boss_portal` / `remove_boss_portal`).
- **House Menu Fix**: Removed an invalid `gcs.history` reference inside `openHouseMenu()` so all house options open cleanly.
- **Role Badges & Boss Micro-Badge**: Replaced the red Leader badge with distinct dark-gold (`★`), sky-blue (`🛡`), and violet (`⚡`) badges; added `#petHudBossSlayerBtn` (`⚡`) and repositioned `#bossMicroBadge` below `#topBar` (`top: 38px`).
- **Default Cursor Follow & Native Desktop Companion**: Set `wpokemon.followCursorMode` default to `"chase"`, and implemented `WPOKEMON_OVERLAY_MODE=companion` in `arena-native` (`wpokemon.toggleDesktopCompanion`) so your Leader walks along the bottom edge of your screen.
- **Bidirectional FastMCP Bridge (`wpokemon == 2.0.1` on PyPI)**: Added `record_agent_activity` in PyPI `wpokemon` (`2.0.1`) and `mcp-bridge.ts` in the extension to automatically credit AI agent work (Antigravity, Claude, Codex, Gemini) into Arena, Gym, and Boss Charge.

## [v2.0.0] - Boss Raid 2.0, FastMCP Server (PyPI), Encrypted `.wpk` Vault & Smart Pomodoro

- **Encrypted `.wpk` Vault (`AES-256-GCM`)**: Export and restore authenticated `.wpk` backups (`wpokemon.exportWpkBackup` / `wpokemon.importWpkBackup`) with 128-bit GCM AuthTag tamper detection and `backupId` anti-replay protection. Plain-JSON clipboard imports can no longer inject protected currencies or unlocks.
- **Official FastMCP Server on PyPI (`pip install wpokemon`)**: Added Python FastMCP server (`wpokemon-mcp/`) exposing `get_productivity_status`, `record_quality_gate`, and `get_pomodoro_summary` for AI coding agents and CI pipelines.
- **Passive Productivity Report & Smart Pomodoro**: Added `wpokemon.showProductivityReport` (Weekly ISO summary in Markdown + SVG card export), Season Ranks (`Bronze → Diamond`), Stack Masteries, Bug Hunter Streak, and `SmartPomodoroEngine` (`25/5` / `50/10` with Smart Break Trigger & `+15%` Rested buff).
- **3 Exclusive Combat Roles & Boss Raid 2.0**: Mutually exclusive `★ Arena Leader`, `🛡️ Gym Defender`, and `⚡ Boss Slayer` Vanguard roles, elemental Squad synergies, exclusive QA-fueled `⚡ Boss Charge`, live Quality Chain / Overheal Shield (`125%`) / Quality Shield (`-50%` Boss counter-pulse), Vanguard Relay, and zero-distraction top-right Hover-to-Inspect micro-badge.
- **Living Farm & Desktop Edge Companion**: Biome affinities, Live Workspace Weather hooks, House Specializations (`wood/stone/tent`), Night Shift buff, procedural WebAudio synthesizer (`0 KB`), `wpokemon.followCursorMode` (`off/chase/ride`), and opt-in `wpokemon.desktopCompanion` + `/companion/update` rail in `arena-native`.

## [v1.16.3] - Anti-Statue AI, Scrollable Gym Defenders & Larger Gyms

- **Anti-Statue Pokémon AI**: Resting/sleeping is capped at **10s** (normal idle **5s**), and `moveToAnotherZone()` navigates to a new farm area (`>= 28px`, `allowPartial = true`) so Pokémon never freeze in place.
- **Scrollable & Filterable Gym Defender Roster**: Enabled vertical scrolling (`scrollable`) and added a **`Filter defender...`** search input in the Gym menu for large rosters.
- **Larger Pokémon Gyms (`48×44` px)**: Gyms are now 50% wider and ~38% taller than Houses (`32×32` px) with proportional pixel-art pillars, dome roof, and battery badge.

## [v1.16.2] - Pokédex Read-Only Fix, Two-Currency Economy & Gold → Sprite Coin Exchange

- **Pokédex & Read-Only Window Fix**: Pokédex, Badges, Trainer Card, Layouts, and Extended Shop now open and display data cleanly even in secondary (`readOnly`) VS Code windows.
- **Two-Currency Economy Rebalance (Zero Double-Dipping)**: Coding events that charge the Arena/Gym battery (`save`, `commit`, `push`, `task`, `errors`, `ai`, `pylint`, `coverage`, `pre-commit`, `clean_refactor`) and 1v1 Arena duels now award **`0G`** (focusing strictly on **Arena/Gym Charge → `💎 Sprite Coins`**), while Gold (`G`) comes from **farm berry harvesting, daily streaks, Wild Meowth, NPC Gyms (`10G × level`), and Gym PvP loot**.
- **Tiered Gold → Sprite Coin Exchange (Extended Shop)**: Exchange excess Gold for up to **5 `💎 Sprite Coins` per day** (`10K / 25K / 50K / 100K / 150K` Gold), with an **80% newcomer discount** (`2K / 5K / 10K`) on your first **3** lifetime exchanges.

## [v1.16.1] - Stealth Gym Card HUD Positioning & Marketplace Media Sync

- **Stealth Gym Card Positioning**: Positioned `.gymStealthArenaCard` above the bottom HUD (`bottom: 78px`, `z-index: 120`) so it never overlaps `#flowXpHud`.
- **Gym League Media & Docs**: Added `gym-pvp-demo.gif` and narrated `wpokemon_v1_16_gym_marketing.mp4` showcasing Gyms and 60 FPS Native Arena enrichment.

## [v1.16.0] - Stealth Passive Gym PvP League (LAN P2P)

- **5x Slower Gym Battery (`0.2x`)**: Armed Gyms (`>= 1` defender) charge passively alongside coding activity and display a subtle pixel battery indicator at `100%`.
- **Manual Challenge + Optional Auto-Accept**: Challenge ready LAN Gyms on demand (or enter a silent waiting queue without losing charge until a peer ACKs) with `Auto-Accept at 100%` toggle and `BUSY` protection.
- **3v3 Relay Combat & Balanced Stakes**: Elemental 3v3 relay battles with Gym level bonuses (`+15%` / `+30%`), **2x Sprite Coins** for winners (persisted in `wpokemon-wallet.json`), and capped gold loot (`10%`, `50G–250G`) + consolation XP (`+5 XP`) for defenders.
- **IDE-Camouflage Stealth View**: Low-opacity (`0.38`, `0.92` on hover) bottom-right Gym Arena card with `Ctrl+Alt+H` instant hide.

## [v1.15.4] - Classic 2D Canvas Always Active & Independent Wallet Vault

- **Classic 2D Canvas Always Active (`eco`)**: Removed the 2.5D WebGL2 parallax overlay (`PixiStage`) so the garden always renders in the crisp, original 2D Canvas view.
- **Independent `wpokemon-wallet.json` Vault**: Persists `spriteCoins`, `unlockedExtendedSpecies`, `raidStars`, and `defenseMedals` separately from `save.json` so legacy imports never overwrite Sprite Coins or purchases.
- **Default Viewport Bounds & Watchdog**: When no custom `virtualFence` is set, roaming defaults to the open viewport size; `move_gym` enables dragging Gyms in Build Mode.

## [v1.15.3] - Virtual Fence Crash Fix

- **Virtual Fence Crash Fix**: Fixed `TypeError: Navigation.collides is not a function` in `runtime.js` (now uses `Navigation.collidesAt`), restoring pet spawning, AI roaming, and rendering when a Virtual Fence is active.

## [v1.15.2] - Native Arena Crisp Slicing, 48px Legendaries & Fence Polish

- **Native Desktop Arena Crisp Slicing & Shiny**: Ported alpha-boundary column detection (`detectWalkSheetCols`), aspect-preserving `FilterNearest` scaling, and `attackerShiny`/`defenderShiny` forwarding to `arena-native` and Farm fallback duels.
- **Proportional `48px` Legendaries & Soft Shadows**: Extended `legendary` Pokémon summon at `48px` with soft ground shadows while keeping `1:1` native pixel resolution.
- **Virtual Fence & Shop Polish**: Added `📐 Fit Fence to View`, live `W×H` dimension labels while dragging, and silent next-page portrait prefetching in `Extended Shop (💎)`.

## [v1.15.1] - Crisp 1:1 Native Extended Sprites

- **Crisp 1:1 Native Extended Sprites**: PMDCollab extended spritesheets are normalized at full native `1:1` pixel resolution (`_normalizedCellSize`) instead of fractional downscaling to `32px`.

## [v1.15.0] - Virtual Fence, Shop Pagination & Single-Opponent Arena Fix

- **Virtual Fence (`📐 Virtual Fence`)**: Draw a custom boundary on your garden to keep pets, roaming wild encounters, and `WeatherSystem` effects inside.
- **Extended Shop Pagination Fix**: Added `extendedShop` to modal click-isolation so switching pages or filters never closes the shop.
- **Single-Opponent Arena Fix**: Removed duplicate `incoming_raider` + `arena_battle_start` dispatch on the defender side and unified `raidId` deduplication.

## [v1.13.5] - Passive Arena Charge Documentation

- **Clear Passive Arena Charge Documentation**: Full breakdown of `Arena Charge` points (`+8` Flow to `+40` coverage) and updated `wpokemon.autoDuelCommitThreshold` default from `200` to `15`.

## [v1.13.4] - Rarity-Sorted Extended Pokédex

- **Rarity-Sorted Extended Pokédex**: Both `Extended Shop (💎)` and `wPokemon: Unlock Extended Pokémon (Sprite Coins)` sort all `480` species by rarity (`common` → `uncommon` → `rare` → `legendary`, then Pokédex ID).

## [v1.13.3] - HUD Quick-Open & Inspect Arena Bonus

- **HUD Quick-Open & Inspect Arena Bonus**: Clicking the **Sprite Coins** badge opens `Extended Shop (💎)` directly, shop cards show `In Garden ×N`, and Inspect HUD shows live Arena tier & Sprite Coin bonus.

## [v1.13.2] - Visual Extended Pokédex Shop (`0 KB` VSIX Overhead)

- **Visual Extended Pokédex Shop**: In-webview `Extended Shop (💎)` modal with search, filters, lazy-loaded PMDCollab sprite previews, and 1-click unlock/summon.
- **`⭐ Extras` Category & Upgraded Arena Tier Table**: Unlocked extended species appear under `⭐ Extras` for free re-summoning, alongside rebalanced Arena Charge thresholds and Sprite Coin rewards.

## [v1.13.1] - Zero-Loss LAN P2P Sprite Coins & Receipts

- **Zero-Loss LAN P2P Sprite Coins & Receipts**: `sendRaidToPeer()` prioritizes direct `/raid` HTTP delivery even when LAN Hub (`47835`) is active, with `trainerId`-indexed Hub outcomes and `raidId` idempotency.

## [v1.13.0] - Deterministic Synced Arena Duels & Full-World Navigation

- **Deterministic Synced Arena Duels**: Shared `raidId` RNG seed (`createSeededRng`) so attacker and defender witness identical rounds, weather, winner, and visual choreography.
- **Full-World Farm Navigation**: `Game.worldSize` & Binary Min-Heap `O(log N)` A* pathfinding, free movement through vegetation, and `85%` Epic Shiny Legendary roaming wild encounters (`1.5%` Prismatic / `0.65%` Master / `0.2%` Poké capture odds).

## [v1.11.0] - 2x Scale2x HD Atlases, Prismatic Ball & Zen Controls

- **`2x` Scale2x HD Atlases (`decoration_hd.png` & `plants_hd.png`)**: Crisp `2x` pixel-art sprites for decorations and plants with zero-loss legacy migration.
- **Zen & Productivity Controls**: Opt-in `wpokemon.enableEggs`, `wpokemon.enableSparkles`, `wpokemon.enableAmbientCritters`, `wpokemon.deepWorkLock`, `Shift + Drag` 2D Area Brush, and PNG Garden Snapshot export.

## [v1.9.0 - v1.10.1] - Namespace Isolation, Native Auto-Start & Zen Settings

- **Native Arena Auto-Start & Auto-Download (`v1.9.3`)**: Added `nativeArenaAutoStart` / `nativeArenaAutoDownload` and rebuilt `arena-native` v1.9.3 binaries for Linux and Windows.
- **`wpokemon` Namespace Isolation (`v1.9.6`)**: Isolated configuration and storage under `wpokemon.*`, raised `maxPokemon` cap to `100`, and added `enableEggs`, `enableAmbientCritters`, and `enableSparkles` settings (`v1.10.0–v1.10.1`).

## [v1.8.2] - Living Farm & Anime FX (`FarmFX` + Go Ebitengine 60 FPS Overlay)

- **Living Farm Canvas 2D Engine (`media/core/farm-fx.js`)** - Added swaying grass tufts, wildflowers, daytime butterflies & nighttime fireflies, falling breeze leaves, rain puddles, cloud shadows, dawn/dusk mist, pet footprints, landing dust, passive elemental sparks, house chimney smoke & warm night windows, lamp radial halos, and harvest-ready plant sparkles.
- **Anime Farm Duel FX** - Added Pokéball entry, Protect shield on dodge, contextual battle bubbles, and arcing gold coins to the winner in `startFarmFallbackDuel`.
- **Pure Go + Ebitengine Native Arena (`arena-native/`)** - Upgraded to a single-file 60 FPS transparent, click-through, non-focus-stealing desktop overlay with 30% center / 70% random spawn, Pac-Man curved routing, `flipX` facing, elemental beams/Ultimates, and X11/Win32 focus preservation.

## [v1.8.1] - Live Native Arena Indicator in Farm HUD

- **Native Arena Status Pill (`🟢 Native` / `🌿 Farm`)** - Added a compact status indicator in the garden HUD showing whether duels are routed to the Native Arena binary (`127.0.0.1:47840`) or running inside the Farm fallback, with one-click setup when offline.

## [v1.8.0] - Non-Intrusive Terminal, Native Arena Binary, Minimalist HUD & 18-Type Combat

- **Zero Terminal Interruption** - Removed the bottom `pokemon-pets-panel` view and `revealArenaPanel()` focus steals so duels never switch away from your active Terminal.
- **Smart Duel Routing (`arena-bridge.ts` + `arena-native/`)** - Dispatches duels to the standalone Go Native Arena binary (`127.0.0.1:47840`, Linux & Windows) when active, and seamlessly falls back to fighting inside the sidebar farm (`startFarmFallbackDuel`) when offline.
- **Minimalist Hover / Left-Click / Right-Click UX** - 1-second hover info pill, instant hearts + dynamic mood on left-click, and an icon-only right-click menu (`🏠`, `★`, `⚔`, `⚾`) unifying Leader & Raider; `Talk`, `Rename`, and `Spar` are hidden by default and configurable in Settings.
- **Elemental Houses & Visual Polish** - Houses auto-tint their roofs by resident Pokémon type, glow and emit smoke when occupied (`60s` daytime rest or full-night stay), and support `🚪 Call Out / Call Home`. Added level-based sprite scaling and evolution particle bursts.
- **18-Type Chart, Signature Moves & Daily AI Focus Buff** - Full 18-type matrix with scaled immunities (`0.35x`), species signature moves (`Blast Burn`, `Volt Tackle`, `Shadow Ball`), 1:1 round HP choreography, and capped daily `+150$` / `+10% HP` AI CLI Focus Buff without unbounded XP inflation.

## [v1.7.2] - Passive Arena Combat Upgrades & 100-Battle QA Protocol

- **Passive Coding Streak Buff (`+10% HP`)** - Developers with an active daily coding streak (`currentStreak > 0`) automatically grant their Pokémon a `+10% HP` arena boost and golden flow aura with zero manual interaction.
- **Automatic Arena Weather & Elemental Multipliers** - Duels roll random arena weather (`clear`, `rain`, `sun`, `storm`) with subtle arena particles and `+10%` passive damage for matching types.
- **Automatic Ultimates, Crits, Dodges & Streak Crown** - Below `35% HP`, fighters automatically unleash a signature elemental Ultimate (`Inferno`, `Hydro Pump`, `Thunderbolt`, `Solar Beam`, etc.); crits (`CRIT!`), dodges (`💨 Dodged!`), effectiveness callouts, and `👑` streak crowns (3+ consecutive wins) render automatically.
- **Underdog Coin Bonus** - Lower-power winners automatically earn `+150$` or `+250$` bonus coins on top of the `500$` base wager.

## [v1.7.1] - Terminal Battle Arena Stage, 500-Coin Wagers & Multi-Instance Polish

- **500-Coin Battle Wagers** - Winning a Terminal Arena duel (attacking or defending) awards **`+500$` Gold** while the defeated trainer loses **`-500$`** (clamped at `0`), with live `🏆 +500$!` / `💸 -500$` callouts.
- **Battle Arena Stage & Floor Alignment** - Added a pixel-art Battle Arena pitch (gradient sky, grass turf, center circle, and divider) in `terminal-arena` mode and aligned fighter coordinates directly to `Game.canvasBuffer` so Pokémon stand squarely on the arena floor.
- **Continuous Elemental Combat Choreography** - Arena duels now execute lively combat exchanges every ~`1.2–2.2s` (dashes, elemental projectiles, impact particles, and smooth HP bar drops) with configurable `pokemon-pets.arenaBattleDurationSeconds` (default `20s`).
- **Clean Departure Flags & Zero-Duplicate Return** - Both attacking and defending gardens display only the `RaidFlagObject` while their Pokémon is away fighting in the Arena, and return cleanly without duplicating pets (`bottomView` `init` no longer triggers duplicate `initGame()` spawns).
- **Exact Form Sprite Resolution (`findPokemonForm`)** - Arena battles and idle leaders resolve exact evolved form sprites (e.g., `Pikachu` always renders as `Pikachu` rather than base-form `Pichu`).
- **Host-First LAN Hub & Orphaned Lock Recovery** - `LanP2PService` probes Docker/host gateways first for cross-container discovery, `SaveLock` reclaims orphaned same-PID locks after container/tab reloads, and `#sessionNotice` is now a compact non-blocking status pill.

## [v1.7.0] - Office LAN P2P Raids (Zero Cloud Quota)

- **LAN P2P Multiplayer (`LanP2PService`)** - Zero-server UDP multicast discovery (`239.255.77.77:47821`) and direct HTTP raid transport across ephemeral local ports, allowing multiple VS Code windows (even on the same machine/IP) to discover and raid each other in real time with `0` Cloudflare quota usage.
- **Sync Backend Selector (`pokemon-pets.syncBackend`)** - Defaults to `'lan'` (Cloudflare disabled by default); supports `'lan'`, `'cloudflare'`, or `'off'`.
- **Direct Teammate Raid Buttons** - Office LAN Raids modal displays active LAN peers (`ip:port`) with one-click `⚔ Raid <Name> (:<port>)` actions.

## [v1.6.2] - Terminal Battle Arena

- **Terminal Battle Arena (`pokemon-pets-panel`)** - Clean bottom-panel view styled after `vscode-pokemon` (editor background, idle leader stroll, and automatic 2-minute elemental duels with queued `pendingArenaMessage` delivery).

## [v1.6.1] - 2-Minute Elemental Raids, Raid Flags & Targeted Attacks

- **Raid Departure Flags (`RaidFlagObject`)** - Leaving for a raid plants an animated crimson/gold flag at the Pokémon's spot until it returns with rewards.
- **2-Minute Elemental Combat & Visitor Cleanup** - Stretches raid duels across 120s with live HP bars, elemental projectiles, `spriteSize` fix, and guaranteed `raidExpiresAtMs` visitor cleanup.
- **Silent Cloud Sync & Target Selection** - Prevents background polling from reopening the Team Sync modal and adds explicit `targetId` raid dispatch.

## [v1.6.0] - Elemental Combat, Flow Mode, Night Rest, Flying & l10n

- **Elemental Combat & PokéAPI** - Multi-turn elemental type chart (`src/elemental.ts`), XP leveling on raids, and cached PokéAPI type badges in `#petInspectHud`.
- **Keystroke Flow Mode & Glowing Clock HUD** - Sliding-window `KeystrokeFlowTracker` (`⚡ FLOW` aura + bonus XP) and glowing digital clock + XP bar HUD.
- **Night House Rest Buff & Flying Navigation** - Houses grant `+4` stamina and `+15%` Well-Rested defensive power at night; flying species pass over low fences and water.
- **ES/EN Localization & Keybindings** - Added `@vscode/l10n` bundles (`en` / `es`), species chat cries, and `wPokemon: Configure Keybindings`.

## [v1.5.1 - v1.5.3] - Zero-Config Identity, Skills & Author Metadata

- **Zero-Config Team Identity** - Auto-derives `workerUrl`, `trainerId` (`<user>@<host6>`), `trainerName`, and `token` so Team Sync only asks for the group name.
- **Agent Knowledge Base & Author Update** - Added `AGENTS.md` and 13 skills under `.agents/skills/`, and updated `README.md` / `package.json` with Wisrovi Rodriguez (`@wisrovi`) metadata.

## [v1.5.0] - Stability & Performance

### New Features

- **Achievements & badges** - Earn 54 gym badges from Kanto through Kalos, with progress tracking and gold rewards.
- **Daily reward calendar** - Claim daily gold and items from the new Badges menu.
- **Pokémon playdates** - Pokémon occasionally play together and gain friendship.
- **Pokémon gift codes** - Share individual Pokémon with friends without replacing a full save.
- **Settings Sync backup** - Restore your save on a new machine when VS Code Settings Sync is enabled.
- **Coding rewards** - Git commits now grant configurable gold rewards; push notifications name the Pokémon receiving candy.

### Bug Fixes

- **Save protection** - Loading errors no longer silently create a new game. Added local backups, recovery, and protection against conflicting saves from other windows.
- **Multiple windows** - Game control follows the focused VS Code window, with automatic save handoff instead of conflicting writes.
- **Quieter window switching** - Retry blocked focus-file access in the background without error popups; genuine save failures still warn.
- **Recovery reliability** - Recover abandoned locks, clean up failed lock attempts, and skip unreadable backups.
- **Shutdown safety** - Finish saving before handing over to another window, and ignore late actions while closing.
- **Rename safety** - Pending dialogs no longer rename the wrong Pokémon or crash after a pet is removed.
- **Safer imports & reloads** - Keep recovery copies before replacing or repairing saves, preserve legacy files, and report failed writes without claiming success.
- **Pokémon limits** - Lowering the maximum no longer deletes existing Pokémon or hides them from the game.
- **Git push rewards** - Rewards now require an actual push, and newly opened repositories are detected.
- **Shop purchases** - Closing Build Mode cancels unplaced purchases; the `+` button still completes placement.
- **Auto Feed & evolution** - Auto Feed can rescue pets before fainting, and interrupted evolutions no longer freeze sprites.
- **Wallet & plants** - Fixed stale gold balances, lost growth time, and mulch removal affecting the wrong plant.
- **Visual fixes** - Fixed wild Pokémon removal, lamp lighting, night overlays, overlapping rewards, and ball placement.

### Improvements

- **Performance** - Reduced canvas rendering work, shared sprite images, and optimized decoration clicks and Pokémon movement.
- **Background activity** - Coding rewards and game timers now work while the panel is collapsed.
- **Validation & security** - Improved save validation, restricted webview resources, and removed inline scripts.
- **Maintenance** - Removed build obfuscation and unused assets, migrated misspelled names, and added a dedicated output log.

## [v1.4.0] - Auto Harvest

### New Features
- **Togepi line** - Togepi → Togetic → Togekiss (Generation 2).
- **Shinx line** - Shinx → Luxio → Luxray (Generation 4).
- **Riolu line** - Riolu → Lucario (Generation 4).
- **Auto harvest** - When Auto Feed is enabled, ripe plants are now harvested automatically after five minutes, leaving a grace period for manual harvesting.
- **Everstone** - A new held item that prevents a Pokémon from evolving while equipped. It remains in the held slot until manually removed and returned to the backpack.
- **Menu scale setting** - In-game menus can now be displayed at Small, Default, or Large scale independently of the Pokémon size. The existing menu size remains the default.
- **Ground Tiles** - Added a free Item Shop category with 15-piece Pond, Sand Path, and Dirt Path sets, including four inner corners and two matching plant details per style. Tiles display three per shop row and always render beneath Pokémon, plants, and ordinary decorations.
- **Programming-language banners** - Added four new banners Python, PHP, TypeScript, and SQL to the Item Shop's Special category.
- **Recent build shortcuts** - Build Mode now has three slots that remember the most recently purchased placeable items for quick repeat placement. Slots start empty and update after a decoration, ground tile, or seed is placed.

### Improvements
- **Shared harvest logic** - Manual and automatic harvesting now use the same validated backend flow, including repeatable crops and Damp/Gooey Mulch effects.
- **Held-item save imports** - Imported saves now preserve valid held stones, including Everstone.
- **Quick shop button** - Build Mode now has a `+` button between Sell and Close. It finalizes the current placement and reopens the last visited shop page for faster repeated placement.
- **Sprite-only tile cards** - Ground Tiles now display without long names or price text, keeping the three-column shop compact while retaining identifying tooltips.

### Bug Fixes
- **Rapid evolution sprites** - Consecutive evolutions now animate in sequence, preventing the in-game sprite from getting stuck one form behind the Pokédex when candies are fed quickly.
- **Responsive wallet bar** - The money, Pokédex, Backpack, and candy controls now remain visible and centered when the extension sidebar is very narrow.
- **Responsive menu controls** - Pokédex feeding and Backpack selling buttons now wrap instead of disappearing, while Item Shop cards share rows evenly and switch to one card per row when space is limited.

## [v1.3.0] - New Pokémon Across Generations

### New Features
- **Gastly line** - Gastly → Haunter → Gengar (Generation 1).
- **Generation 2 starters** - Chikorita → Bayleef → Meganium, Cyndaquil → Quilava → Typhlosion, Totodile → Croconaw → Feraligatr.
- **Generation 3 starters** - Treecko → Grovyle → Sceptile, Torchic → Combusken → Blaziken, Mudkip → Marshtomp → Swampert.
- **Generation 4 starters** - Turtwig → Grotle → Torterra, Chimchar → Monferno → Infernape, Piplup → Prinplup → Empoleon.
- **Generation 5 starters** - Snivy → Servine → Serperior, Tepig → Pignite → Emboar, Oshawott → Dewott → Samurott.
- **Zorua line** - Zorua → Zoroark, plus Hisuian variant (Zorua → Zoroark Hisuian).
- **Configurable max Pokémon** - New `pokemon-pets.maxPokemon` setting lets you choose how many Pokémon you can have at once (1–12, default 6).
- **Wild Gastly & Haunter** - Gastly and Haunter now appear as night-only wild Pokémon.
- **Razz Berry & Maranga Berry** - Two new berries with matching seeds and plantable crops. Razz Berry restores HP + stamina; Maranga Berry is a stamina-focused berry with a single-harvest plant.

### Improvements
- **Save import hardened** - Friendship, HP, stamina, inventory, telemetry, and decoration data are now fully validated on import.
- **Money upper bound** - Gold is now capped at 999,999,999 to prevent overflow.
- **Plant/decoration validation** - `move_plant` and `remove_plant` message handlers now validate input types.


## [v1.2.0] - Quick Access, Held Items & More

### New Features
- **Quick Access decorations** - 8 free shortcut objects that trigger actions when clicked (Pokédex, throw Pokéball, Item Shop, Backpack, Build Mode).
- **Held item slot** - Pokémon can now hold an item in a dedicated slot.
- **Coding activity rewards** - Earn gold from file saves and git pushes.
- **More decoration plants** - Additional decor plant varieties in the shop.

### Improvements
- **Item Shop layout** - Store categories and items now display in a 2-column grid with larger icons, showing the image above the name and price.
- **Species lookup optimized** - `findSpecies` changed from O(n) scan to O(1) map lookup.

### Removed
- **Plant wilting** - Ripe plants no longer wilt; they stay harvestable forever. Stable Mulch has been removed from the shop (no longer needed).

### Bug Fixes
- **Eevee lateral evolution** - Fixed stone-based evolutions incorrectly triggering on already-evolved Eeveelutions.
- **Quick Access click** - Fixed menus opened by quick-access decorations being immediately closed by the mouse-up handler.
- **Decoration sprites** - Fixed incorrect sprite offsets for some decorations.
- **Held slot sprite** - Fixed the held-item slot sprite rendering.

## [v1.1.0] - Plants, Mulch & Quality of Life

### New Features
- **Mulch system** - 4 mulch types that modify plant behavior: Growth Mulch (−25% growth time for 1 hour), Damp Mulch (+1 harvest yield), Stable Mulch (×2 harvest window, single-harvest only), Gooey Mulch (+1 regrow cycle, single-harvest only). All mulch is consumed after one use/harvest.
- **Friendship display** - Pokédex now shows a friendship tier message (Dislikes Trainer → Perfect Bond) next to each Pokémon's level.
- **Rename Pokémon** - Accessible from the actions menu or via command palette (`Pokemon Pets: Rename Pokémon`).
- **Seed placement preview** - When placing a seed, a 40% opacity ghost preview of the grown plant is shown to help with positioning.
- **Super Potion & Hyper Potion** - Two new healing consumables available in the shop.
- **Pokédex feed buttons** - Feed Candy and Food directly from each Pokémon's Pokédex entry.

### Improvements
- **Plant deferred purchase** - Seeds are paid for on placement, not on click, so cancelling doesn't cost gold.
- **Decoration deferred purchase** - Same deferred-buy logic for decoration items.
- **Build mode buttons** - Moved to bottom-left for better visibility.
- **Sell consumable UI** - Backpack now refreshes correctly after selling items.

### Bug Fixes
- **Money clamping bug** - Fixed a cap that limited single-transaction money changes, causing large sales to silently lose gold.
- **Consumable price sync** - Aligned frontend and backend prices so all items can be purchased correctly.
- **Plant price fix** - Corrected Oran Berry Seed price.

## [v1.0.0] - Official Release

### New Features
- **HP & Stamina system** - Each Pokémon now has HP and Stamina stats that scale with level. Stamina drains over time, and HP drains when stamina reaches zero. Pokémon that faint from exhaustion will leave.
- **Auto Feed** - Toggle automatic feeding for pets at low HP/stamina using your cheapest available food and potions.
- **Pokédex** - View all your summoned Pokémon with their name, level, HP bar, and Stamina bar.
- **Seeds & Plants** - Buy seeds from the store, plant them in your world, and harvest berries when they mature through 3 growth phases.
- **Food & Potions** - Oran Berry (+10 HP, +15 STA) and Potion (+20 HP) consumables to keep your Pokémon healthy.
- **Harvest system** - Click ripe plants to collect fruits that go straight into your backpack.
- **Wild Pokémon catch reward** - Catching wild Pokémon now shows the gold reward on screen.

### Improvements
- **Performance: GPU-accelerated rendering** - Double-buffer canvas no longer forces software rendering, enabling hardware acceleration.
- **Performance: Zero-allocation animation loop** - Animation frames no longer create temporary Vec2 objects every tick.
- **Performance: Cached cursor position** - Scaled cursor position is computed once on mouse move instead of allocating 2 Vec2 objects per access.
- **Performance: Cached DOM lookups** - Night overlay and lamp glow elements are cached at load time instead of queried every frame.
- **Performance: Resize event listener** - Window resize detection uses an event listener instead of polling every game tick.
- **Store menu fix** - Fixed a syntax error in decoration presets that prevented the store (and most webview functionality) from working.

## [v0.9.3]

### New Features
- **Consumables & Backpack system** - 10 consumable items (Candy + 9 Evolution Stones) with a backpack UI and consumable shop section.
- **Eevee & branching evolutions** - Eevee with all 8 stone-based evolutions (Flareon, Vaporeon, Jolteon, Leafeon, Glaceon, Espeon, Umbreon, Sylveon).
- **Item-gated evolution** - Pokémon can evolve using specific evolution stones (e.g. Charizard via Fire Stone).
- **Day/Night cycle** - Time-based tinting and wild Pokémon selection.
- **Daily coding streaks** - Streak rewards with gold bonuses for consecutive days.
- **Import / Export saves** - Copy save data to clipboard or import from clipboard.
- **Local telemetry & stats** - Opt-in local stats tracking (nothing sent externally).
- **Top bar** - Persistent top bar showing gold and candy count, with toggle button.
- **8-direction movement** - Pokémon move in all 8 directions with matching animations.

### Improvements
- **Debounced save writes** - Multiple rapid changes coalesce into a single disk write instead of blocking the extension host.
- **Decoration drag optimized** - Position is saved once on drop instead of every frame.
- **Configuration listener disposal** - Fixed a minor memory leak on config change listener.
- **Cleaner evolution code** - Deduplicated candy/item evolution handling.
- **Hidden scrollbars** - Menu scrollbars are now invisible for a cleaner look.
- **Backpack item icons** - Consumables in the backpack now show their sprite icons.

## [v0.9.0]

- Initial release (Beta)

