package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/exec"
	"runtime"
	"sync"
	"time"
)

type DuelRound struct {
	Actor         string  `json:"actor"`
	Element       string  `json:"element"`
	Damage        int     `json:"damage"`
	Effectiveness float64 `json:"effectiveness"`
	AttackerHpPct int     `json:"attackerHpPct"`
	DefenderHpPct int     `json:"defenderHpPct"`
	IsCrit        bool    `json:"isCrit"`
	IsDodged      bool    `json:"isDodged"`
	IsUltimate    bool    `json:"isUltimate"`
	UltimateName  string  `json:"ultimateName"`
}

type DuelPayload struct {
	RaidID          string      `json:"raidId"`
	DurationMs      int         `json:"durationMs"`
	AttackerOwner   string      `json:"attackerOwner"`
	AttackerPetName string      `json:"attackerPetName"`
	AttackerSpecie  string      `json:"attackerSpecie"`
	DefenderOwner   string      `json:"defenderOwner"`
	DefenderPetName string      `json:"defenderPetName"`
	DefenderSpecie  string      `json:"defenderSpecie"`
	DefenderWon     bool        `json:"defenderWon"`
	Weather         string      `json:"weather"`
	WagerCoins      int         `json:"wagerCoins"`
	Rounds          []DuelRound `json:"rounds"`
	Summary         string      `json:"summary"`
}

type ArenaServer struct {
	mu            sync.Mutex
	activeDuel    *DuelPayload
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
	var payload DuelPayload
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

	go func(d DuelPayload, durationMs int) {
		// On desktop sessions with a graphical display, show an optional non-intrusive overlay notification/window
		// and hide it automatically when the duel finishes.
		showOverlayIfDisplay(&d, durationMs)
		time.Sleep(time.Duration(durationMs) * time.Millisecond)
		a.mu.Lock()
		a.duelActive = false
		a.activeDuel = nil
		a.mu.Unlock()
	}(payload, dur)

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"ok": true, "raidId": payload.RaidID})
}

func showOverlayIfDisplay(d *DuelPayload, durationMs int) {
	if runtime.GOOS == "linux" && os.Getenv("DISPLAY") != "" {
		if path, err := exec.LookPath("notify-send"); err == nil {
			_ = exec.Command(path, "-t", fmt.Sprintf("%d", durationMs), "wPokemon Native Arena", fmt.Sprintf("%s vs %s (%s)", d.AttackerPetName, d.DefenderPetName, d.Weather)).Start()
		}
	}
}

func newMux(srv *ArenaServer) *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", srv.handleHealth)
	mux.HandleFunc("/stats", srv.handleStats)
	mux.HandleFunc("/duel/start", srv.handleDuelStart)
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
