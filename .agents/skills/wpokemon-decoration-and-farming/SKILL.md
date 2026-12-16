---
name: wpokemon-decoration-and-farming
description: Garden decoration placement, Age-of-Empires-style drag chain building, presets, layers, plant growth phases, and auto-harvesting.
---

# wPokemon Decoration & Farming

## Decoration & Chain Building
- **`media/decoration/object.js`**: `Decoration` class extending `GameObject`, handling `isWater`, `sortingLayer`, bridges, and collision bounds.
- **`media/decoration/layers.js`**: Layer ordering definitions (`sortingLayer`).
- **`media/decoration/presets.js`**: Prebuilt garden layout presets (`openLayoutsMenu` in `media/main.js`).
- **Chain Placement (`media/main.js`)**: `chainBuildState` enables Age-of-Empires-style click-and-drag placement for fences, trees, paths, and walls with live total cost preview.
- **`GardenWeedObject`** (`media/core/runtime.js`): Interactive weeds that spawn in the garden.

## Plant Growth & Auto-Harvest
- **`media/decoration/plant.js`**: Webview plant rendering and growth stages.
- **`src/plant-growth.ts`**: `computePlantPhase(...)` scales plant growth with `timeScale` (`1x`, `2x`, `4x`).
- **`src/auto-harvest.ts`**: `isReadyForAutoHarvest(...)` checks when mature plants can be harvested automatically.
