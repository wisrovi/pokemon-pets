---
name: wpokemon-architecture
description: Complete architecture guide for wPokemon (extension host, webview Canvas 2D engine, multi-window locking, Gyms, and social interactions).
---

# wPokemon Architecture

## Extension Host (`src/`)
- **`src/extension.ts`**: Central orchestrator. Manages `SaveManager`, `WindowSession` lock, `CodingRewardsTracker`, `CloudSyncService`, unified 60s tick (`ensureUnifiedTick`), and `messageHandlers`.
  - **Important `code-server` Web Focus Rule**: Explicit user UI actions (`force_raid`, `request_team_sync`, `save_cloud_setup`, `create_team`, `join_team`, `search_teams`, `toggle_raider`) call `gameSession?.setFocused(true)` in `handleWebviewMessage` so clicks inside webview iframes work immediately without waiting for `onDidChangeWindowState`.
- **`src/models.ts` & `src/save-manager.ts`**: Strongly typed `Save` schema (`pets`, `capturedBalls`, `storedBalls`, `houses`, `gyms`, `eggs`, `decoration`, `plants`, `raidStars`, `defenseMedals`), validated and clamped on load.
- **`src/gym.ts`**: Pure local *Pokémon GO*-style Gym power & NPC challenger simulation (`computeGymDefenderPower`, `simulateGymChallenge`, `getGymUpgradeCost`).
- **`src/day-night.ts` & `src/plant-growth.ts`**: Configurable `nightStartHour` / `nightEndHour` and `timeScale` (`1x`, `2x`, `4x`).

## Webview Canvas Engine (`media/`)
- **`media/core/base.js` & `media/core/runtime.js`**:
  - `Game.camera` panning (`Arrow*` / `Home` / right-or-middle-or-Alt drag) with world-space `Cursor.posScaled`.
  - `Game.timeScale` (`1/2/4`), `WeatherSystem.setMode(mode, lock)`, `CapturedPokeball` drag-to-move, `PokemonHouseObject`, and `PokemonGymObject`.
  - AoE-style chain placement (`chainBuildState` in `media/main.js`) with live cost preview.
- **`media/characters/pets.js`**:
  - Pond-shore drinking/splashing (`!isWaterType`) & pond swimming (`isWaterType`).
  - Autonomous ball-pass minigames (`ProjectileSystem.launch`).
  - Speech bubbles (`say()`), leader star (`★`), and `⚔ Raider` / `⚔ De: <Author>` badges.
- **`media/main.html` & `media/main.js`**:
  - `#actionsForceRaidBtn` (`⚔ Force Raid Visit`) in `Menus & Actions`, `#petHudForceRaidBtn` (`⚔ Visit Farm`) & `#petHudTalkBtn` in `#petInspectHud`, and `openTeamSyncModal` / `openGymMenu`.
