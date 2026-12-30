package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
	"wpokemon-arena/types"
)

func TestCompanionUpdateEndpoint(t *testing.T) {
	srv := &ArenaServer{}
	mux := newMux(srv)

	body := []byte(`{"enabled":true,"petName":"Pikachu","specie":"pikachu","edge":"bottom","stealthDoor":"arena","pomodoroBubble":"⏰ 5m"}`)
	req := httptest.NewRequest(http.MethodPost, "/companion/update", bytes.NewReader(body))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d", rec.Code)
	}
	var resp map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("invalid json response: %v", err)
	}
	if resp["ok"] != true {
		t.Fatalf("expected ok=true, got %v", resp)
	}
	if srv.companion == nil || srv.companion.Opacity != 0.25 || srv.companion.CursorGhostPx != 60 {
		t.Fatalf("expected default stealth opacity=0.25 and cursorGhostPx=60, got %+v", srv.companion)
	}
}

func TestStopStaleOverlaysIfIdle(t *testing.T) {
	srv := &ArenaServer{
		lastClientActivity: time.Now().Add(-5 * time.Minute),
		companion:          &types.EdgeCompanionPayload{Enabled: true, PetName: "Pikachu", Specie: "pikachu"},
	}
	_ = srv.stopStaleOverlaysIfIdle(3 * time.Minute)
	if srv.companion.Enabled {
		t.Fatalf("expected companion.Enabled to become false when client activity is stale")
	}
}
