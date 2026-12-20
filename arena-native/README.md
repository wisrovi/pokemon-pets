# wPokemon Native Arena Binary (`arena-native`)

Standalone single-file Go binary for Linux and Windows that runs wPokemon's decoupled external Battle Arena (`http://127.0.0.1:47840`), rendering an **always-on-top, click-through, non-focus-stealing transparent 60 FPS Ebitengine overlay** directly over your desktop without interrupting your active editor or terminal. Duels spawn **stealth-first** (`0.15` opacity, `0.50` scale, minimal HUD) and progressively reveal to full visibility (`1.0` opacity, `1.0` scale) over 5 clicks on any fighter.

<p align="center">
  <img src="https://raw.githubusercontent.com/wisrovi/pokemon-pets/main/extension/media/arena-battle-demo.gif" alt="wPokemon Live Desktop Battle Arena" width="680" />
</p>

## Key Technologies and Libraries
- **Go 1.22 (`net/http`, `encoding/json`, `embed`, `sync`)**: Lightweight HTTP server (`main.go`) that runs on both desktop and headless environments without X11 dependencies at daemon startup.
- **Ebitengine (`github.com/hajimehoshi/ebiten/v2` v2.8.8)**: GPU-accelerated 2D engine (`cmd/overlay/`) with per-pixel RGBA transparency (`ScreenTransparent: true`), `SetWindowMousePassthrough(true)`, vector elemental attacks, Pokéball entry/exit animations, and optional procedural chiptune audio (`ebiten/v2/audio`).
- **X11 / Win32 Focus Guards (`focus_linux.go`, `focus_windows.go`)**: Preserves the user's active keyboard focus (`WM_HINTS.input = False` + `_NET_WM_WINDOW_TYPE_NOTIFICATION` on X11; `WS_EX_NOACTIVATE` on Windows).
- **Docker (`golang:1.22-bookworm` + `xvfb`)**: Reproducible unit testing (`go test`) and Linux/Windows cross-compilation via `run_tests_docker.sh`.

## Running Tests & Building Binaries (Docker)
```bash
chmod +x run_tests_docker.sh
./run_tests_docker.sh
```
This runs:
- `go test -v . ./types` (`TestNativeArenaEndpoints`)
- `xvfb-run -a go test -v ./cmd/overlay` (`TestOverlayGameInitAndHelpers`)

And produces:
- `wpokemon-arena-linux-x64`
- `wpokemon-arena-win-x64.exe`
