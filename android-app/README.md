# wPokemon Android Companion

Native **Android** companion app for **wPokemon** that connects to the same **Cloudflare Workers + D1** backend used by the VS Code extension, allowing teammates to view their squad roster, challenge coworkers' Pokémon in the pixel-art **Battle Arena** (`500$` coin wagers), and track Weekly Bosses & Team Missions on mobile.

## Key Technologies and Libraries

- **Kotlin & Jetpack Compose (Material 3)** — Declarative UI, Canvas 2D pixel-art Battle Arena, and animated elemental projectiles.
- **OkHttp 4 & Kotlin Coroutines** — Asynchronous HTTP client for Cloudflare Workers with `ETag` / `If-None-Match` (`304 Not Modified`) caching and SHA-256 token hashing.
- **JUnit 4** — Unit tests covering elemental combat multipliers, `500$` coin wagers, `30s–120s` duel durations, and Worker JSON parsing.
- **Docker (`ghcr.io/cirruslabs/android-sdk:34` & `budtmo/docker-android`)** — Isolated CI/CD unit testing, APK builds, and KVM-accelerated Android emulator verification.

## Architecture

- `domain/ElementalCombat.kt`: Elemental type chart (`Fire`, `Water`, `Grass`, `Electric`, `Ice`, `Psychic`, `Dragon`, `Dark`, `Fighting`, `Normal`), `500$` coin wagers, and `30s–120s` duel resolution.
- `data/WorkerApi.kt`: Quota-safe Cloudflare Worker REST client (`/team/join`, `/sync`, `/raid`).
- `data/PrefsStore.kt`: Local wallet, squad, and ETag persistence.
- `ui/ArenaScreen.kt`: Pixel-art Battle Arena Canvas with persistent player name badges, live HP bars, and elemental projectile animations.
- `ui/TeamScreen.kt`: Team roster, Weekly Boss HP, Team Missions, and one-tap `⚔ Raid` dispatch.
- `ui/SetupScreen.kt`: Team & Trainer configuration screen.

## Running Unit Tests & Building APK (Docker)

```bash
chmod +x run_tests_docker.sh
./run_tests_docker.sh
```

## Running on Android Emulator (Docker + KVM)

```bash
docker run -d --name wpokemon-android-emu \
  --device /dev/kvm \
  -e EMULATOR_DEVICE="Pixel 6" \
  -p 6080:6080 -p 5555:5555 \
  budtmo/docker-android:emulator_11.0
```
