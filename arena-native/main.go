package main

import (
	"bytes"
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
	"path/filepath"
	"runtime"
	"sync"
	"time"
	"wpokemon-arena/types"
)

//go:embed embed_overlay.bin
var embeddedOverlay []byte

type ArenaServer struct {
	mu            sync.Mutex
	activeDuel    *types.DuelPayload
	activeCmd     *exec.Cmd
	duelActive    bool
	duelsReceived int
	lastSummary   string
}

func (a *ArenaServer) handleHealth(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"ok":       true,
		"mode":     "native-overlay",
		"platform": runtime.GOOS,
	})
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
	a.duelsReceived++
	a.duelActive = true
	a.activeDuel = &payload
	a.lastSummary = fmt.Sprintf("%s (%s) vs %s (%s) [%s]", payload.AttackerPetName, payload.AttackerOwner, payload.DefenderPetName, payload.DefenderOwner, payload.Weather)
	a.mu.Unlock()

	go func(d types.DuelPayload, durationMs int) {
		a.showOverlayIfDisplay(&d, durationMs)
		time.Sleep(time.Duration(durationMs) * time.Millisecond)
		a.mu.Lock()
		a.duelActive = false
		a.activeDuel = nil
		a.mu.Unlock()
	}(payload, dur)

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"ok": true, "raidId": payload.RaidID})
}

func (a *ArenaServer) handleDuelHide(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	a.mu.Lock()
	if a.activeCmd != nil && a.activeCmd.Process != nil {
		_ = a.activeCmd.Process.Kill()
		a.activeCmd = nil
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
	outPath := filepath.Join(os.TempDir(), fmt.Sprintf("wpokemon_ebiten_overlay_%s%s", tag, ext))
	if st, err := os.Stat(outPath); err == nil && st.Size() == int64(len(embeddedOverlay)) {
		return outPath
	}
	if err := os.WriteFile(outPath, embeddedOverlay, 0o755); err != nil {
		return ""
	}
	return outPath
}

func (a *ArenaServer) showOverlayIfDisplay(d *types.DuelPayload, durationMs int) {
	hasGui := (runtime.GOOS == "windows") || (os.Getenv("DISPLAY") != "") || (os.Getenv("WAYLAND_DISPLAY") != "")
	if !hasGui {
		return
	}
	binPath := ensureOverlayBinary()
	if binPath == "" {
		return
	}
	copyDuel := *d
	copyDuel.DurationMs = durationMs
	payloadBytes, err := json.Marshal(copyDuel)
	if err != nil {
		return
	}
	cmd := exec.Command(binPath)
	cmd.Stdin = bytes.NewReader(payloadBytes)
	if err := cmd.Start(); err == nil {
		a.mu.Lock()
		a.activeCmd = cmd
		a.mu.Unlock()
		go func() { _ = cmd.Wait() }()
	}
}

func newMux(srv *ArenaServer) *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", srv.handleHealth)
	mux.HandleFunc("/stats", srv.handleStats)
	mux.HandleFunc("/duel/start", srv.handleDuelStart)
	mux.HandleFunc("/duel/hide", srv.handleDuelHide)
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
	srv := &ArenaServer{}
	addr := fmt.Sprintf("127.0.0.1:%d", *port)
	log.Printf("wPokemon Native Arena listening on http://%s", addr)
	if err := http.ListenAndServe(addr, newMux(srv)); err != nil {
		log.Fatal(err)
	}
}
