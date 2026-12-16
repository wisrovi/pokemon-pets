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

## Catalog & Telemetry
- **`src/game-data.ts`**: Master catalog of Pokémon species, items, evolution stones, decorations, and shop prices (`applyCatalog` in `media/main.js`).
- **`src/telemetry.ts`**: `TelemetryService` handles anonymous/local extension event tracking.
