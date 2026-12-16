---
name: wpokemon-ui-and-hud
description: Webview HTML/CSS/JS UI architecture (media/main.html, main.css, main.js), HUDs, modals, top bar auto-hide, and WebViewProvider message bridge.
---

# wPokemon UI & HUD

## Webview Files
- **`media/main.html`**: Defines the canvas stage, top toolbar, `#petInspectHud`, `Menus & Actions`, and modal containers.
- **`media/main.css`**: Pixel-art styling, HUD overlays, badges, and responsive panel layout.
- **`media/main.js`**:
  - Top bar visibility (`setTopBarVisible`, `showTopBarTemporary`).
  - Interactive HUDs: `#petInspectHud` (`#petHudForceRaidBtn`, `#petHudTalkBtn`), `#actionsForceRaidBtn` (`⚔ Force Raid Visit`).
  - Modals: `openTeamSyncModal`, `openGymMenu`, `openHouseMenu`, `openSignpostMenu`, `openTournamentMenu`, `openLayoutsMenu`, `openWeatherPickerMenu`, `openTimeSettingsMenu`, `renderTrainerCard`.
  - Focus timer (`toggleFocusTimer`, `stopFocusTimer`) and action ball toggles (`toggleActionBall`, `toggleActionCaptureBall`).

## Host <-> Webview Bridge (`src/webview-provider.ts`)
- **`WebViewProvider`**: Implements `vscode.WebviewViewProvider` & `vscode.Disposable`, wiring `MessageHandler` and `VisibilityHandler` to `src/extension.ts`.
