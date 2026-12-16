---
name: wpokemon-team-raids-protocol
description: Cross-garden automatic and manual Raider protocol (Force Raid Visit, Visit Farm), raider_departed/returned states, token persistence, and squad rules.
---

# wPokemon Team Raids Protocol

## Raider Lifecycle
1. **Mark Raider**: A Pokémon is marked `isRaider` via `toggle_raider` (`#petInspectHud` or menu).
2. **Trigger Raid**:
   - **Automatic**: Triggered on the 60s unified tick (`ensureUnifiedTick` in `src/extension.ts`) after randomized cooldowns without requiring user distraction.
   - **Manual**: Triggered via `#actionsForceRaidBtn` (`⚔ Force Raid Visit`) or `#petHudForceRaidBtn` (`⚔ Visit Farm`), sending `force_raid` (`{ force: true }`) through `CloudSyncService.forceRaid`.
3. **Visual Depart & Return (Terminal Battle Arena + 500$ Wager)**:
   - Origin farm (`raider_departed`) and defending farm (`incoming_raider`) both plant a `RaidFlagObject` and hide their active Pokémon (`awayRaiding = true`) so no Pokémon + flag duplicate appears while fighting.
   - Both instances reveal `pokemon-pets-panel` (`Terminal Battle Arena`) and run `startTerminalArenaBattle` (`durationMs` from `pokemon-pets.arenaBattleDurationSeconds`, default `20s`) with continuous elemental combat turns (`1.2–2.2s`), projectiles, impact particles, and HP bars.
   - Winner gains **`+500$` Gold** and XP; loser loses **`-500$` Gold** (clamped at `0`). Both Pokémon return cleanly (`raider_returned`), removing `RaidFlagObject` with zero duplicates.
4. **LAN P2P & Host Hub (`src/lan-p2p.ts`)**:
   - `syncBackend: 'lan'` (default) uses `LanP2PService` (UDP multicast + localhost port scan + Host-first Hub attachment probing `172.17.0.1:47835`, `172.19.0.1:47835`, `host.docker.internal`, `127.0.0.1`) so isolated Docker `code-server` containers and host VS Code share the same LAN Hub.

## Reliability & Auth Rules
- **Token Fallback**: `CloudSyncService` (`src/cloud-sync.ts`) stores the trainer token in `SecretStorage` with a `globalState` fallback so HTTP `code-server` restarts do not lose squad registration.
- **No Unhandled Webview Errors**: In `pokedex_silent` / message handlers (`media/main.js`), never reference an out-of-scope `pet` variable.
- **Squad Isolation**: Raids only occur between members of the same joined team (e.g. `ECAPTURE_SQUAD`).
