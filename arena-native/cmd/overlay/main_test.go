package main

import (
	"testing"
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
