---
name: wpokemon-save-and-multiwindow
description: Save schema validation, SaveManager, multi-window file/session locking (WindowSession, SaveLock), and code-server webview focus handling.
---

# wPokemon Save & Multi-Window Locking

## Save Schema & Persistence
- **`src/models.ts`**: TypeScript interfaces for `Save`, `Pet`, `PokemonGym`, `CapturedPokeball`, houses, decorations, plants, `raidStars`, and `defenseMedals`.
- **`src/save-manager.ts`**: Validates, clamps, migrates, and persists the save state safely.
- **`src/gift-code.ts`**: `encodeGiftCode(pet)`, `decodeGiftCode(text)`, and `sanitizeImportedPet(p)` for sharing Pokémon safely via gift codes.

## Multi-Window Locking
- **`src/window-session.ts`**: `WindowSession` coordinates active focus across multiple open VS Code windows.
- **`src/save-lock.ts`**: `SaveLock`, `processHasExited(pid)`, and `checkLegacyLock(file)` prevent concurrent save corruption across processes.

## Critical `code-server` Web Focus Rule (`src/extension.ts`)
- In browser-hosted `code-server`, clicking inside a webview `iframe` does not always trigger `onDidChangeWindowState` before `postMessage` arrives.
- Explicit user actions (`force_raid`, `request_team_sync`, `save_cloud_setup`, `create_team`, `join_team`, `search_teams`, `toggle_raider`) **must** call `gameSession?.setFocused(true)` inside `handleWebviewMessage` so `!canEditGame()` never silently drops user clicks.
