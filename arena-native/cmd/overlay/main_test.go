package main

import (
	"os"
	"path/filepath"
	"testing"
	"time"
	"wpokemon-arena/types"
)

// Verifies overlay initialization, center spawn, direction mapping, and default round synthesis.
func TestOverlayGameInitAndHelpers(t *testing.T) {
	game, err := newOverlayGame(types.DuelPayload{
		RaidID:          "ov_1",
		DurationMs:      5000,
		AttackerOwner:   "William",
		AttackerPetName: "Pikachu",
		AttackerSpecie:  "pikachu",
		DefenderOwner:   "Raul",
		DefenderPetName: "Charmander",
		DefenderSpecie:  "charmander",
		Weather:         "rain",
		WagerCoins:      500,
	}, 1920, 1080)
	if err != nil {
		t.Fatalf("newOverlayGame failed: %v", err)
	}
	if len(game.rounds) < 4 {
		t.Fatalf("expected synthesized rounds when empty, got %d", len(game.rounds))
	}
	if game.atk.y < 140 || game.atk.y > 1030 || game.def.x < 90 || game.def.x > 1830 {
		t.Fatalf("expected spawn within screen bounds, got atk=(%.1f,%.1f) def=(%.1f,%.1f)", game.atk.x, game.atk.y, game.def.x, game.def.y)
	}
	if game.opacity != 0.15 || game.spriteScale != 0.50 {
		t.Fatalf("expected stealth-first defaults (0.50 scale, 0.15 opacity), got scale=%.2f opacity=%.2f", game.spriteScale, game.opacity)
	}
	c, sc, op, hud := advanceRevealStep(5, 1.0)
	if c != 5 || sc != 1.0 || op != 1.0 || hud != 1.0 {
		t.Fatalf("expected 5-click full reveal (5, 1.0, 1.0, 1.0), got (%d, %.2f, %.2f, %.2f)", c, sc, op, hud)
	}
	c6, sc6, op6, _ := advanceRevealStep(6, 1.0)
	if c6 != 0 || sc6 != 0.50 || op6 != 0.15 {
		t.Fatalf("expected 6th click wrap to stealth (0, 0.50, 0.15), got (%d, %.2f, %.2f)", c6, sc6, op6)
	}
	nonStealth, err := newOverlayGame(types.DuelPayload{
		RaidID: "ov_2", DurationMs: 5000, AttackerSpecie: "pikachu", DefenderSpecie: "charmander",
		Opacity: 1.0, SpriteScale: 1.0,
	}, 1920, 1080)
	if err != nil || nonStealth.revealClicks != 5 || nonStealth.opacity != 1.0 || nonStealth.spriteScale != 1.0 {
		t.Fatalf("expected non-stealth Opacity=1.0 to start at revealClicks=5, got clicks=%d opacity=%.2f scale=%.2f err=%v",
			nonStealth.revealClicks, nonStealth.opacity, nonStealth.spriteScale, err)
	}
	if !isValidPNG([]byte{0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0}) {
		t.Fatalf("expected valid PNG header to pass")
	}
	if isValidPNG([]byte("<html>error</html>000000")) {
		t.Fatalf("expected HTML payload to fail PNG validation")
	}
	tmpDir := t.TempDir()
	f1 := filepath.Join(tmpDir, "a.png")
	f2 := filepath.Join(tmpDir, "b.png")
	f3 := filepath.Join(tmpDir, "c.png")
	_ = os.WriteFile(f1, []byte("1"), 0o644)
	old := time.Now().Add(-2 * time.Hour)
	_ = os.Chtimes(f1, old, old)
	_ = os.WriteFile(f2, []byte("2"), 0o644)
	_ = os.WriteFile(f3, []byte("3"), 0o644)
	evictOldestSprites(tmpDir, 2, f3)
	if _, err := os.Stat(f1); !os.IsNotExist(err) {
		t.Fatalf("expected oldest sprite a.png to be evicted")
	}
	if directionFromVector(10, 2) != dirRight || directionFromVector(-10, 2) != dirLeft || directionFromVector(1, -10) != dirUp || directionFromVector(1, 10) != dirDown {
		t.Fatalf("directionFromVector mapping mismatch")
	}
	if elementColor("fire") != elemColors["fire"] {
		t.Fatalf("unexpected fire color")
	}
	if clampInt(150, 0, 100) != 100 || clampInt(-5, 0, 100) != 0 {
		t.Fatalf("clampInt failed bounds check")
	}
}
