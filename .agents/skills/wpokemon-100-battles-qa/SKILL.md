---
name: wpokemon-100-battles-qa
description: Mandatory 150 consecutive cross-instance battle QA protocol (100 across the 3 code-server containers 18001/18002/18003 + 50 against the Android Companion App in Docker emulator) with a 5-second cooldown between battles, zero-bug reset rule, and chrome-devtools + adb verification.
---

# wPokemon — 150 Consecutive Battles QA Protocol (VS Code + Android)

Use this protocol whenever validating LAN / Terminal Arena battles across the 3 Docker `code-server` instances (`18001`, `18002`, `18003`) **and** the Android Companion App (`wpokemon-android-emu`) before releasing or claiming arena stability.

## Pre-flight Setup
1. Ensure unit tests pass in Docker for both projects:
   - `./extension/run_tests_docker.sh`
   - `./android-app/run_tests_docker.sh`
2. Package the `.vsix` (`vsce package --no-git-tag-version --allow-missing-repository --no-dependencies -o wpokemon-<version>.vsix`) and install it in all 3 `code-server` containers (`code-server --install-extension ... --force`), then restart them.
3. Install the latest `android-app/wpokemon-android.apk` in `wpokemon-android-emu` (`adb install`), launch `com.wpipe.wpokemon/.MainActivity`, and verify `android_emu_1` registers on the host LAN Hub (`http://127.0.0.1:47835/hub/sync`).
4. Ensure **1 Pokémon per farm** (`pets = 1`, `balls = 0`) across the 3 `code-server` instances, and set `pokemon-pets.arenaBattleDurationSeconds` to `5` during the 150-battle soak test, then restore it to `0` (`30s–120s` random) afterward.

## Execution Loop (150 Consecutive Battles)
- **Phase A — 100 Cross-VS Code Battles (`i = 1..100`)**:
  - Interleave all 6 `(attacker, defender)` pairs across `18001`, `18002`, and `18003`.
- **Phase B — 50 VS Code ↔ Android Battles (`i = 101..150`)**:
  - Alternate attacks between the 3 `code-server` instances and the Android App (`android_emu_1`) via the LAN Hub + `adb` UI controls:
    - VS Code → Android: `code-server` dispatches a raid to `android_emu_1`; Android receives it via `/hub/sync` and runs the duel in `ArenaScreen`.
    - Android → VS Code: Android dispatches a raid to `code-server` (via `adb` / `/hub/raid`); `code-server` shows the **departure flag** (`RaidFlagObject`) on the farm while its Pokémon battles in the Arena, and returns cleanly afterward.
- For **every battle (`1..150`)**:
  - Verify `pets = 1` (no duplicates/clones), departure flag appears during combat and clears on return, player name + HP bar remain visible, `0` JS errors in `chrome-devtools`, and `0` `AndroidRuntime:E` crashes in `adb logcat`.
  - **Mandatory 5-second cooldown**: Wait **5 seconds** (`5000 ms`) after each battle finishes before starting battle `i + 1`.
- **Zero-Tolerance Reset Rule**:
  - If **any** failure occurs, fix the root cause, rebuild/reinstall, and **reset the counter back to `0 / 150`**.

## Post-QA Cleanup
1. Restore `pokemon-pets.arenaBattleDurationSeconds` to `0` (`30s–120s` random) in all 3 `code-server` instances.
2. Re-run `./extension/run_tests_docker.sh` and `./android-app/run_tests_docker.sh`.
3. Record/update Android demo video if UI changed and verify local VS Code + `code-server` installations.
