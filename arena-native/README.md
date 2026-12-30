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
- `go test -v . ./types` (`TestCompanionUpdateEndpoint`, `TestNativeArenaEndpoints`)
- `xvfb-run -a go test -v ./cmd/overlay` (`TestBossOverlayLayoutAndDefaults`, `TestCompanion2DTrailBerriesNpcAndFriendVisit`, `TestEmbeddedWindowIconDecodes`, `TestRelativeSpriteScale`, `TestDetectWalkSheetCols`)

And produces:
- `wpokemon-arena-linux-x64`
- `wpokemon-arena-win-x64.exe`

## Installation & Manual Usage

1. Install the binary into `~/.wpokemon/bin/`:
   - **Linux:**
     ```bash
     mkdir -p ~/.wpokemon/bin
     cp wpokemon-arena-linux-x64 ~/.wpokemon/bin/wpokemon-arena
     chmod +x ~/.wpokemon/bin/wpokemon-arena
     ~/.wpokemon/bin/wpokemon-arena &
     ```
   - **Windows (PowerShell):**
     ```powershell
     New-Item -ItemType Directory -Force "$env:USERPROFILE\.wpokemon\bin" | Out-Null
     Copy-Item .\wpokemon-arena-win-x64.exe "$env:USERPROFILE\.wpokemon\bin\wpokemon-arena.exe"
     Start-Process -WindowStyle Hidden "$env:USERPROFILE\.wpokemon\bin\wpokemon-arena.exe"
     ```
2. Verify it is running (`http://127.0.0.1:47840`, customizable via `-port` or `WPOKEMON_ARENA_PORT`):
   ```bash
   curl -s http://127.0.0.1:47840/health
   # {"mode":"native-overlay","ok":true,"platform":"linux","version":"1.9.2"}
   ```
3. **In-Overlay Controls:** Battles spawn ultra-stealthy (`0.15` opacity, `0.50` scale). Click any fighter 1–5 times to progressively reveal it to `1.0` (a 6th click returns to `0.15` stealth), or click the bottom-right panic corner / press `Ctrl+Alt+H` in VS Code to hide immediately.

## Auto-Start on Boot (Background Daemon)

### Linux (`systemd --user` — Recommended)
Create a user service so `wpokemon-arena` starts automatically in the background whenever you log in and restarts on failure:

```bash
mkdir -p ~/.config/systemd/user
cat << 'EOF' > ~/.config/systemd/user/wpokemon-arena.service
[Unit]
Description=wPokemon Native Desktop Arena Background Daemon
After=graphical-session.target

[Service]
Type=simple
ExecStart=%h/.wpokemon/bin/wpokemon-arena
Restart=on-failure
RestartSec=3
PassEnvironment=DISPLAY WAYLAND_DISPLAY XAUTHORITY

[Install]
WantedBy=default.target
EOF

systemctl --user daemon-reload
systemctl --user enable --now wpokemon-arena.service
systemctl --user status wpokemon-arena.service
```

*(Alternative for desktop environments without `systemd --user` GUI env inheritance: add `~/.config/autostart/wpokemon-arena.desktop` with `Exec=/home/<your_user>/.wpokemon/bin/wpokemon-arena` and `X-GNOME-Autostart-enabled=true`.)*

### Windows (Task Scheduler — Background at Logon)
Run this once in PowerShell to start `wpokemon-arena.exe` silently in the background every time you sign in:

```powershell
$bin = "$env:USERPROFILE\.wpokemon\bin\wpokemon-arena.exe"
$action = New-ScheduledTaskAction -Execute $bin
$trigger = New-ScheduledTaskTrigger -AtLogOn
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName "wPokemonNativeArena" -Action $action -Trigger $trigger -Settings $settings -Description "wPokemon Native Desktop Arena background daemon" -Force
Start-ScheduledTask -TaskName "wPokemonNativeArena"
```
