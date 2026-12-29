package main

import (
	"testing"
	"wpokemon-arena/types"
)

func TestCompanionJumpsRocksAndCollectsBerries(t *testing.T) {
	g := newCompanionGame(types.EdgeCompanionPayload{
		Enabled: true,
		Specie:  "pikachu",
		Size:    36,
		Speed:   2.0,
		Opacity: 0.5,
	}, 1280, 66)

	// Place a rock directly ahead and verify jump triggers
	g.x = 100
	g.props = []edgeProp{{kind: propRock, x: 132, ttlFrames: 300}}
	for i := 0; i < 6; i++ {
		_ = g.Update()
	}
	if g.jumpTimer == 0 {
		t.Fatalf("expected companion to jump over nearby rock")
	}
	if g.currentJumpOffsetY() >= 0 {
		t.Fatalf("expected negative vertical jump arc, got %v", g.currentJumpOffsetY())
	}

	// Place a berry ahead and verify companion collects it and pauses happily
	g.jumpTimer = 0
	g.pauseFrames = 0
	g.x = 200
	g.props = []edgeProp{{kind: propBerry, x: 224, ttlFrames: 300}}
	for i := 0; i < 8; i++ {
		_ = g.Update()
	}
	if len(g.props) != 0 {
		t.Fatalf("expected berry to be collected, remaining props: %d", len(g.props))
	}
	if g.pauseFrames == 0 {
		t.Fatalf("expected brief happy pause after picking up berry")
	}
	if g.bubbleText == "" || g.bubbleTimer == 0 {
		t.Fatalf("expected speech bubble when picking up berry")
	}
}
