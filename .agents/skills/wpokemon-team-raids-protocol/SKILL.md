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
3. **Visual Depart & Return**:
   - Origin farm shows `raider_departed` animation + toast (e.g. `⚔ Cyndaquil left your farm to raid Ana!`).
   - Target teammate's garden spawns the attacker temporarily with `⚔ De: <Author>` badge, resolves the battle against their defender, awards stars/medals, and returns (`raider_returned`).

## Reliability & Auth Rules
- **Token Fallback**: `CloudSyncService` (`src/cloud-sync.ts`) stores the trainer token in `SecretStorage` with a `globalState` fallback so HTTP `code-server` restarts do not lose squad registration.
- **No Unhandled Webview Errors**: In `pokedex_silent` / message handlers (`media/main.js`), never reference an out-of-scope `pet` variable.
- **Squad Isolation**: Raids only occur between members of the same joined team (e.g. `ECAPTURE_SQUAD`).
