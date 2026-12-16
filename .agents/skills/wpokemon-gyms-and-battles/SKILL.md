---
name: wpokemon-gyms-and-battles
description: Local Pokémon GO-style Gyms (src/gym.ts, PokemonGymObject), defender power calculation, NPC challenger simulation, upgrades, and auto-tournaments.
---

# wPokemon Gyms & Battles

## Extension Host (`src/gym.ts`)
- **`computeGymDefenderPower(gym: PokemonGym, pets: Pet[]): number`**: Computes total defensive power from assigned defender Pokémon.
- **`simulateGymChallenge(...) -> GymChallengeResult`**: Runs local NPC challenger attacks against a Gym's defenders and awards stars/medals or applies outcomes.
- **`getGymUpgradeCost(currentLevel: number): number`**: Calculates coin cost to upgrade a Gym level.

## Webview Rendering & UI
- **`PokemonGymObject`** (`media/core/runtime.js`): Renders placed Gyms in the garden and handles click interaction.
- **`syncGyms(list)` & `openGymMenu(gymObj)`** (`media/main.js`): Syncs Gym state from the extension host and opens the management modal to assign defenders, trigger challenges, or upgrade.
- **`openTournamentMenu()` & `renderTournamentResult(res)`** (`media/main.js`): Displays local and team auto-tournament brackets and results.
