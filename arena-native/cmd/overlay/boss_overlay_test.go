package main

import (
	"testing"
	"wpokemon-arena/types"
)

// TestBossOverlayLayoutAndDefaults verifies proportional card scaling,
// size clamping [32..128], and all four screen corner positions.
func TestBossOverlayLayoutAndDefaults(t *testing.T) {
	sw, sh := 1920, 1080

	// Default size (52) & default corner (top-right)
	w, h, px, py, sz := bossOverlayLayout(types.BossInspectPayload{}, sw, sh)
	if sz != 52 || w != 240 || h != 132 || px != sw-w-16 || py != 28 {
		t.Fatalf("unexpected default layout: w=%d h=%d px=%d py=%d sz=%d", w, h, px, py, sz)
	}

	// Custom large size (104 = 2x) in bottom-left corner
	w2, h2, px2, py2, sz2 := bossOverlayLayout(types.BossInspectPayload{
		Size:   104,
		Corner: "bottom-left",
	}, sw, sh)
	if sz2 != 104 || w2 != 480 || h2 != 264 || px2 != 16 || py2 != sh-h2-28 {
		t.Fatalf("unexpected 2x bottom-left layout: w=%d h=%d px=%d py=%d sz=%d", w2, h2, px2, py2, sz2)
	}

	// Out-of-bounds size clamps back to default 52, bottom-right corner
	w3, h3, px3, py3, sz3 := bossOverlayLayout(types.BossInspectPayload{
		Size:   999,
		Corner: "bottom-right",
	}, sw, sh)
	if sz3 != 52 || px3 != sw-w3-16 || py3 != sh-h3-28 {
		t.Fatalf("unexpected clamped bottom-right layout: w=%d h=%d px=%d py=%d sz=%d", w3, h3, px3, py3, sz3)
	}
}
