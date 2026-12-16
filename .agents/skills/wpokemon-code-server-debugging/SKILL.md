---
name: wpokemon-code-server-debugging
description: Live multi-instance debugging across 3 Docker code-server containers (ports 18001, 18002, 18003) using chrome-devtools MCP.
---

# wPokemon Code-Server Live Debugging

## Multi-Instance Test Rig
- **Containers**: `code-server-code-server-1-1` (`http://localhost:18001/`), `code-server-2` (`http://localhost:18002/`), `code-server-3` (`http://localhost:18003/`).
- **Install VSIX**:
  ```bash
  docker cp wpokemon-<version>.vsix <container>:/tmp/wpokemon.vsix
  docker exec <container> code-server --install-extension /tmp/wpokemon.vsix --force
  ```
  Restart the container so the extension host reloads the new bundle.

## Inspecting with `chrome-devtools` MCP
1. Open or select each `code-server` page (`list_pages` / `select_page`).
2. Use `list_console_messages` to verify **0** extension JS errors (`ReferenceError`, `TypeError`, CSP violations).
3. Inside `evaluate_script`, locate the active wPokemon webview `iframe` (nested inside VS Code's `webview` frame) or interact via `take_snapshot` + `click` to test:
   - Clicking Pokémon to open `#petInspectHud`, renaming, equipping/removing stones, chatting.
   - Creating/joining a team (`openTeamSyncModal`) across instances 1, 2, and 3.
   - Clicking `⚔ Force Raid Visit` / `⚔ Visit Farm` and verifying cross-instance raid resolution.
