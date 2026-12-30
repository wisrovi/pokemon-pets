package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"reflect"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"time"
	"wpokemon-arena/types"
)

const arenaBinaryVersion = "2.2.1"

//go:embed embed_overlay.bin
var embeddedOverlay []byte

type ArenaServer struct {
	mu               sync.Mutex
	port             int
	activeDuel       *types.DuelPayload
	companion        *types.EdgeCompanionPayload
	trailEvents      []types.TrailEvent
	trailCommands    []types.TrailVisitCommand
	activeCmd        *exec.Cmd
	companionCmd     *exec.Cmd
	bossCmd          *exec.Cmd
	duelActive       bool
	duelGen          uint64
	companionGen     uint64
	duelsReceived      int
	lastSummary        string
	lastOverlayError   string
	lastClientActivity time.Time
	onShutdown         func()
}

func (a *ArenaServer) touchClientActivity() {
	a.mu.Lock()
	a.lastClientActivity = time.Now()
	a.mu.Unlock()
}

func (a *ArenaServer) stopStaleOverlaysIfIdle(maxIdle time.Duration) bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.lastClientActivity.IsZero() || time.Since(a.lastClientActivity) <= maxIdle {
		return false
	}
	stopped := false
	if a.companionCmd != nil && a.companionCmd.Process != nil {
		_ = a.companionCmd.Process.Kill()
		a.companionCmd = nil
		stopped = true
	}
	if a.companion != nil && a.companion.Enabled {
		a.companion.Enabled = false
	}
	if a.bossCmd != nil && a.bossCmd.Process != nil {
		_ = a.bossCmd.Process.Kill()
		a.bossCmd = nil
		stopped = true
	}
	return stopped
}

func (a *ArenaServer) handleHealth(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	a.mu.Lock()
	a.lastClientActivity = time.Now()
	companionAlive := a.companionCmd != nil && a.companionCmd.Process != nil && a.companionCmd.ProcessState == nil
	lastErr := a.lastOverlayError
	a.mu.Unlock()

	w.Header().Set("Content-Type", "application/json")
	resp := map[string]any{
		"ok":             true,
		"mode":           "native-overlay",
		"platform":       runtime.GOOS,
		"version":        arenaBinaryVersion,
		"companionAlive": companionAlive,
	}
	if lastErr != "" {
		resp["lastOverlayError"] = lastErr
	}
	_ = json.NewEncoder(w).Encode(resp)
}

func (a *ArenaServer) handleStats(w http.ResponseWriter, r *http.Request) {
	a.mu.Lock()
	defer a.mu.Unlock()
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"duelsReceived": a.duelsReceived,
		"duelActive":    a.duelActive,
		"lastSummary":   a.lastSummary,
	})
}

func (a *ArenaServer) handleDuelStart(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var payload types.DuelPayload
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	dur := payload.DurationMs
	if dur < 1000 {
		dur = 5000
	}

	a.mu.Lock()
	if a.activeCmd != nil && a.activeCmd.Process != nil {
		_ = a.activeCmd.Process.Kill()
		a.activeCmd = nil
	}
	if a.companionCmd != nil && a.companionCmd.Process != nil {
		_ = a.companionCmd.Process.Kill()
		a.companionCmd = nil
	}
	if a.bossCmd != nil && a.bossCmd.Process != nil {
		_ = a.bossCmd.Process.Kill()
		a.bossCmd = nil
	}
	a.duelGen++
	gen := a.duelGen
	a.duelsReceived++
	a.duelActive = true
	a.activeDuel = &payload
	a.lastSummary = fmt.Sprintf("%s (%s) vs %s (%s) [%s]", payload.AttackerPetName, payload.AttackerOwner, payload.DefenderPetName, payload.DefenderOwner, payload.Weather)
	a.mu.Unlock()

	go func(d types.DuelPayload, durationMs int, duelGeneration uint64) {
		if cmd := a.showOverlayIfDisplay(&d, durationMs); cmd != nil {
			_ = cmd.Wait()
		} else {
			time.Sleep(time.Duration(durationMs) * time.Millisecond)
		}
		a.mu.Lock()
		if a.duelGen == duelGeneration {
			a.duelActive = false
			a.activeDuel = nil
			a.activeCmd = nil
			if a.companion != nil && a.companion.Enabled {
				a.startCompanionLocked()
			}
		}
		a.mu.Unlock()
	}(payload, dur, gen)

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"ok": true, "raidId": payload.RaidID})
}

func (a *ArenaServer) handleDuelHide(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	a.mu.Lock()
	a.duelGen++
	if a.activeCmd != nil && a.activeCmd.Process != nil {
		_ = a.activeCmd.Process.Kill()
		a.activeCmd = nil
	}
	if a.companionCmd != nil && a.companionCmd.Process != nil {
		_ = a.companionCmd.Process.Kill()
		a.companionCmd = nil
	}
	if a.bossCmd != nil && a.bossCmd.Process != nil {
		_ = a.bossCmd.Process.Kill()
		a.bossCmd = nil
	}
	a.duelActive = false
	a.activeDuel = nil
	a.mu.Unlock()
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"ok": true, "hidden": true})
}

func ensureOverlayBinary() string {
	if len(embeddedOverlay) < 1024 {
		return ""
	}
	sum := sha256.Sum256(embeddedOverlay)
	tag := hex.EncodeToString(sum[:6])
	ext := ""
	if runtime.GOOS == "windows" {
		ext = ".exe"
	}
	filename := fmt.Sprintf("wpokemon_ebiten_overlay_%s%s", tag, ext)

	var candidates []string
	if exePath, err := os.Executable(); err == nil && exePath != "" {
		candidates = append(candidates, filepath.Join(filepath.Dir(exePath), filename))
	}
	candidates = append(candidates, filepath.Join(os.TempDir(), filename))

	for _, outPath := range candidates {
		if st, err := os.Stat(outPath); err == nil && st.Size() == int64(len(embeddedOverlay)) {
			if runtime.GOOS != "windows" {
				_ = os.Chmod(outPath, 0o755)
			}
			return outPath
		}
		if err := os.WriteFile(outPath, embeddedOverlay, 0o755); err == nil {
			if runtime.GOOS != "windows" {
				_ = os.Chmod(outPath, 0o755)
			}
			return outPath
		}
	}
	return ""
}

func launchOverlayProcess(mode string, raw []byte, onExit func(errStr string)) (*exec.Cmd, string) {
	binPath := ensureOverlayBinary()
	if binPath == "" {
		return nil, "failed to extract overlay binary (check write permissions)"
	}
	cmd := exec.Command(binPath)
	if mode != "" {
		cmd.Env = append(os.Environ(), "WPOKEMON_OVERLAY_MODE="+mode)
	}
	cmd.Stdin = bytes.NewReader(raw)
	var stderrBuf bytes.Buffer
	cmd.Stderr = &stderrBuf
	if err := cmd.Start(); err != nil {
		return nil, fmt.Sprintf("failed to start overlay (%s): %v", binPath, err)
	}
	go func(c *exec.Cmd, buf *bytes.Buffer) {
		err := c.Wait()
		if err != nil && onExit != nil {
			msg := strings.TrimSpace(buf.String())
			if msg == "" {
				msg = err.Error()
			}
			if len(msg) > 240 {
				msg = msg[:240]
			}
			onExit(msg)
		}
	}(cmd, &stderrBuf)
	return cmd, ""
}

func (a *ArenaServer) showOverlayIfDisplay(d *types.DuelPayload, durationMs int) *exec.Cmd {
	hasGui := (runtime.GOOS == "windows") || (os.Getenv("DISPLAY") != "") || (os.Getenv("WAYLAND_DISPLAY") != "")
	if !hasGui {
		return nil
	}
	binPath := ensureOverlayBinary()
	if binPath == "" {
		return nil
	}
	copyDuel := *d
	copyDuel.DurationMs = durationMs
	payloadBytes, err := json.Marshal(copyDuel)
	if err != nil {
		return nil
	}
	cmd := exec.Command(binPath)
	cmd.Stdin = bytes.NewReader(payloadBytes)
	if err := cmd.Start(); err == nil {
		a.mu.Lock()
		a.activeCmd = cmd
		a.mu.Unlock()
		return cmd
	}
	return nil
}

func (a *ArenaServer) shutdown() {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.duelGen++
	if a.activeCmd != nil && a.activeCmd.Process != nil {
		_ = a.activeCmd.Process.Kill()
		a.activeCmd = nil
	}
	if a.companionCmd != nil && a.companionCmd.Process != nil {
		_ = a.companionCmd.Process.Kill()
		a.companionCmd = nil
	}
	if a.bossCmd != nil && a.bossCmd.Process != nil {
		_ = a.bossCmd.Process.Kill()
		a.bossCmd = nil
	}
	a.duelActive = false
	a.activeDuel = nil
}

func (a *ArenaServer) handleShutdown(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	a.mu.Lock()
	if a.duelActive {
		a.mu.Unlock()
		http.Error(w, "duel active", http.StatusConflict)
		return
	}
	cb := a.onShutdown
	a.mu.Unlock()
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"ok": true, "shuttingDown": true})
	if cb != nil {
		go cb()
	}
}

func (a *ArenaServer) startCompanionLocked() {
	if a.companion == nil || !a.companion.Enabled {
		a.lastOverlayError = ""
		return
	}
	a.companionGen++
	compGen := a.companionGen
	hasGui := (runtime.GOOS == "windows") || (os.Getenv("DISPLAY") != "") || (os.Getenv("WAYLAND_DISPLAY") != "")
	if !hasGui {
		a.lastOverlayError = "no GUI display detected (DISPLAY and WAYLAND_DISPLAY are empty)"
		return
	}
	raw, err := json.Marshal(a.companion)
	if err != nil {
		return
	}
	a.lastOverlayError = ""
	cmd, startErr := launchOverlayProcess("companion", raw, func(errStr string) {
		a.mu.Lock()
		if a.companionGen == compGen {
			a.lastOverlayError = errStr
			a.companionCmd = nil
		}
		a.mu.Unlock()
	})
	if startErr != "" {
		a.lastOverlayError = startErr
	} else {
		a.companionCmd = cmd
	}
}

func (a *ArenaServer) handleCompanionUpdate(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var payload types.EdgeCompanionPayload
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	if payload.Opacity <= 0 || payload.Opacity > 1 {
		payload.Opacity = 0.25
	}
	if payload.CursorGhostPx <= 0 {
		payload.CursorGhostPx = 60
	}
	if payload.Edge == "" {
		payload.Edge = "bottom"
	}
	a.mu.Lock()
	a.lastClientActivity = time.Now()
	if payload.EventsUrl == "" && a.port > 0 {
		payload.EventsUrl = fmt.Sprintf("http://127.0.0.1:%d/companion/event", a.port)
	}
	if a.companion != nil && reflect.DeepEqual(*a.companion, payload) && a.companionCmd != nil && a.companionCmd.ProcessState == nil {
		a.mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{"ok": true, "companion": payload, "unchanged": true})
		return
	}
	a.companion = &payload
	if a.companionCmd != nil && a.companionCmd.Process != nil {
		_ = a.companionCmd.Process.Kill()
		a.companionCmd = nil
	}
	if a.bossCmd != nil && a.bossCmd.Process != nil {
		_ = a.bossCmd.Process.Kill()
		a.bossCmd = nil
	}
	a.startCompanionLocked()
	lastErr := a.lastOverlayError
	a.mu.Unlock()
	w.Header().Set("Content-Type", "application/json")
	resp := map[string]any{"ok": true, "companion": payload}
	if lastErr != "" {
		resp["lastOverlayError"] = lastErr
	}
	_ = json.NewEncoder(w).Encode(resp)
}

func (a *ArenaServer) handleCompanionEvent(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var ev types.TrailEvent
	if err := json.NewDecoder(r.Body).Decode(&ev); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	if ev.ID == "" {
		ev.ID = fmt.Sprintf("trail_%d", time.Now().UnixNano())
	}
	if ev.Timestamp == "" {
		ev.Timestamp = time.Now().UTC().Format(time.RFC3339)
	}
	a.mu.Lock()
	a.trailEvents = append(a.trailEvents, ev)
	if len(a.trailEvents) > 50 {
		a.trailEvents = a.trailEvents[len(a.trailEvents)-50:]
	}
	a.mu.Unlock()
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"ok": true})
}

func (a *ArenaServer) handleCompanionEventsList(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	a.mu.Lock()
	a.lastClientActivity = time.Now()
	events := append([]types.TrailEvent(nil), a.trailEvents...)
	a.trailEvents = nil
	a.mu.Unlock()
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"events": events})
}

func (a *ArenaServer) handleCompanionTrailVisit(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var cmd types.TrailVisitCommand
	if err := json.NewDecoder(r.Body).Decode(&cmd); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	if cmd.Action != "depart" && cmd.Action != "arrive" {
		http.Error(w, "invalid action", http.StatusBadRequest)
		return
	}
	a.mu.Lock()
	a.lastClientActivity = time.Now()
	a.trailCommands = append(a.trailCommands, cmd)
	if len(a.trailCommands) > 10 {
		a.trailCommands = a.trailCommands[len(a.trailCommands)-10:]
	}
	a.mu.Unlock()
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"ok": true})
}

func (a *ArenaServer) handleCompanionCommand(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	a.mu.Lock()
	cmds := append([]types.TrailVisitCommand(nil), a.trailCommands...)
	a.trailCommands = nil
	a.mu.Unlock()
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"commands": cmds})
}

func (a *ArenaServer) handleBossInspect(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var payload types.BossInspectPayload
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	if payload.Opacity <= 0 || payload.Opacity > 1 {
		payload.Opacity = 0.18
	}
	if payload.Size < 32 || payload.Size > 128 {
		payload.Size = 52
	}
	if payload.Speed < 0.4 || payload.Speed > 3.0 {
		payload.Speed = 1.0
	}
	switch payload.Corner {
	case "top-right", "top-left", "bottom-right", "bottom-left":
	default:
		payload.Corner = "top-right"
	}
	a.mu.Lock()
	if a.bossCmd != nil && a.bossCmd.Process != nil {
		_ = a.bossCmd.Process.Kill()
		a.bossCmd = nil
	}
	if payload.Show {
		hasGui := (runtime.GOOS == "windows") || (os.Getenv("DISPLAY") != "") || (os.Getenv("WAYLAND_DISPLAY") != "")
		if hasGui {
			if raw, err := json.Marshal(payload); err == nil {
				cmd, startErr := launchOverlayProcess("boss_inspect", raw, nil)
				if startErr == "" {
					a.bossCmd = cmd
				}
			}
		}
	}
	a.mu.Unlock()
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"ok": true, "show": payload.Show})
}

func newMux(srv *ArenaServer) *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", srv.handleHealth)
	mux.HandleFunc("/stats", srv.handleStats)
	mux.HandleFunc("/duel/start", srv.handleDuelStart)
	mux.HandleFunc("/duel/hide", srv.handleDuelHide)
	mux.HandleFunc("/companion/update", srv.handleCompanionUpdate)
	mux.HandleFunc("/companion/event", srv.handleCompanionEvent)
	mux.HandleFunc("/companion/events", srv.handleCompanionEventsList)
	mux.HandleFunc("/companion/trail-visit", srv.handleCompanionTrailVisit)
	mux.HandleFunc("/companion/command", srv.handleCompanionCommand)
	mux.HandleFunc("/boss/inspect", srv.handleBossInspect)
	mux.HandleFunc("/shutdown", srv.handleShutdown)
	return mux
}

func main() {
	port := flag.Int("port", 47840, "HTTP port for wPokemon Native Arena")
	flag.Parse()
	if envPort := os.Getenv("WPOKEMON_ARENA_PORT"); envPort != "" {
		var p int
		if _, err := fmt.Sscanf(envPort, "%d", &p); err == nil && p > 0 {
			*port = p
		}
	}
	srv := &ArenaServer{port: *port, lastClientActivity: time.Now()}
	addr := fmt.Sprintf("127.0.0.1:%d", *port)
	httpSrv := &http.Server{Addr: addr, Handler: newMux(srv)}
	go func() {
		ticker := time.NewTicker(30 * time.Second)
		defer ticker.Stop()
		for range ticker.C {
			srv.stopStaleOverlaysIfIdle(3 * time.Minute)
		}
	}()
	srv.onShutdown = func() {
		srv.shutdown()
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_ = httpSrv.Shutdown(ctx)
	}

	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, os.Interrupt, syscall.SIGTERM)
	go func() {
		<-sigCh
		srv.onShutdown()
	}()

	log.Printf("wPokemon Native Arena v%s listening on http://%s", arenaBinaryVersion, addr)
	if err := httpSrv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatal(err)
	}
}
