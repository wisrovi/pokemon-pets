---
name: wpokemon-webview-engine
description: Canvas 2D engine, A* grid navigation around walls and water, camera panning, timeScale (1x/2x/4x), DayNightCycle, and WeatherSystem.
---

# wPokemon Webview Engine

## Core Files
- **`media/core/base.js`**: Vector/math primitives (`Vector`), `Cursor` (`Cursor.posScaled` accounting for camera offset), and `Game.camera` panning (`Arrow*`, `Home`, right/middle/Alt drag).
- **`media/core/runtime.js`**:
  - `Game` main loop updating `WeatherSystem`, `ProjectileSystem`, `SeasonSystem`, `FireflySystem`, `ParticleSystem`, `SoundFX`, and `AmbientMusic`.
  - `Game.isArenaMode` (`terminal_arena`): skips garden obstacles (`Game.getObstacles` returns `[]`), hides decorations/houses/gyms, resets camera to `(0, 0)`, and renders the pixel-art Battle Arena stage (`floorTop = canvasBuffer.height - 46`; fighter `floorY = floorTop - spriteSize + 18` so feet align with the arena turf).
  - `Game.timeScale`: supports `1`, `2`, `4` speed multipliers (`openTimeSettingsMenu` in `media/main.js`).
  - `WeatherSystem`: `setMode(mode, lock)` and `unlockAuto()` (`clear`, `rain`, `snow`, etc.).
- **`src/webview-provider.ts`**:
  - `bottomView` (`pokemon-pets-panel`) marks `bottomReady = true` on `ready` or `init` without forwarding `init` to the main garden `messageHandler` (preventing duplicate `spawn_pet` calls), sends `view_mode: 'terminal_arena'`, and flushes `pendingArenaMessage`.
- **`media/core/navigation.js`**:
  - `Navigation`: Works in both webview and Node.js tests.
  - `Navigation.WATER_SPECIES`: Water-type species allowed in water tiles.
  - `Navigation.buildGrid`, `Navigation.collidesAt`, `Navigation.findNearestWalkableCell`, and A* pathfinding around walls (`!isGround`) and water (`isWater` unless `allowWater` or covered by a bridge).
- **`src/day-night.ts`**:
  - `DayNightCycle` (`TimeOfDay`: `'day' | 'night'`) with user-configurable `nightStartHour` and `nightEndHour`.
