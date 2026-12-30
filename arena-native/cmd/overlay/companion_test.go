package main

import (
	"bytes"
	"image"
	_ "image/png"
	"testing"
	"wpokemon-arena/types"

	"github.com/hajimehoshi/ebiten/v2"
)

func TestCompanion2DTrailBerriesNpcAndFriendVisit(t *testing.T) {
	g := newCompanionGame(types.EdgeCompanionPayload{
		Enabled: true,
		Specie:  "pikachu",
		PetName: "Pikachu",
		Size:    36,
		Speed:   2.0,
		Opacity: 0.5,
		Friends: []types.CompanionFriend{{Name: "Alice", Specie: "eevee"}},
	}, 1280, 108)

	// 1. Jumps over nearby rock
	g.x = 100
	g.targetX = 200
	g.targetY = g.y
	g.props = []edgeProp{{kind: propRock, x: 132, y: g.y + 28, ttlFrames: 300}}
	for i := 0; i < 6; i++ {
		_ = g.Update()
	}
	if g.jumpTimer == 0 {
		t.Fatalf("expected companion to jump over nearby rock")
	}

	// 2. Eats 8-15 berries one by one from green bush
	g.jumpTimer = 0
	g.pauseFrames = 0
	g.perchFrames = 0
	g.x = 300
	g.targetX = 310
	g.targetY = g.y
	berries := make([][2]float32, 9)
	g.props = []edgeProp{{kind: propBerryBush, x: 310, y: g.y + 28, ttlFrames: 3600, totalBerry: 9, berries: berries}}
	_ = g.Update()
	if g.eatingIdx != 0 {
		t.Fatalf("expected companion to start eating from berry bush, eatingIdx=%d", g.eatingIdx)
	}
	g.eatCooldown = 0
	_ = g.Update()
	if len(g.props[0].berries) != 8 {
		t.Fatalf("expected 1 berry eaten (8 left), got %d", len(g.props[0].berries))
	}
	if g.eatCooldown < 72 || g.eatCooldown > 192 {
		t.Fatalf("expected next berry cooldown in 3..8s at 24 TPS (72..192 frames), got %d", g.eatCooldown)
	}

	// 3. NPC encounter finishes after 10-15s
	g.eatingIdx = -1
	g.props = nil
	g.startNpcEncounter()
	if !g.npc.active || g.npc.framesLeft < 600 || g.npc.framesLeft > 900 {
		t.Fatalf("expected NPC encounter duration 10..15s (600..900 frames), got %d", g.npc.framesLeft)
	}

	// 4. Friendly visit greets for 4s (240 frames)
	g.npc.active = false
	g.startFriendVisit()
	if !g.friend.active || g.friend.greetFrames != 240 {
		t.Fatalf("expected friend visit greetFrames=240 (4s), got %d", g.friend.greetFrames)
	}

	// 5. Visitor nameplate renders without panic when friend is active
	screen := ebiten.NewImage(1280, 108)
	g.drawVisitorNameplate(screen, g.friend.name, g.friend.x, g.friend.y, 36, 0.8)

	// 6. Idle sleep activates after 1800 idle frames, wakes after 240 nap frames or immediately on TypingActive
	g.friend.active = false
	g.idleFrames = 1799
	g.comp.TypingActive = false
	_ = g.Update()
	if !g.sleeping {
		t.Fatalf("expected companion to enter idle sleep after 1800 idle frames")
	}
	g.sleepFrames = 239
	_ = g.Update()
	if g.sleeping || g.idleFrames != 0 {
		t.Fatalf("expected companion to wake automatically after short nap")
	}
	g.sleeping = true
	g.comp.TypingActive = true
	_ = g.Update()
	if g.sleeping || g.idleFrames != 0 {
		t.Fatalf("expected companion to wake up immediately when TypingActive=true")
	}

	// 7. Outgoing trail visit hides companion behind portal door and returns cleanly
	g.startOutgoingVisit("Bob", 2)
	if !g.awayActive || g.awayPhase != "walking_out" {
		t.Fatalf("expected awayActive=true and awayPhase=walking_out, got %v %s", g.awayActive, g.awayPhase)
	}
	g.x = g.awayDoorX
	_ = g.Update()
	if g.awayPhase != "away" {
		t.Fatalf("expected awayPhase=away upon reaching door, got %s", g.awayPhase)
	}
	_ = g.Update()
	_ = g.Update()
	if g.awayPhase != "returning" {
		t.Fatalf("expected awayPhase=returning after awayFramesLeft expires, got %s", g.awayPhase)
	}
	_ = g.Update()
	if g.awayActive {
		t.Fatalf("expected awayActive=false after returning")
	}
}

func TestEmbeddedWindowIconDecodes(t *testing.T) {
	img, _, err := image.Decode(bytes.NewReader(embeddedWindowIconPNG))
	if err != nil || img == nil {
		t.Fatalf("expected embedded icon.png to decode cleanly, got err=%v", err)
	}
}

func TestRelativeSpriteScale(t *testing.T) {
	if s32 := relativeSpriteScale(32); s32 != 1.0 {
		t.Fatalf("expected 32px sprite scale=1.0, got %v", s32)
	}
	if s48 := relativeSpriteScale(48); s48 <= 1.2 {
		t.Fatalf("expected 48px sprite (e.g. Charizard) to be visibly larger than 32px, got %v", s48)
	}
}
