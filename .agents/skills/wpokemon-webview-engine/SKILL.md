---
name: wpokemon-webview-engine
description: Canvas 2D engine, A* grid navigation around walls and water, camera panning, timeScale (1x/2x/4x), DayNightCycle, and WeatherSystem.
---

# wPokemon Webview Engine

## Core Files
- **`media/core/base.js`**: Vector/math primitives (`Vector`), `Cursor` (`Cursor.posScaled` accounting for camera offset), and `Game.camera` panning (`Arrow*`, `Home`, right/middle/Alt drag).
- **`media/core/runtime.js`**:
  - `Game` main loop updating `WeatherSystem`, `ProjectileSystem`, `SeasonSystem`, `FireflySystem`, `ParticleSystem`, `SoundFX`, and `AmbientMusic`.
  - `Game.timeScale`: supports `1`, `2`, `4` speed multipliers (`openTimeSettingsMenu` in `media/main.js`).
  - `WeatherSystem`: `setMode(mode, lock)` and `unlockAuto()` (`clear`, `rain`, `snow`, etc.).
- **`media/core/navigation.js`**:
  - `Navigation`: Works in both webview and Node.js tests.
  - `Navigation.WATER_SPECIES`: Water-type species allowed in water tiles.
  - `Navigation.buildGrid`, `Navigation.collidesAt`, `Navigation.findNearestWalkableCell`, and A* pathfinding around walls (`!isGround`) and water (`isWater` unless `allowWater` or covered by a bridge).
- **`src/day-night.ts`**:
  - `DayNightCycle` (`TimeOfDay`: `'day' | 'night'`) with user-configurable `nightStartHour` and `nightEndHour`.
