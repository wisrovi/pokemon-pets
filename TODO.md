# wPokemon TODO

## Study Mode Cleanup (After 1-Month Study Completes)
- [ ] Replace the private forced-study build (`wpokemon-1.9.0-forced-study.vsix`) installed on local VS Code and `code-server` containers (`code-server-code-server-1-1`, `code-server-2`, `code-server-3`) with the normal opt-in public build (`wpokemon-1.9.0.vsix` or Marketplace release):
  ```bash
  code --install-extension wpokemon-1.9.0.vsix --force
  for c in code-server-code-server-1-1 code-server-2 code-server-3; do
    docker cp wpokemon-1.9.0.vsix "$c:/tmp/wpokemon-1.9.0.vsix"
    docker exec "$c" code-server --install-extension /tmp/wpokemon-1.9.0.vsix --force
    docker restart "$c"
  done
  ```
- [ ] Reset the `DEFAULT` row in Cloudflare D1 back to `'normal'` once the study concludes:
  ```bash
  cd worker && npx --yes wrangler@3.99.0 d1 execute wpokemon_team_db --remote \
    --command "UPDATE study_assignments SET study_mode='normal' WHERE participant_id='DEFAULT';" --yes
  ```
- [ ] Export the study dataset and generate the statistical report:
  ```bash
  cd worker && npx --yes wrangler@3.99.0 d1 execute wpokemon_team_db --remote \
    --command "SELECT * FROM study_daily_metrics;" --json > ../study_export.json
  cd .. && python3 scripts/analyze_study.py study_export.json --min-days 5
  ```
- [ ] Delete temporary `wpokemon-1.9.0-forced-study.vsix` and `wpokemon-1.8.3*.vsix` artifacts once no longer needed.

## LAN P2P & Multi-Instance Connectivity
- [x] **Fix isolated container LAN Hub binding (`src/lan-p2p.ts`)**: When Docker `code-server` containers start before local VS Code (or without restarting after VSIX install), `tryStartOrAttachHub()` binds an isolated `0.0.0.0:47835` hub inside each container and never re-probes the host gateway (`172.17.0.1` / container default gateway e.g. `172.24.0.1`). Periodically re-probe host candidates even if a local hub was started, and dynamically include the container's default gateway from `/proc/net/route`.
- [x] **Default/Unified LAN Squad**: Ensure `code-server` instances and local VS Code share the same `teamCode` (e.g. `TEAM1`) so neighbors appear immediately without "No LAN connections".
- [x] **Distinguish `Team Sync & Raids` neighbor labels & verify local Native Arena raid routing**: All 3 neighbors in `Team Sync & Raids` display identically as `⚔ Raid wisrovi (:47822)` (making it impossible to tell which button targets local VS Code vs another container), and raids initiated from `code-server` containers ran in `🌿 Farm` fallback in headless Chrome without incrementing local `wpokemon-arena` (`127.0.0.1:47840/stats` `duelsReceived` remained at `6`), even though direct `POST /duel/start` to `127.0.0.1:47840` successfully launches `/tmp/wpokemon_ebiten_overlay_*`.
- [x] **Manual `Team Sync & Raids` peer raid buttons (`force_raid`) blocked by passive-only Arena Charge stub**: Clicking a discovered LAN peer button in `Team Sync & Raids` (`extension/media/main.js` posts `{ type: 'force_raid', targetId: p.instanceId }`) hits `force_raid` in `extension/src/extension.ts`, which now only emits `⚡ Arena duels are 100% passive! Keep coding to fill Arena Charge (cur/need).` instead of dispatching the LAN raid to `targetId`. As a result, manual QA raids from `code-server` containers no longer trigger duels in local `wpokemon-arena`.

## UI & HUD
- [x] **Fix missing coin sprite in `Wallet toggler` menu**: The coin/monedas sprite is not visible in the `Wallet toggler` menu/HUD.

## Sibling Repository: Interactive Kids Arena Game (Future Project)
- [ ] **Create a dedicated sibling game repository** (keeping this `pokemon-pets` repository focused on developer productivity and passive coding rewards):
  - **No passive Farm/Garden mode**: Pure real-time action game designed so kids can play and watch on the desktop screen while the developer continues working uninterrupted.
  - **Larger characters & shared visual effects**: Reuse the native Ebiten overlay binary (`arena-native`) and its battle VFX, scaling character sprites up significantly for clear visibility and playful interaction.
  - **Android App Remote Controller**:
    - Each player picks a character in the Android app and sends it into the arena (characters wait/idle in the arena until controlled).
    - **Joystick**: real-time movement of the player's character in the arena.
    - **Basic Attack button**: performs standard attacks to chip down enemy HP and build up a **Rage / Fury** meter.
    - **Special / Ultimate Attack button**: activates once enough Rage/Fury is collected to fire a high-damage special attack.
  - **Anti-Stalling Gravity Magnet & Virtual Walls**: If a fighter moves away to avoid combat, a center gravity magnet pulls them back toward the middle and virtual arena walls deal contact damage.
  - **Sprite Collection**: Collect/unlock character sprites after each battle.
