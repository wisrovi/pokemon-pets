package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"wpokemon-arena/types"
)

// Verifies /health returns 200 ok and /duel/start increments duelsReceived.
func TestNativeArenaEndpoints(t *testing.T) {
	srv := &ArenaServer{}
	mux := newMux(srv)

	reqHealth := httptest.NewRequest(http.MethodGet, "/health", nil)
	recHealth := httptest.NewRecorder()
	mux.ServeHTTP(recHealth, reqHealth)
	if recHealth.Code != http.StatusOK {
		t.Fatalf("expected 200 on /health, got %d", recHealth.Code)
	}
	var health map[string]any
	_ = json.Unmarshal(recHealth.Body.Bytes(), &health)
	if health["version"] != arenaBinaryVersion {
		t.Fatalf("expected version %q, got %v", arenaBinaryVersion, health["version"])
	}
	if alive, ok := health["companionAlive"].(bool); !ok || alive {
		t.Fatalf("expected companionAlive=false initially, got %v", health["companionAlive"])
	}

	body, _ := json.Marshal(types.DuelPayload{
		RaidID:          "test_1",
		DurationMs:      1000,
		AttackerOwner:   "William",
		AttackerPetName: "Bulbasaur",
		DefenderOwner:   "Raul",
		DefenderPetName: "Pikachu",
		Weather:         "rain",
		WagerCoins:      500,
	})
	reqDuel := httptest.NewRequest(http.MethodPost, "/duel/start", bytes.NewReader(body))
	recDuel := httptest.NewRecorder()
	mux.ServeHTTP(recDuel, reqDuel)
	if recDuel.Code != http.StatusOK {
		t.Fatalf("expected 200 on /duel/start, got %d", recDuel.Code)
	}

	reqStats := httptest.NewRequest(http.MethodGet, "/stats", nil)
	recStats := httptest.NewRecorder()
	mux.ServeHTTP(recStats, reqStats)
	var stats map[string]any
	_ = json.Unmarshal(recStats.Body.Bytes(), &stats)
	if int(stats["duelsReceived"].(float64)) != 1 {
		t.Fatalf("expected duelsReceived=1, got %v", stats["duelsReceived"])
	}

	reqShut := httptest.NewRequest(http.MethodPost, "/shutdown", nil)
	recShut := httptest.NewRecorder()
	mux.ServeHTTP(recShut, reqShut)
	if recShut.Code != http.StatusConflict {
		t.Fatalf("expected 409 Conflict on /shutdown while duelActive, got %d", recShut.Code)
	}
}
