---
name: wpokemon-coding-rewards-and-progression
description: Coding activity rewards (CodingRewardsTracker), daily streaks, calendar rewards, achievements (evaluateUnlocks), game catalog, and telemetry.
---

# wPokemon Coding Rewards & Progression

## Coding Rewards (`src/coding-rewards.ts`)
- **`CodingRewardsTracker`** (`CodingRewardsConfig`, `RewardEvent`): Rewards developers for coding activity (file edits/saves, conventional commits via `isConventionalCommitMessage`).

## Streaks & Achievements
- **`src/streak.ts`**: `StreakService` (`StreakReward`) tracks daily coding streaks and bonus payouts.
- **`src/achievements.ts`**:
  - `AchievementDef` & `BadgeReward` catalog.
  - `updateHighWaterMarks(save)`, `computeMetrics(save)`, and `evaluateUnlocks(save, nowIso)` unlock badges and milestones.
  - `calendarRewardForDay(day)`, `monthKey(date)`, `daysInMonth(date)` handle monthly calendar rewards.

## Catalog, Passive Arena Charge & Telemetry
- **`extension/src/game-data.ts` & `extension/media/extended-pokedex.json`**: Master catalog of base Pokémon species (Gen 1–8) plus 480+ extended families generated via `scripts/sync_pokedex.py`.
- **`extension/src/arena-charge.ts` & `extension/src/sprite-cache.ts`**: 100% passive `ArenaChargeTracker` (`0 -> 100/130/160` with anti-spam cooldowns), rarity-scaled `Sprite Coins` (`+1` to `+3`), and lazy on-demand `SpriteCache` in `globalStorageUri/sprites/`.
- **`extension/src/study-manager.ts`**: Opt-in 1-month AB/BA longitudinal study manager (`baseline` vs `normal`) synced to Cloudflare D1.
- **`extension/src/telemetry.ts`**: `TelemetryService` handles anonymous/local extension event tracking.
