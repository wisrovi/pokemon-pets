# wPokemon

<div align="center">

**Not a game—a 100% passive developer productivity & code-quality extension.** Designed to **boost your coding productivity, Flow consistency, and engineering quality** without distracting you: while you write clean code, hit `pylint >= 9.3`, pass `> 80%` Docker test coverage, pass `pre-commit`, and refactor cleanly (`<= 200` lines), your **PixiJS WebGL2 2.5D garden**, **Arena Charge**, and **60 FPS transparent desktop battles** advance automatically in the background—without lifting a finger. The Native Arena binary **auto-downloads and auto-starts in the background** on supported local desktops (`nativeArenaAutoStart: true`), with office-safe **Stealth-First Mode** (5-click progressive reveal), zero-setup **Office LAN P2P**, and optional **Cloudflare Workers + D1** sync.

🌐 **Product Website:** [wpokemon.wisrovi.dev](https://wpokemon.wisrovi.dev/) · 📦 **Marketplace:** [wpipe.wpokemon](https://marketplace.visualstudio.com/items?itemName=wpipe.wpokemon) · 🐍 **FastMCP PyPI:** [`pip install wpokemon`](https://pypi.org/project/wpokemon/) · 🎬 **Narrated Videos:** [English MP4](https://wpokemon.wisrovi.dev/media/wpokemon-short-en.mp4) · [Español MP4](https://wpokemon.wisrovi.dev/media/wpokemon-short-es.mp4)

### 100% Passive Productivity Loop (Zero Distraction)

<p align="center">
  <img src="https://raw.githubusercontent.com/wisrovi/pokemon-pets/main/docs/media/productivity-hero.gif" alt="wPokemon 100% Passive Developer Productivity Demo" width="680" />
</p>

### PixiJS WebGL2 2.5D Garden (Day, Night & Dynamic Lighting)

<p align="center">
  <img src="https://raw.githubusercontent.com/wisrovi/pokemon-pets/main/extension/media/garden-webgl2-demo.gif" alt="wPokemon PixiJS WebGL2 2.5D Garden Demo" width="680" />
</p>

| Daytime Parallax, GLSL Pond & Cobblestone Paths | Nighttime Additive Lighting, Stars & PokéGear HUD |
| :---: | :---: |
| <img src="https://raw.githubusercontent.com/wisrovi/pokemon-pets/main/extension/media/garden-day.png" alt="wPokemon Daytime WebGL2 Garden" width="420" /> | <img src="https://raw.githubusercontent.com/wisrovi/pokemon-pets/main/extension/media/garden-night.png" alt="wPokemon Nighttime Dynamic Lighting" width="420" /> |

### Live Desktop Battle Arena (60 FPS · Zero Focus Steal)

<p align="center">
  <img src="https://raw.githubusercontent.com/wisrovi/pokemon-pets/main/extension/media/arena-battle-demo.gif" alt="wPokemon Live Desktop Battle Arena" width="680" />
</p>

*Real-time anime-style elemental duels (`10s–20s` configurable) float transparently over your desktop without interrupting your coding or terminal. Battles spawn ultra-stealthy (`0.15` opacity, `0.50` scale) so they never distract you; click any Pokémon up to 5 times to progressively reveal it to full visibility (`1.0`), click `x Hide` or press `Ctrl+Alt+H` to dismiss instantly, or battle right inside your garden when the native binary isn't installed.*

### Feature Walkthroughs

| Stealth Mode &amp; Zero Focus Steal | Passive Arena Charge &amp; AI Token Milestones |
| :---: | :---: |
| <img src="https://raw.githubusercontent.com/wisrovi/pokemon-pets/main/extension/media/stealth-mode-demo.gif" alt="Stealth Mode Demo" width="420" /> | <img src="https://raw.githubusercontent.com/wisrovi/pokemon-pets/main/extension/media/ai-milestones-demo.gif" alt="AI Token & Commit Milestones Demo" width="420" /> |

| Build Mode, Wheel Zoom &amp; Cinema Mode (`C`) | Day-to-Night Lighting &amp; Weather |
| :---: | :---: |
| <img src="https://raw.githubusercontent.com/wisrovi/pokemon-pets/main/extension/media/build-mode-zoom-demo.gif" alt="Build Mode & Zoom Demo" width="420" /> | <img src="https://raw.githubusercontent.com/wisrovi/pokemon-pets/main/extension/media/day-night-water-demo.gif" alt="Day to Night Weather Demo" width="420" /> |

| Zero-Setup Office LAN P2P Raids | Zero-Loss Legacy Farm Migration |
| :---: | :---: |
| <img src="https://raw.githubusercontent.com/wisrovi/pokemon-pets/main/extension/media/lan-p2p-raids-demo.gif" alt="LAN P2P Raids Demo" width="420" /> | <img src="https://raw.githubusercontent.com/wisrovi/pokemon-pets/main/extension/media/legacy-migration-demo.gif" alt="Legacy Farm Auto-Migration Demo" width="420" /> |

</div>

## Why Install wPokemon with Your Team?

- **100% Passive Progression (Advance Without Lifting a Finger)**: Every file save, clean refactor (`<= 200` lines, zero lint suppressions), `pylint >= 9.3`, Docker test run with `> 80%` coverage, `pre-commit` pass, and Conventional Commit (`+25%` bonus) automatically earns **Arena Charge, Gold, XP, and Sprite Coins**—an added positive stimulus rewarding real engineering quality without taking you out of your editor.
- **Passive Arena Charge & AI Agent Milestones (`+1%` Crit)**: Coding Flow minutes, WPipe quality gates, passing tests, and **50,000 estimated local AI agent tokens** (`autoDuelAiTokensThreshold` from Claude Code, Codex, or Gemini CLI) passively charge your Arena and grant **`+1%` Arena Crit chance** (up to `aiCritBonusCapPct`, default `10%`).
- **Zero-Setup Office LAN Raids (`500$` Wagers)**: Enter a shared Group Name in **Team Sync & Raids** and your VS Code instances automatically discover teammates on the same LAN or Docker host. **Important:** for LAN duels to work, **more than one computer (or VS Code instance) must be connected on the same local network** with the same Group Name; otherwise there will be no opponent to battle. Send your **`★` Leader** out (leaving an animated raid flag in your garden), watch the **live elemental duel** (`10s–20s` configurable via `arenaBattleMinSeconds` / `arenaBattleMaxSeconds`) in the **Native Desktop Arena** (or inside your Farm), and bring your Pokémon home with **`+500$` Gold & XP**!
- **Office-Friendly Stealth-First Mode (5-Click Progressive Reveal)**: Duels start ultra-discreetly (`0.50` scale, `0.15` opacity, minimal HUD) so you never have to stop coding to hide them. Click any fighting Pokémon 1–5 times to progressively reveal it up to full size (`1.0` scale, `1.0` opacity; a 6th click returns to `0.15` stealth), or hide immediately with the panic corner, VS Code's **`Ocultar Duelo`** status button, or `Ctrl+Alt+H`.
- **Background Auto-Start on Boot (`wpokemon-arena`)**: Run the standalone Go binary in the background automatically on every login via `systemd --user` on Linux or Task Scheduler on Windows (port `47840`, verified via `curl http://127.0.0.1:47840/health`) — see [`arena-native/README.md`](../arena-native/README.md#auto-start-on-boot-background-daemon).
- **Stay in Flow & Anti-Burnout**: Designed for real workdays—autonomous auto-feeding, automatic toast suppression during `⚡ FLOW` keystroke streaks, ambient weather synced to your workspace quality gates, and an automatic `rested` defender buff when you take a real 5–10 min break after `>= 60` min of Flow.
- **Seamless Migration from `Anasfiguigui.pokemon-pets`**: On a fresh install, wPokemon automatically detects your existing `anasfiguigui.pokemon-pets` `globalStorage` (`save.json` / `pets.json`) and migrates your farm, coins, Pokémon, plants, and decorations (plus all `pokemon-pets.*` settings), or use `wPokemon: Import Farm from Pokemon-Pets (Anasfiguigui)` anytime.

## Key Technologies and Libraries
- **TypeScript & VS Code Extension API** (WebviewViewProvider, SecretStorage, Workspace Configuration, Task & Diagnostics coding rewards)
- **Go 1.22 & Ebitengine v2** (`arena-native` standalone binary: 60 FPS transparent click-through desktop overlay with X11/Win32 non-focus-stealing guards)
- **PixiJS v8 (WebGL2) & HTML5 Canvas 2D Game Engine + FarmFX** (GPU-accelerated parallax sky, GLSL water ripple shader, dynamic nocturnal additive lighting, ground shadows, smooth wheel zoom, Cinema Mode `C`, A* / obstacle-aware navigation, ambient weather/pet emotes, and automatic Canvas 2D fallback)
- **Cloudflare Workers & Cloudflare D1** (optional serverless team sync, ETag `304` caching, SHA-256 token auth, Raider battles, Weekly Auto-Raid Boss, Cloud Save, and daily tournaments)
- **Webpack** (production bundle for the extension host)
- **Vitest & Docker** (`./run_tests_docker.sh` isolated unit test runner)

## Author, Community & Feedback

Maintained and evolved by **Wisrovi Rodriguez** ([`@wisrovi`](https://github.com/wisrovi)) — *AI Leader & Solutions Architect at eCaptureDtech* (Badajoz, Extremadura, Spain).

For bug reports, feature requests, or contributions, please use the official repository:
- **GitHub Repository & Issues:** [github.com/wisrovi/pokemon-pets](https://github.com/wisrovi/pokemon-pets/issues)
- **Marketplace:** [wpipe.wpokemon](https://marketplace.visualstudio.com/items?itemName=wpipe.wpokemon)

## Features

- Add Pokémon pets with a full flow: `generation -> species -> form`.
- Pet moods and interactions (including candy and pokéball actions).
- Wild Pokémon spawn system with catch rewards.
- In-game store and decoration mode (move/sell/place decor).
- **Decoration Categories, Interactive Toys, Elemental Shrines, Greenhouse Pots, Custom Signposts, Auto-Tiling, Garden Layouts & Openable Fence Gates** - Ground Tiles (with automatic edge/corner auto-tiling for Ponds, Sand Paths, and Dirt Paths), Decor Plants, Lamps, Mid Misc, Small Misc (including interactive Food Bowl, Pet Cushion, Trampoline, `Greenhouse Pot` boosting nearby berry growth by 35%, `Garden Signpost` with editable custom notes, and Elemental Type Shrines for Fire, Water, Grass, and Electric that bless garden Pokémon on click), Fences (including click-to-open Fence Gates), Special banners, plus 3 Save/Load Garden Layout preset slots.
- **Ground Tiles** - Free 15-piece Pond, Sand Path, Dirt Path sets, plus horizontal/vertical Wooden Bridges for crossing water features. Each set includes matching plant details, and ground tiles render beneath Pokémon, plants, and ordinary decorations.
- **HP & Stamina** - Pokémon have health and stamina that drain over time; fainted Pokémon leave.
- **Auto Feed** - Automatically feeds low-health pets using your cheapest food and potions, and harvests ripe plants after a five-minute grace period.
- **Fullscreen Editor Tab Garden View** - Launch your Pokémon garden in a full-size VS Code editor tab (`Pokemon Pets: Open Garden in Editor Tab` or from the Actions menu) synced with your sidebar save.
- **Pokédex, Search Filters, Evolution Hints, Shiny Variants, XP Levels & Combat Stats** - Search/filter your Pokédex by name, nature, or `shiny`, and view real XP progress (`0–100 XP` per level), `ATK / DEF / SPD` combat stats, next evolution requirements (`candy`, `stone`, `friendship`, `time of day`), personality nature, `✨ Shiny` variants, HP/Stamina bars, and friendship tier.
- **Multi-Box PC Storage & Backpack Search** - Search items and stored Poké Balls in your Backpack, organized into paginated PC Boxes (6 Pokémon per box).
- **Rename Pokémon** - Give your Pokémon custom nicknames from the actions menu or command palette.
- **Seeds, Plants, Watering Can & Garden Weeds** - Buy seeds, plant them with a ghost preview, water growing plants with the Watering Can from Actions to boost growth, clear occasional garden weeds for `+10$`, and harvest berries when they mature.
  - Use Build Mode's `+` button to finalize the current placement and reopen the last visited shop page.
  - Build Mode keeps three session-based shortcut slots for quickly placing recently purchased decorations, ground tiles, or seeds again.
- **Mulch System** - Apply mulch to plants for bonuses. A colored dot appears below mulched plants so you always know which type is active:
  - 🟢 **Growth Mulch** - Reduces growth time by 25% for 1 hour. *(green dot)*
  - 🔵 **Damp Mulch** - Increases harvest yield by +1. Consumed after one harvest. *(blue dot)*
  - 🟠 **Stable Mulch** - Doubles the harvest window before a ripe plant wilts. Consumed after one harvest. *(orange dot)*
  - 🟣 **Gooey Mulch** - Grants 1 extra regrow cycle. Single-harvest plants only. *(purple dot)*
- **Consumables & Backpack** - Food, potions, candy, mulch, evolution stones, and Everstone with a backpack UI.
- **Everstone** - Equip it in a Pokémon's held-item slot to prevent evolution until you manually remove it.
- **Friendship** - Pokémon build friendship over time through feeding and catching; shown in the Pokédex.
- **Branching evolutions** - Eevee evolves into 8 forms via evolution stones.
- **Day/Night cycle, Seasons & Dynamic Weather** - Time-based visual tinting (with manual `Auto / Night / Day` override), nocturnal Pokémon activity & glowing fireflies at night, seasonal ambience (`Spring`, `Summer`, `Autumn`, `Winter`), and toggleable/auto-rotating weather effects (Clear, Rain, Snow, Cherry Blossoms).
- **Keyboard Shortcuts & Quick In-Webview Controls** - Press `B` (Build Mode), `P` (Pokédex), `I` (Backpack), `S` (Item Shop), `T` (Tournament), `M` (Actions Menu), `1–4` (Throw Ball / Capture Ball / Watering Can / Candy), `?` / `H` (Help), and `Esc` (Close/Cancel).
- **Trainer Card & Productivity Summary** - Open **Trainer Card** from the Actions menu to view your Trainer Rank (`Novice Trainer` to `Pokémon Champion`), daily streak, garden & PC Box team counts, houses built, coding activity (`saves`, `commits`, `pushes`), total Gold earned, and playtime.
- **Coding Activity Rewards** - Earn gold and friendship by coding. File saves, Git commits (with a `+25%` Gold & `+1 ♥` bonus for Conventional Commits / bracketed tags), Git branch switches (`+15$`), Git pushes, successful VS Code build/test tasks (`+25$`), and fixing all workspace errors (`+10$`) grant rewards. Per-file, branch, and task cooldowns prevent abuse. All multipliers are configurable in settings.
- **Pomodoro Focus Companion** - Start a 25-minute Focus Timer from Actions; completing a session rewards `+50$`, `+1 Rare Candy`, and `+10` friendship to all your Pokémon.
- **Achievements & Badges** - 54 gym badges to earn, each tied to an achievement, from "feed your first candy" to "own all 8 Eevee evolutions". Locked badges show live progress bars; unlocking grants gold. Open **Badges** from the Actions menu.
- **Daily Reward Calendar** - A monthly login calendar in the Badges menu: claim today's reward (gold, potions, candy, stones) each day you open VS Code. Miss a day and it stays missed - a full month earns a special badge. Resets every month.
- **Pet Playdates, Daycare Eggs & Everstone Nature Inheritance** - Pokémon occasionally walk up to each other and play, reacting with matching emotes and earning friendship. High-friendship playdates can discover a Pokémon Egg (or buy a Mystery Egg in Actions), which hatches with a `+50 XP` & `120+ Friendship` hatch bonus and inherits the `nature` of any Everstone holder in the garden.
- **Pokémon gift codes** - Share a single Pokémon with a friend: export a gift code to the clipboard, and they import it with one command.
- **Settings Sync backup** - Your save is backed up through VS Code Settings Sync, so your Pokémon follow you to new machines automatically.
- **Optional 8-bit Web Audio SFX & Lo-Fi Ambient Music** - Toggleable zero-asset retro chiptune sound effects (capture, petting, rewards, evolutions) and gentle Lo-Fi 8-bit ambient background music synthesized via Web Audio API from Actions.
- **Canvas Particle Effects** - Lightweight pixel-art particles for hearts (feeding/petting), sparkles (captures/evolutions), `Zzz` (sleeping), and water splashes (swimming).
- **8-direction movement & A* Pathfinding** - Pokémon walk in all directions with matching sprites, respect solid walls/fences/houses, and automatically route around water ponds using A* pathfinding (while Water-type Pokémon can swim inside ponds with animated water ripples).
- **Poké Ball Capture, Tiers, Floor Persistence & Storage** - Choose between Poké Ball, Great Ball, Ultra Ball, and Master Ball tiers (higher tiers grant bonus friendship and Shiny odds on wild catches). Capture any pet or wild Pokémon to leave its Poké Ball on the garden floor, then click it to summon or pick it up into Backpack storage.
- **Drag & Drop Evolution Stones, Everstone & Utility Held Items** - Drag evolution stones, an Everstone, or utility held items (`Soothe Bell` for +50% Friendship, `Leftovers` for post-battle HP regen, `Lucky Egg` for +50% XP, `Amulet Coin` for 2x battle Gold) from the Pokédex item tray or Backpack directly onto a Pokémon to evolve or equip it, and remove held items anytime.
- **Daily Rotating Merchant (`Daily Deals -30%`)** - Browse 3 rotating discounted consumables each day in the Item Shop's Daily Deals section.
- **Pokémon Houses, Autonomous Building & Neighbor Visits** - Build pixel-art houses (`wood`, `stone`, `tent`) for your Pokémon and upgrade them from Lv.1 to Lv.3 (adding flower boxes, mailboxes, animated chimney smoke, and stronger HP/Stamina rest bonuses). Pets autonomously gather wood from plants/decor, carry logs to their construction sites, rest at home, and visit neighboring Pokémon houses (autonomous or invited) for mutual Friendship bonuses.
- **Interactive Pet Inspect HUD, Follow Leader (★), Friendly Sparring & Garden Tournament** - Click any Pokémon in the garden to pet it (`+friendship`), designate a **★ Pack Leader** so other Pokémon walk in formation behind it, start a friendly sparring match with animated elemental battle moves & projectiles (`Ember`, `Water Gun`, `Razor Leaf`, `Thunderbolt`, `Shadow Ball`, `Quick Attack`; `+15$` & `+25 XP`), rename it inline, capture it in a Poké Ball, manage its house, or remove its held stone. Enter the **Garden Tournament (NPC Trainer Cup)** from the Actions menu to pit a Pokémon's `ATK / DEF / SPD` stats against 3 NPC trainers for Gold, XP, and Friendship rewards.

<div align="center"> Maybe I went a little too far with the features 👀 </div>

## Extended Pokédex, Visual Shop & `⭐ Extras`

- **Visual Extended Shop (`Actions -> Extended Shop (💎)` or `wPokemon: Open Visual Extended Pokédex Shop`):** Browse **480+** extended Pokémon families with live search by name, filters by **Type**, **Rarity** (`Common: 25` · `Uncommon: 50` · `Rare: 100` · `Legendary: 200` Sprite Coins), **Generation**, and **Unlocked (`✅`)**, plus lazy-loaded PMDCollab sprite previews (`0 KB` added to the `.vsix`).
- **Unlock Once with Sprite Coins, Summon Anytime via `⭐ Extras`:** Purchasing an extended species deducts its **Sprite Coin** cost once and permanently unlocks it in your save. Clicking **`+` (Add Pokémon)** shows **`⭐ Extras`** at the top of the generation picker so you can re-summon any unlocked species with a custom nickname for free.
- **On-Demand Sprite Caching:** Full walking spritesheets are downloaded lazily into `globalStorageUri/sprites/` on first unlock or battle encounter and work offline afterwards.

## How Passive Arena Charge Works (`90–100` pts · ~15–25 min)

You **do not** need 200 commits to battle. Every coding and quality action passively fills your **Arena Charge** (`90` pts for 👑 Epic Shiny Legendary, `95` pts for Legendary/Shiny, `100` pts standard), launching a duel automatically every **15–25 minutes** of real work (with a 15-minute global cooldown):

| Coding / Quality Action | Arena Charge | Cooldown |
|---|---|---|
| **Flow coding streak** (`flow`) | **`+8`** | 55s |
| **Git commit** (`commit`) | **`+20`** | 5 min |
| **Git push** (`push`) | **`+15`** | 15 min |
| **VS Code build/test task** (`task`) | **`+25`** | 5 min |
| **Local AI agent milestone** (`ai`, Claude/Codex/Gemini) | **`+25`** | 60s |
| **Pre-commit pass** (`wpipe_precommit_pass`) | **`+25`** | 5 min |
| **Pylint `>= 9.3`** (`wpipe_lint_pass`) | **`+30`** | 5 min |
| **Clean refactor (`<= 200` lines)** (`wpipe_clean_refactor`) | **`+35`** | 60s |
| **Pytest `> 80%` coverage** (`wpipe_coverage_pass`) | **`+40`** | 5 min |

## Arena Rarity, Shiny & Epic Legendary Bonus Table

When your **`★` Leader** enters a passive Arena duel (or Weekly Boss raid), its rarity tier and `✨ Shiny` status grant combat and Sprite Coin bonuses:

| Leader Tier | Arena Power | Weekly Boss Damage | Extra Crit | Victory Sprite Coins | Defeat Consolation | Arena Charge Required |
|---|---|---|---|---|---|---|
| **`base`** *(Gen 1–8)* | `1.00x` | `1.00x` | `+0%` | **`+1` 💎** | `0` | `100` |
| **`common`** *(extended)* | `1.05x` | `1.05x` | `+0%` | **`+1` 💎** *(30% `+2`)* | `0` | `100` |
| **`uncommon`** | `1.15x` | `1.20x` | `+2%` | **`+2` 💎** *(25% `+3`)* | `0` | `100` |
| **`rare`** | `1.25x` | `1.40x` | `+5%` | **`+4` 💎** | **`+1` 💎** *(25%)* | `100` |
| **`legendary`** *(normal)* | `1.40x` | `1.80x` | `+10%` | **`+6` 💎** | **`+1` 💎** | `95` |
| **✨ `Shiny`** *(base/common/uncommon/rare)* | `+0.12x` extra | `+0.20x` extra | `+5%` extra | **`+2` 💎** extra | **`+1` 💎** *(50%)* | `-5` charge |
| **👑 `Epic Shiny Legendary`** | **`1.60x`** | **`2.25x`** | **`+15%`** | **`+8` 💎** | **`+2` 💎** | **`90`** |

## Wild Encounters & Capture Odds

- **Spawn Split:** **85%** chance for a roaming **Epic Shiny Legendary** (`Mewtwo`, `Rayquaza`, `Mew`, `Lugia`, `Ho-Oh`, `Dialga`, `Palkia`, `Giratina`, etc.) and **15%** for normal wild Pokémon (`Meowth` by day; `Meowth`, `Golbat`, `Gastly`, `Haunter` by night).
- **Direct Click:** Grants `60–100` Gold (`$`).
- **Capture Ball (`Action.CAPTURE_BALL`):**
  - **Normal Wild Pokémon:** **100%** guaranteed capture as its own species.
  - **Epic Shiny Legendary:** **`1.5%`** with **Prismatic Ball** (`25` Sprite Coins), **`0.65%`** with **Master Ball**, and **`0.2%`** with **Poké / Great / Ultra Ball**.

## Settings

- `wpokemon.background`: farm background theme
- `wpokemon.scale`: pet scale (`Small`, `Medium`, `Big`)
- `wpokemon.menuScale`: in-game menu scale (`Small`, `Default`, `Large`; default `Default`)
- `wpokemon.wild`: toggles wild Pokémon spawning (`true`)
- `wpokemon.maxPokemon`: maximum number of Pokémon you can have at once (`6` default, up to `100`)
- `wpokemon.dayNightCycle`: toggles the day/night visual tinting (`true`)
- `wpokemon.syncSaveBackup`: back up the save via VS Code Settings Sync (`true`)
- `wpokemon.syncBackend`: multiplayer sync transport (`"lan"` default for zero-quota Office LAN P2P, `"cloudflare"`, or `"off"`)
- `wpokemon.arenaBattleMinSeconds` / `wpokemon.arenaBattleMaxSeconds`: configurable duel duration (`10s–20s` default)
- `wpokemon.enableEggs` / `wpokemon.enableSparkles` / `wpokemon.deepWorkLock`: opt-in Zen & productivity controls
- `wpokemon.telemetry`: toggles local stats tracking
- `wpokemon.rewards.enabled`: toggles coding activity rewards (`true`)
- `wpokemon.rewards.saveGold`: gold earned per file save (`2`)
- `wpokemon.rewards.savesPerFriendship`: file saves needed for +1 friendship to a random pet (`10`)
- `wpokemon.rewards.saveCooldownSeconds`: per-file cooldown to prevent spam (`120`)
- `wpokemon.rewards.commitGold`: gold earned per Git commit (`100`, `0` disables)
- `wpokemon.rewards.pushGold`: gold earned per Git push (`200`)
- `wpokemon.rewards.pushCandy`: candy given to a random pet per Git push (`1`)
- `wpokemon.rewards.pushFriendship`: friendship added to all pets per Git push (`5`)

## Where to find it

Open the **Explorer** panel and look for **wPokemon**.

If it is not visible:

- `Ctrl+Shift+P` (Windows/Linux)
- `Cmd+Shift+P` (macOS)

Then run: **View: Focus on wPokemon View**.

## Key Technologies and Libraries

- **TypeScript & VS Code Extension API** (`@types/vscode`) - Extension host lifecycle, commands, configuration, webview messaging, and Settings Sync backup.
- **HTML5 Canvas 2D & Custom Pixel-Art Engine** (`media/core/`) - Double-buffered 20 FPS sprite rendering, pixel-perfect hit testing, A* grid pathfinding (`Navigation`), and procedural night lighting masks.
- **Webpack & Terser** (`webpack`, `terser-webpack-plugin`) - Production bundling of the extension host.
- **Vitest & ESLint** (`vitest`, `@typescript-eslint/*`) - Unit testing suite and static code analysis.

## Development

### Prerequisites

- [Node.js](https://nodejs.org/) v18+
- [VS Code](https://code.visualstudio.com/)

Press **F5** in VS Code to launch the Extension Development Host.

### Scripts

| Command                 | Description                    |
| ----------------------- | ------------------------------ |
| `npm run compile`       | Compile TypeScript             |
| `npm run watch`         | Watch & compile                |
| `npm run lint`          | Lint TypeScript source         |
| `npm test`              | Run Vitest unit tests          |
| `npm run test:coverage` | Run tests with coverage report |
| `npm run bundle`        | Bundle production build        |

### Running Tests & Coverage in Docker

Run the full syntax check, TypeScript build, ESLint, and Vitest suite inside an isolated Node 22 Docker container:

```bash
./run_tests_docker.sh
./run_tests_docker.sh --coverage
```

## Enjoying wPokemon?

If you like this extension, please share it with your team and consider leaving a ⭐⭐⭐⭐⭐ rating on the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=wpipe.wpokemon)!

You might also enjoy my other extensions under the **wpipe** publisher:

- **[WPipe Tools](https://marketplace.visualstudio.com/items?itemName=wpipe.wpipe-vscode)** - Productivity and pipeline tooling for VS Code.

## Running Unit Tests (Docker)

All unit tests run inside an isolated Docker container using **Vitest** (`./run_tests_docker.sh`):

```bash
./run_tests_docker.sh
```

## Resource Consumption

This extension is designed to be **lightweight** and won't slow down your editor:

| Resource | Details |
|---|---|
| **Package size** | ~3.58 MB (compressed VSIX) |
| **CPU** | 20 FPS game loop via `requestAnimationFrame`, only active when the panel is visible. VS Code automatically suspends hidden webviews. |
| **Memory** | Minimal - sprite sheets are shared, no persistent connections or file watchers. |
| **Background timers** | A single 60-second interval handles all periodic tasks (day/night, plant growth, stamina drain). No work is done when there are no pets or plants. |
| **Disk I/O** | Save file writes are debounced - only written when data actually changes, not on every tick. |

## Pokémon Gyms & Stealth Passive Gym PvP League (`v1.16.0`)

<p align="center">
  <img src="https://raw.githubusercontent.com/wisrovi/pokemon-pets/main/extension/media/gym-pvp-demo.gif" alt="wPokemon Stealth Passive Gym PvP League Demo" width="680" />
</p>

Build up to **2 Pokémon Gyms** (`500G` each, `250G` demolish refund), assign up to **3 defenders** (`Slot 1 → 2 → 3`), upgrade them (`Lv.2: 400G / +15% power`, `Lv.3: 800G / +30% power`), and drag/reposition them freely in **Build Mode**.

- **Offline NPC Defense**: Challenge NPC trainers (`25G × Level` gold, `12 × Level XP` per defender, `+50G` + Medal every 3 wins).
- **5× Slower Gym PvP Battery (`0.2×`)**: Armed Gyms (`>= 1` defender) charge passively alongside coding activity (in owner windows) and display a subtle pixel battery indicator at `100%`.
- **Manual Challenge + Optional Auto-Accept**: Click **`⚔ Retar Gym PvP`** when charged to challenge a ready LAN teammate, or enter a silent waiting queue (`⏳ Waiting...`) without losing battery until an opponent ACKs. Enable **`Auto-Accept at 100%`** to respond passively while coding; busy peers automatically reply `BUSY` so no screen is ever flooded.
- **3v3 Elemental Relay & Balanced Stakes**: Defenders battle in order (`1 → 2 → 3`) with elemental effectiveness and Gym level bonuses. Winners earn **2× Sprite Coins** (`2 / 4 / 6` by opponent Gym level, vaulted in **`wpokemon-wallet.json`**) + capped Gold loot (`10%`, `50G–250G`) + Prestige + Defense Medal; losers only yield capped Gold (never Sprite Coins) and gain `+5 XP` consolation.
- **IDE-Camouflage Stealth View & Native 60 FPS Binary**: Plays in a discrete bottom-right card (`opacity: 0.38`, `0.92` on hover, `Ctrl+Alt+H` instant hide) without stealing editor focus—and when the optional **Native Arena Binary** is active, upgrades desktop Arena battles to **60 FPS transparent overlays** with elemental VFX and HP bars.
- **Narrated Video**: [wPokemon v1.16.0 Gym & Native Arena Demo (MP4)](https://wpokemon.wisrovi.dev/media/wpokemon_v1_16_gym_marketing.mp4)

## What's New in `v2.1.0`

- **100% Transparent Living Boss & 12 `wpokemon.boss*` Settings**: Removed the Boss overlay background box and capsule circles; the Boss now patrols, turns, breathes, and pulses its aura directly over your desktop with configurable opacity, size (`32–128`), corner, species (`auto`/manual), name, speed, and HUD toggles.
- **Monday Weekly Boss Rotation & LAN P2P Sync**: A new weekly Boss rotates every Monday (00:00 UTC) across 12 Bosses and syncs HP & Last Hit across teammates on the same LAN.
- **Local QA & Pomodoro Boss Charge + Upstream-less Commit Tracking**: Local `pytest`, `pylint`, `pre-commit`, and Pomodoros directly charge `bossCharge`, and commits on local branches without a published `upstream` (even with `commitGold: 0`) now count reliably.
- **El Sendero X11 Anti-Flicker & Dawn Stone**: Tuned El Sendero to `24 TPS` without vsync to eliminate terminal flicker, and renamed `Ice Stone` to **Dawn Stone** (preserving `ice_stone` save compatibility).

## What's New in `v2.0.0`

- **3 Exclusive Combat Roles (`★` / `🛡` / `⚡`)**: Assign each Pokémon an exclusive role (`★` Gold Arena Leader, `🛡` Sky-Blue Gym Defender, or `⚡` Violet Boss Slayer Vanguard up to 3).
- **Boss Raid 2.0 & Purchasable `⚡ Boss Portal` (`5,000G`)**: Fuel your exclusive `⚡ Boss Charge` through verified QA gates (`docker_coverage_80`, `tdd_green`, `pylint_93`, `pre_commit_pass`, Pomodoro). Buy and place the `⚡ Boss Portal` (`Actions → ⚡ Build Boss Portal`) in your garden (movable & sellable in Build Mode) and track live status in the top-right micro-badge.
- **Encrypted `.wpk` Vault (`AES-256-GCM`)**: Export and restore authenticated `.wpk` backups (`wpokemon.exportWpkBackup` / `wpokemon.importWpkBackup`) with 128-bit GCM AuthTag tamper detection and anti-replay protection.
- **Weekly Productivity Report & Smart Pomodoro**: Run `wPokemon: Weekly Productivity Report & Card` to copy Markdown summaries or export SVG cards, and use `SmartPomodoroEngine` (`25/5` / `50/10` with Smart Break Trigger).
- **Desktop Edge Companion (`arena-native`) & Cursor Follow**: Run `wPokemon: Toggle Desktop Edge Companion (Native Binary)` to let your Leader walk discreetly along the bottom edge of your screen (`0.25` opacity, click-through, cursor-ghosting), and enjoy `wpokemon.followCursorMode` (`chase` / `ride`) inside the garden.

## FastMCP Server (`pip install wpokemon`)

wPokemon ships an official Python **FastMCP** server published on PyPI at **[pypi.org/project/wpokemon](https://pypi.org/project/wpokemon/)** so AI coding agents (Claude Desktop, Cursor, Windsurf, Antigravity) and CI pipelines can query your productivity metrics and record verified Boss Raid 2.0 QA gates:

```bash
pip install wpokemon
```

Add it to your MCP client configuration:

```json
{
  "mcpServers": {
    "wpokemon": {
      "command": "wpokemon",
      "args": [],
      "env": {
        "WPOKEMON_MCP_STATE_PATH": "~/.wpokemon-mcp-state.json"
      }
    }
  }
}
```

- **`get_productivity_status()`**: Returns Season Rank, Bug Hunter Streak, Arena/Gym/Boss charges, and weekly quality counters.
- **`record_quality_gate(gate, detail="")`**: Records `docker_coverage_80` (`+25`), `tdd_green` (`+25`), `pylint_93` (`+20`), or `pre_commit_pass` (`+20`) to charge Boss Raid 2.0.
- **`record_agent_activity(agent_name, action_type, tokens_used, detail)`**: Credits AI agent turns, edits, test passes, and commits automatically into Arena/Gym/Boss charges.
- **`get_pomodoro_summary()`**: Returns completed Pomodoro sessions, breaks respected, and active readiness.

## Boss Raid 2.0 — 100% Passive Quality-Driven Boss Battles

Boss Raid 2.0 is designed so you **never stop coding to fight**:

1. **Build the `⚡ Boss Portal` (`5,000G`)**: Purchase and place `Actions → ⚡ Build Boss Portal (5,000$)` in your garden (movable & sellable in Build Mode). Without the Portal, no Pokémon can deploy against the Boss.
2. **Assign Your `⚡ Boss Slayer` Vanguard (1–3 Pokémon)**: Open any Pokémon's menu and click `⚡` (`#petHudBossSlayerBtn`). Combat roles are strictly mutually exclusive (`★` Arena Leader, `🛡` Gym Defender, `⚡` Boss Slayer).
3. **Passive Quality-Only Charging (Zero Commit/Save Farming)**: Routine commits and file saves give **`0`** Boss Charge. Your Boss battery charges **only** from verified engineering quality & deep focus:
   - Docker test suite `> 80%` coverage: **`+25%`**
   - Clean TDD cycle / verified green tests: **`+25%`**
   - `pylint >= 9.3`: **`+20%`**
   - `pre-commit` pass: **`+20%`**
   - Completed Smart Pomodoro + respected break: **`+15%`**
4. **Live Regen, Overheal & Zero-Distraction Hover-to-Inspect**:
   - While a Boss fight is active, passing additional QA gates triggers **Quality Chain (`1.25×` / `1.5×` DMG)**, **Overheal Shield (`125%` Max HP)**, **Quality Shield (`-50%` Boss counter-pulse damage)**, and **Vanguard Relay** auto-swap.
   - Hover over the top-right **`⚡` micro-badge** to see your ready Slayers and inspect the Boss **resting (`zZz`) or fighting live** in an ultra-stealthy top-right native overlay (`wpokemon.bossOverlayOpacity`, default `0.18`). Moving the cursor away hides it immediately.

## What's New in `v1.16.3`

- **Anti-Statue Pokémon AI**: Resting/sleeping is capped at **10s** (normal idle **5s**), and `moveToAnotherZone()` navigates to a new farm area (`>= 28px`, `allowPartial = true`) so Pokémon never freeze in place.
- **Scrollable & Filterable Gym Defender Roster**: Enabled vertical scrolling (`scrollable`) and added a **`Filter defender...`** search input in the Gym menu for large rosters.
- **Larger Pokémon Gyms (`48×44` px)**: Gyms are now 50% wider and ~38% taller than Houses (`32×32` px) with proportional pixel-art pillars, dome roof, and battery badge.

## What's New in `v1.16.2`

- **Pokédex & Read-Only Window Fix**: Pokédex, Badges, Trainer Card, Layouts, and Extended Shop now open and display data cleanly even in secondary (`readOnly`) VS Code windows.
- **Two-Currency Economy Rebalance (Zero Double-Dipping)**: Coding events that charge the Arena/Gym battery (`save`, `commit`, `push`, `task`, `errors`, `ai`, `pylint`, `coverage`, `pre-commit`, `clean_refactor`) and 1v1 Arena duels now award **`0G`** (focusing strictly on **Arena/Gym Charge → `💎 Sprite Coins`**), while Gold (`G`) comes from **farm berry harvesting, daily streaks, Wild Meowth, NPC Gyms (`10G × level`), and Gym PvP loot**.
- **Tiered Gold → Sprite Coin Exchange (Extended Shop)**: Exchange excess Gold for up to **5 `💎 Sprite Coins` per day** (`10K / 25K / 50K / 100K / 150K` Gold), with an **80% newcomer discount** (`2K / 5K / 10K`) on your first **3** lifetime exchanges.

## What's New in `v1.16.0`

- **Stealth Passive Gym PvP League (LAN P2P)**:
  - **5x Slower Gym Battery (`0.2x`)**: Armed Gyms (`>= 1` defender) charge passively alongside coding activity and display a subtle pixel battery indicator at `100%`.
  - **Manual Challenge + Optional Auto-Accept**: Challenge ready LAN Gyms on demand (or enter a silent waiting queue without losing charge until a peer ACKs) with `Auto-Accept at 100%` toggle.
  - **3v3 Relay Combat & Balanced Stakes**: Elemental 3v3 relay battles with Gym level bonuses (`+15%` / `+30%`), **2x Sprite Coins** for winners (persisted in `wpokemon-wallet.json`), and capped gold loot (`10%`, `50G–250G`) + consolation XP (`+5 XP`) for defenders.
  - **IDE-Camouflage Stealth View**: Low-opacity (`0.38`, `0.92` on hover) bottom-right Gym Arena card with `Ctrl+Alt+H` instant hide.

## What's New in `v1.15.4`

- **Classic 2D Canvas Always Active (`eco`):** Removed the 2.5D WebGL2 parallax overlay (`PixiStage`) so the garden always renders in the crisp, original 2D Canvas view with zero risk of hiding or altering existing farms.

## What's New in `v1.15.3`

- **Virtual Fence Crash Fix:** Fixed `TypeError: Navigation.collides is not a function` in `runtime.js` (now uses `Navigation.collidesAt`), restoring pet spawning, AI roaming, and rendering when a Virtual Fence is active.

## What's New in `v1.15.2`

- **Native Desktop Arena Crisp Slicing & Shiny:** Ported alpha-boundary column detection (`detectWalkSheetCols`), aspect-preserving `FilterNearest` scaling, and `attackerShiny`/`defenderShiny` forwarding to `arena-native` and Farm fallback duels.
- **Proportional `48px` Legendaries & Soft Shadows:** Extended `legendary` Pokémon now summon at `48px` with soft ground shadows while keeping `1:1` native pixel resolution.
- **Virtual Fence & Shop Polish:** Added `📐 Fit Fence to View`, live `W×H` dimension labels while dragging, and silent next-page portrait prefetching in `Extended Shop (💎)`.

## What's New in `v1.15.1`

- **Crisp 1:1 Native Extended Sprites:** PMDCollab extended spritesheets are now normalized at full native `1:1` pixel resolution (`_normalizedCellSize`) instead of fractional downscaling to `32px`, preserving sharp pixel-art outlines.

## What's New in `v1.15.0`

- **Virtual Fence (`📐 Virtual Fence`):** Draw a custom boundary on your garden to keep both your pets and roaming wild encounters (`Meowth`, `Golbat`, `Epic Shiny Legendaries`) inside, and confine `WeatherSystem` rain/snow/blossoms strictly inside that zone.
- **Extended Shop Pagination Fix:** Added `extendedShop` to modal click-isolation so switching pages (`Next ▶` / `◀ Prev`) or filters never closes the shop.
- **Single-Opponent Arena Fix:** Removed duplicate `incoming_raider` + `arena_battle_start` dispatch on the defender side and unified `raidId` deduplication so only one opponent Pokémon ever appears in Arena battles.

## What's New in `v1.13.5`

- **Clear Passive Arena Charge Documentation:** Replaced the outdated `200 Commits` reference with a full breakdown of `Arena Charge` points (`+8` Flow to `+40` coverage) and updated `wpokemon.autoDuelCommitThreshold` default from `200` to `15`.

## What's New in `v1.13.4`

- **Rarity-Sorted Extended Pokédex:** Both the `Extended Shop (💎)` modal and `wPokemon: Unlock Extended Pokémon (Sprite Coins)` QuickPick now sort all `480` species by rarity (`common` → `uncommon` → `rare` → `legendary`, then Pokédex ID).

## What's New in `v1.13.3`

- **HUD Quick-Open & Inspect Arena Bonus:** Clicking the **Sprite Coins** badge in the top HUD opens `Extended Shop (💎)` directly, shop cards display `In Garden ×N` badges, and clicking any pet in the garden displays its live Arena tier & Sprite Coin bonus in the Inspect HUD.
- **Documentation Sync:** Updated Marketplace README with the complete Arena Rarity/Shiny bonus table, `Extended Shop` / `⭐ Extras` guide, `wpokemon.*` settings, and `85%` / `1.5%` capture odds.

## What's New in `v1.13.2`

- **Visual Extended Pokédex Shop (`0 KB` VSIX Overhead):** New in-webview `Extended Shop (💎)` modal with search by name, filters by type/rarity/generation/unlocked, lazy-loaded PMDCollab sprite previews, and 1-click unlock/summon.
- **Instant Extended Summon & Wallet Sync:** Fixed `wpokemon.unlockExtendedPokemon` so unlocked Pokémon spawn immediately via `loadPet()` (`spawn_pet`) and deduct/sync `sprite_coins` in the Wallet Toggler HUD without reloading VS Code.
- **`⭐ Extras` Category in `+` (`Add Pokémon`):** Clicking `+` now lists all unlocked extended species under `⭐ Extras` for free re-summoning with custom names, plus quick links to the Visual Shop and Sprite Coin unlocker.
- **Upgraded Arena Rarity & Shiny Tier Table:** Rebalanced Arena Charge thresholds (`90` Epic Shiny Legendary · `95` Legendary/Shiny · `100` standard), combat multipliers (`1.00x` -> `1.60x`), Boss multipliers (`1.00x` -> `2.25x`), extra crit chance (`+2%` -> `+15%`), victory Sprite Coins (`+1` -> `+8` 💎), and defeat consolation coins (`+1`–`+2` 💎 for Rare/Legendary/Shiny).

## What's New in `v1.13.1`

- **Zero-Loss LAN P2P Sprite Coins & Receipts:** `sendRaidToPeer()` now prioritizes direct `/raid` HTTP delivery even when the LAN Hub (`47835`) is active, settling gold and Sprite Coins immediately on both peers. When falling back to the Hub, outcomes are indexed by persistent `trainerId` so rewards survive VS Code reloads/restarts, guarded by `raidId` idempotency and paired with dual-sided receipts (`+wager$ · +N 💎 Sprite Coins`).

## What's New in `v1.13.0`

- **Deterministic Synced Arena Duels & Visual Polish:** Combat outcomes use a shared `raidId` seed (`createSeededRng`) so attacker and defender always witness the exact same rounds, weather, winner, and coin payout (`+wager` / `-500$`). Duels feature a `VS` elemental/weather banner, attack dash, hit knockback, micro screen-shake on `CRIT`/`ULTIMATE`, and `KO` finisher.
- **Full-World Farm Navigation (`Game.worldSize` & Binary Min-Heap A*):** Pokémon and moved houses/decorations roam across the entire farm (`windowSizeScaled + maxCamera` + zoom bounds) with `O(log N)` A* pathfinding, solid water borders for non-Water types, clearance around fences/lamps, free movement through vegetation (`DECOR_PLANTS`, trees, shrubs), and persistent `Throw Poké Ball` fetching.
- **Roaming Shiny Legendary Wild Encounters (`85%`):** Wild spawns include an `85%` chance for an Epic Shiny Legendary (`Mewtwo`, `Rayquaza`, `Lugia`, etc.) to stroll through the garden; failed catches or clicks drop gold while `Prismatic` (`1.5%`), `Master` (`0.65%`), and `Poké` (`0.2%`) balls offer real capture odds. Normal wild Pokémon always capture at `100%` as their own species.
- **UI & Garden Polish:** Sprite Coins counter inside the top wallet bar, responsive wrapping HUD, static fences, preserved lateral Pond tiles, manual Pokémon drag & drop, and gated ambient sparkles (`enableSparkles: false`).

## What's New in `v1.11.0`

- **`2x` Scale2x HD Atlases (`decoration_hd.png` & `plants_hd.png`):** Crisp `2x` pixel-art sprites for decorations and plants while preserving exact `save.json` coordinates, collisions, and zero-loss legacy migration (`save.pre-import.json` backup + import summary).
- **`Prismatic Ball` (`25` Sprite Coins) & Epic Shiny Odds:** Rare Shiny Legendary capture odds (`1/512` Poké Ball · `1/256` Master Ball · `1/128` Prismatic Ball).
- **Zen & Productivity Controls:** Opt-in settings for `wpokemon.enableEggs` (`false`), `wpokemon.enableSparkles` (`false`), `wpokemon.enableAmbientCritters` (`true`), and `wpokemon.deepWorkLock` (`true` during 25m Focus sessions), plus Bronze/Silver/Gold language banner tiers and Clean Refactor rewards.
- **Builder & Sharing Tools:** `Shift + Drag` 2D Area Brush in Build Mode and `wPokemon: Export Garden Snapshot (PNG)`.

## Scientific Research & Technical Whitepapers

The engineering architecture behind **wPokemon** is documented in thirteen IEEE-formatted technical papers (available in **English** and **Spanish** in the repository's `papers/` directory):

| Paper | Focus | English | Spanish |
|---|---|---|---|
| **1. Zero-Focus-Steal Passive Gamification** | Event-driven IDE hooks (`0.93 us`/save, `12x` less CPU than polling) & zero-loss legacy migration | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_1_passive_gamification/en/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_1_passive_gamification/en/main.md) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_1_passive_gamification/es/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_1_passive_gamification/es/main.md) |
| **2. Multi-Instance Locking & LAN-Edge Sync** | POSIX `SaveLock` (`0%` lost updates across 8 procs), Delta Cloud Save (`-99.45%` payload) & LAN P2P | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_2_multiwindow_lan_edge_sync/en/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_2_multiwindow_lan_edge_sync/en/main.md) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_2_multiwindow_lan_edge_sync/es/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_2_multiwindow_lan_edge_sync/es/main.md) |
| **3. Hybrid WebGL2 & Native Daemon Offloading** | WebGL2 (`4.97x` faster under heavy load), `6.08 MiB` `wpokemon-arena` daemon & Stealth Mode | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_3_hybrid_webgl2_native_offload/en/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_3_hybrid_webgl2_native_offload/en/main.md) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_3_hybrid_webgl2_native_offload/es/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_3_hybrid_webgl2_native_offload/es/main.md) |
| **4. Longitudinal Empirical Study Protocol** | Pre-registered 4-week AB/BA crossover protocol ($N \ge 30$, SUS & NASA-TLX) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_4_longitudinal_empirical_study/en/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_4_longitudinal_empirical_study/en/main.md) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_4_longitudinal_empirical_study/es/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_4_longitudinal_empirical_study/es/main.md) |
| **5. Quality Gates & Anti-Burnout Guardrails** | Terminal QA parsing (`0.43 us`), `90%` commit-spam suppression & `AntiBurnoutRestTracker` | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_5_quality_gates_antiburnout/en/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_5_quality_gates_antiburnout/en/main.md) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_5_quality_gates_antiburnout/es/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_5_quality_gates_antiburnout/es/main.md) |
| **6. Daemon Hot-Swap & Binary Integrity** | `100%` ELF/PE guard, `409 Conflict` duel-safe `/shutdown` & `73.33%` SpriteCache LRU reduction | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_6_daemon_hotswap_lifecycle/en/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_6_daemon_hotswap_lifecycle/en/main.md) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_6_daemon_hotswap_lifecycle/es/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_6_daemon_hotswap_lifecycle/es/main.md) |
| **7. Stealth-First Progressive Disclosure** | `0.15`-opacity default, 6-click reveal cycle & `0.364 ms` panic hide (`POST /hide`) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_7_stealth_progressive_disclosure/en/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_7_stealth_progressive_disclosure/en/main.md) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_7_stealth_progressive_disclosure/es/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_7_stealth_progressive_disclosure/es/main.md) |
| **8. Serverless Edge Sync & ETag 304 Caching** | Cloudflare Worker + D1 conditional `ETag` (`304 Not Modified` 100% row-read reduction) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_8_serverless_edge_d1_sync/en/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_8_serverless_edge_d1_sync/en/main.md) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_8_serverless_edge_d1_sync/es/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_8_serverless_edge_d1_sync/es/main.md) |
| **9. Privacy-Preserving Local AI Telemetry** | Bounded regex scanning across Claude/Codex/Gemini logs (`0` prompt bytes exfiltrated) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_9_privacy_preserving_ai_telemetry/en/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_9_privacy_preserving_ai_telemetry/en/main.md) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_9_privacy_preserving_ai_telemetry/es/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_9_privacy_preserving_ai_telemetry/es/main.md) |
| **10. Corrupt-State Recovery & Sanitization** | Exclusive `wx` atomic writes (`0.339 ms`), 3-tier backup chain & `100%` corruption recovery | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_10_corrupt_state_recovery/en/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_10_corrupt_state_recovery/en/main.md) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_10_corrupt_state_recovery/es/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_10_corrupt_state_recovery/es/main.md) |
| **11. Lazy Asset Caching & Webview CSP** | `480` species on `3.35 MiB` VSIX, `20->1` in-flight dedup & `44.3x` warm hit speedup | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_11_lazy_asset_caching_csp/en/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_11_lazy_asset_caching_csp/en/main.md) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_11_lazy_asset_caching_csp/es/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_11_lazy_asset_caching_csp/es/main.md) |
| **12. Namespace Isolation & Legacy Migration** | `49` settings/`23` commands (`0` collisions) & `0.387 ms` `100%`-lossless migration | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_12_namespace_isolation_migration/en/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_12_namespace_isolation_migration/en/main.md) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_12_namespace_isolation_migration/es/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_12_namespace_isolation_migration/es/main.md) |
| **13. Frame-Cached Multi-Layer A* Pathfinding** | Land/Water/Flying layer caching (`4.88x` speedup) & `100%` bounded A* resolution (`3.81 ms`) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_13_spatial_obstacle_pathfinding/en/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_13_spatial_obstacle_pathfinding/en/main.md) | [PDF](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_13_spatial_obstacle_pathfinding/es/main.pdf) · [MD](https://github.com/wisrovi/pokemon-pets/blob/main/papers/paper_13_spatial_obstacle_pathfinding/es/main.md) |

## Thanks & Credits

- **[BOTPanzer](https://github.com/BOTPanzer)** - This project was inspired by their [Stardew Pets](https://marketplace.visualstudio.com/items?itemName=botpa.stardew-pets) extension for VS Code. Thank you for the amazing work and inspiration!

### Sprite Credits

All custom graphics not originating from official PMD games are licensed under [Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)](http://creativecommons.org/licenses/by/4.0/).

All sprites used in this project can be found at [PMD Sprite Collab](http://sprites.pmdcollab.org/).

A full list of contributing artists is available at the [PMD Sprite Collab Contributors page](https://sprites.pmdcollab.org/#/Contributors).

<!-- ## License

This project is licensed under the MIT License. See [LICENSE](LICENSE). -->

## About the Project

This project is a fan-made extension created for fun and experimentation.  
It is **not affiliated with, endorsed by, or supported by** Nintendo, Game Freak, or The Pokémon Company.

All Pokémon names, characters, images, and related assets are trademarks and copyrights of their respective owners.

This project is **non-commercial** and is not intended to generate profit. It exists purely for learning, creativity, and for the community to enjoy.
