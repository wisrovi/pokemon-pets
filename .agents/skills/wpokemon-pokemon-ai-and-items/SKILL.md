---
name: wpokemon-pokemon-ai-and-items
description: Autonomous Pokémon AI, Pokéball capture/pickup/move, custom names, evolution & everstone items, water swimming/drinking, ball pass, houses, and chat.
---

# wPokemon AI, Capture & Items

## Pokémon Behavior (`media/characters/pets.js`)
- **Movement & Navigation**: Uses `Navigation` to steer around walls/decorations and avoid water unless `Navigation.WATER_SPECIES` (water Pokémon swim; non-water Pokémon drink/splash at the pond shore).
- **Social & Interactive**:
  - Autonomous ball-pass minigames via `ProjectileSystem` (`media/core/runtime.js`).
  - Speech bubbles (`say()`) and interactive chat replies (`generatePetChatReply` in `media/main.js`).
  - Leader star (`★`) and Raider/Origin badges (`⚔ Raider` / `⚔ De: <Author>`).
  - `raider_departed` and `raider_returned` visual states during cross-garden raids.

## Capture & Pokéballs (`media/core/runtime.js`)
- **`CapturedPokeball`**: Drops in the garden where the Pokémon was captured; supports clicking to pick up/store/summon and dragging to reposition on the map.

## Evolution & Items (`src/evolution.ts`)
- **`EvolutionService`** (`EvolutionResult`): Handles drag-and-drop evolution stones and Everstones (`everstone`) onto Pokémon, plus removing an equipped Everstone.

## Houses & Eggs (`media/core/runtime.js`)
- **`PokemonHouseObject`**: Pokémon can build and visit houses (`buildOrVisitHouseForPet`, `openHouseMenu` in `media/main.js`).
- **`PokemonEggObject`**: Egg incubation and hatching objects in the garden.
