package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"image/color"
	"io"
	"math"
	"math/rand"
	"net/http"
	"os"
	"strings"
	"time"
	"wpokemon-arena/types"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"
	"golang.org/x/image/font/gofont/gobold"
)

type edgePropKind int

const (
	propRock edgePropKind = iota
	propBerryBush
	propPuddle
	propFlowers
	propLog
)

type edgeProp struct {
	kind       edgePropKind
	x          float64
	y          float64
	ttlFrames  int
	totalBerry int
	berries    [][2]float32
}

type trailFootprint struct {
	x, y float64
	life float32
}

type trailButterfly struct {
	active bool
	x, y   float64
	vx     float64
	phase  float64
	col    color.RGBA
}

type trailCloud struct {
	active bool
	x      float64
	vx     float64
}

type trailNpcEncounter struct {
	active      bool
	fleeing     bool
	name        string
	specie      string
	x, y        float64
	framesLeft  int
	nextStrike  int
	playerWon   bool
	frames      [4][]*ebiten.Image
	sparks      [][3]float64 // x, y, life
}

type trailFriendVisit struct {
	active       bool
	leaving      bool
	moving       bool
	facing       int
	flipLeft     bool
	name         string
	specie       string
	x, y         float64
	doorX        float64
	greetFrames  int
	gifted       bool
	frames       [4][]*ebiten.Image
}

type companionGame struct {
	comp        types.EdgeCompanionPayload
	scrW        int
	barH        int
	x, y        float64
	vx, vy      float64
	targetX     float64
	targetY     float64
	facing      int
	flipLeft    bool
	frame       int
	jumpTimer   int
	jumpDur     int
	pauseFrames        int
	eatCooldown        int
	eatingIdx          int
	perchFrames        int
	idleFrames         int
	sleepFrames        int
	sleeping           bool
	errorReactCooldown int
	bushCount          int
	props       []edgeProp
	footprints  []trailFootprint
	butterfly   trailButterfly
	cloud       trailCloud
	npc            trailNpcEncounter
	friend         trailFriendVisit
	awayActive     bool
	awayPhase      string // walking_out | away | returning
	awayDoorX      float64
	awayTargetName string
	awayFramesLeft int
	cmdQueue       chan types.TrailVisitCommand
	giftedToday    map[string]bool
	nextPropIn  int
	nextEventIn int
	bubbleText  string
	bubbleTimer int
	bubbleCol   color.RGBA
	face        *text.GoTextFace
	nameFace    *text.GoTextFace
	frames      [4][]*ebiten.Image
	prevFocus   uintptr
}

var companionPhrases = []string{"Focus!", "Nice code!", "Keep going!", "Ready!", "Hi!"}
var npcCandidates = []string{"meowth", "rattata", "pidgey", "gastly", "eevee"}

func newCompanionGame(comp types.EdgeCompanionPayload, scrW, barH int) *companionGame {
	if comp.Opacity <= 0 || comp.Opacity > 1 {
		comp.Opacity = 0.45
	}
	if comp.Size < 24 || comp.Size > 96 {
		comp.Size = 36
	}
	if comp.Speed < 0.4 || comp.Speed > 3.0 {
		comp.Speed = 1.2
	}
	if comp.CursorGhostPx < 0 {
		comp.CursorGhostPx = 60
	}
	minY, maxY := trailYBounds(barH, comp.Size)
	startY := (minY + maxY) * 0.5
	g := &companionGame{
		comp:        comp,
		scrW:        scrW,
		barH:        barH,
		x:           80,
		y:           startY,
		targetX:     240,
		targetY:     startY + 6,
		facing:      dirRight,
		jumpDur:     36,
		eatingIdx:   -1,
		cmdQueue:    make(chan types.TrailVisitCommand, 16),
		giftedToday: make(map[string]bool),
		nextPropIn:  45,
		nextEventIn: 240,
		bubbleCol:   color.RGBA{250, 204, 21, 255},
	}
	if src, err := text.NewGoTextFaceSource(bytes.NewReader(gobold.TTF)); err == nil {
		g.face = &text.GoTextFace{Source: src, Size: 10}
		g.nameFace = &text.GoTextFace{Source: src, Size: 12}
	}
	spritePath := resolveOrDownloadSprite(comp.Specie, comp.Specie, "", comp.PmdId)
	if spritePath != "" {
		g.frames = loadAllDirFrames(spritePath)
	}
	if comp.PomodoroBubble != "" {
		g.setBubble(comp.PomodoroBubble, color.RGBA{56, 189, 248, 255}, 240)
	} else if comp.DeepWork {
		g.setBubble("Deep Work!", color.RGBA{250, 204, 21, 255}, 140)
	} else {
		g.setBubble("Ready!", color.RGBA{250, 204, 21, 255}, 120)
	}
	if strings.HasSuffix(comp.EventsUrl, "/companion/event") {
		cmdUrl := strings.TrimSuffix(comp.EventsUrl, "/companion/event") + "/companion/command"
		go g.pollCompanionCommands(cmdUrl)
	}
	return g
}

func (g *companionGame) pollCompanionCommands(cmdUrl string) {
	client := &http.Client{Timeout: 800 * time.Millisecond}
	ticker := time.NewTicker(600 * time.Millisecond)
	defer ticker.Stop()
	for range ticker.C {
		resp, err := client.Get(cmdUrl)
		if err != nil || resp == nil {
			continue
		}
		var body struct {
			Commands []types.TrailVisitCommand `json:"commands"`
		}
		if json.NewDecoder(resp.Body).Decode(&body) == nil {
			for _, cmd := range body.Commands {
				select {
				case g.cmdQueue <- cmd:
				default:
				}
			}
		}
		_ = resp.Body.Close()
	}
}

func trailYBounds(barH, sizePx int) (float64, float64) {
	maxY := float64(barH) - float64(sizePx) - 4
	minY := math.Max(20, maxY-18)
	if minY > maxY {
		minY = maxY
	}
	return minY, maxY
}

func (g *companionGame) setBubble(txt string, iconCol color.RGBA, frames int) {
	g.bubbleText = txt
	g.bubbleCol = iconCol
	g.bubbleTimer = frames
}

func (g *companionGame) emitTrailEvent(kind, detail string, goldDelta, xpDelta int) {
	if g.comp.EventsUrl == "" {
		return
	}
	ev := types.TrailEvent{
		Kind:      kind,
		Detail:    detail,
		GoldDelta: goldDelta,
		XpDelta:   xpDelta,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
	}
	go func() {
		raw, err := json.Marshal(ev)
		if err != nil {
			return
		}
		client := &http.Client{Timeout: 800 * time.Millisecond}
		resp, err := client.Post(g.comp.EventsUrl, "application/json", bytes.NewReader(raw))
		if err == nil && resp != nil {
			_ = resp.Body.Close()
		}
	}()
}

func (g *companionGame) pickNewWaypoint() {
	minY, maxY := trailYBounds(g.barH, g.comp.Size)
	span := 90.0 + float64(rand.Intn(280))
	dir := 1.0
	if rand.Intn(2) == 0 {
		dir = -1.0
	}
	tx := g.x + dir*span
	tx = math.Max(24, math.Min(float64(g.scrW-64), tx))
	ty := minY + rand.Float64()*math.Max(1, maxY-minY)
	g.targetX = tx
	g.targetY = ty
}

func (g *companionGame) spawnRandomProp() {
	if len(g.props) >= 3 || g.scrW < 240 {
		return
	}
	minY, maxY := trailYBounds(g.barH, g.comp.Size)
	px := 60.0 + rand.Float64()*float64(g.scrW-120)
	py := minY + float64(g.comp.Size)*0.78 + rand.Float64()*math.Max(1, maxY-minY)

	roll := rand.Intn(10)
	var p edgeProp
	p.x = px
	p.y = py
	p.ttlFrames = 1400
	switch {
	case roll < 3:
		p.kind = propBerryBush
		count := 8 + rand.Intn(8) // 8..15 red berries
		p.totalBerry = count
		p.berries = make([][2]float32, 0, count)
		for i := 0; i < count; i++ {
			bx := float32(-9 + rand.Intn(19))
			by := float32(-14 + rand.Intn(10))
			p.berries = append(p.berries, [2]float32{bx, by})
		}
		p.ttlFrames = 3600
	case roll < 5 || (g.comp.HasCodeErrors && roll < 7):
		p.kind = propPuddle
	case roll < 7:
		p.kind = propFlowers
	case roll < 9:
		p.kind = propRock
	default:
		p.kind = propLog
	}
	g.props = append(g.props, p)
}

func (g *companionGame) startNpcEncounter() {
	if g.npc.active || g.friend.active {
		return
	}
	g.sleeping = false
	g.idleFrames = 0
	g.sleepFrames = 0
	specie := npcCandidates[rand.Intn(len(npcCandidates))]
	sideX := 16.0
	if g.x < float64(g.scrW)*0.5 {
		sideX = float64(g.scrW - 56)
	}
	g.npc = trailNpcEncounter{
		active:     true,
		name:       specie,
		specie:     specie,
		x:          sideX,
		y:          g.y,
		framesLeft: 600 + rand.Intn(301), // 10..15s at 60 FPS
		nextStrike: 45,
		playerWon:  rand.Intn(100) < 98, // 200% power advantage
	}
	if path := resolveOrDownloadSprite(specie, specie, "", ""); path != "" {
		g.npc.frames = loadAllDirFrames(path)
	}
	g.setBubble("!", color.RGBA{249, 115, 22, 255}, 90)
}

func (g *companionGame) startFriendVisit() {
	if g.friend.active || g.npc.active || g.awayActive || len(g.comp.Friends) == 0 {
		return
	}
	f := g.comp.Friends[rand.Intn(len(g.comp.Friends))]
	if g.comp.EventsUrl != "" {
		g.emitTrailEvent("friend_visit_request", f.Name, 0, 0)
		return
	}
	g.startIncomingVisit(f, 240)
}

func (g *companionGame) startIncomingVisit(f types.CompanionFriend, greetFrames int) {
	if g.friend.active || g.npc.active {
		return
	}
	if greetFrames <= 0 {
		greetFrames = 240
	}
	g.sleeping = false
	g.idleFrames = 0
	g.sleepFrames = 0
	doorX := 28.0
	if g.x < float64(g.scrW)*0.5 {
		doorX = float64(g.scrW - 68)
	}
	g.friend = trailFriendVisit{
		active:      true,
		name:        f.Name,
		specie:      f.Specie,
		x:           doorX,
		doorX:       doorX,
		y:           g.y,
		greetFrames: greetFrames,
	}
	if path := resolveOrDownloadSprite(f.Specie, f.Specie, "", f.PmdId); path != "" {
		g.friend.frames = loadAllDirFrames(path)
	}
}

func (g *companionGame) startOutgoingVisit(targetName string, durationFrames int) {
	if g.awayActive {
		return
	}
	if durationFrames <= 0 {
		durationFrames = 288 // ~12s at 24 TPS
	}
	g.sleeping = false
	g.idleFrames = 0
	g.sleepFrames = 0
	g.eatingIdx = -1
	g.npc.active = false
	doorX := float64(g.scrW - 68)
	if g.x < float64(g.scrW)*0.5 {
		doorX = 28.0
	}
	g.awayActive = true
	g.awayPhase = "walking_out"
	g.awayDoorX = doorX
	g.awayTargetName = targetName
	g.awayFramesLeft = durationFrames
	if targetName != "" {
		g.setBubble("-> "+targetName, color.RGBA{56, 189, 248, 255}, 90)
	}
}

func (g *companionGame) currentJumpOffsetY() float64 {
	if g.jumpTimer <= 0 || g.jumpDur <= 0 {
		return 0
	}
	progress := 1.0 - float64(g.jumpTimer)/float64(g.jumpDur)
	return -22.0 * math.Sin(progress*math.Pi)
}

func (g *companionGame) Update() error {
	g.frame++
	for {
		select {
		case cmd := <-g.cmdQueue:
			durFrames := int(float64(cmd.DurationMs) * 24.0 / 1000.0)
			if cmd.Action == "depart" {
				g.startOutgoingVisit(cmd.TargetName, durFrames)
			} else if cmd.Action == "arrive" && cmd.FriendName != "" {
				g.startIncomingVisit(types.CompanionFriend{
					Name:   cmd.FriendName,
					Specie: cmd.FriendSpecie,
					PmdId:  cmd.FriendPmdId,
				}, durFrames)
			}
		default:
			goto drainedCmds
		}
	}
drainedCmds:
	if g.frame == 1 || g.frame == 2 || g.frame == 4 {
		enforceNoFocus(g.prevFocus, "wPokemon El Sendero")
	}
	if g.bubbleTimer > 0 {
		g.bubbleTimer--
	}
	if g.jumpTimer > 0 {
		g.jumpTimer--
	}
	if g.errorReactCooldown > 0 {
		g.errorReactCooldown--
	}

	// Fade footprints
	keptFp := g.footprints[:0]
	for _, fp := range g.footprints {
		fp.life -= 0.025
		if fp.life > 0 {
			keptFp = append(keptFp, fp)
		}
	}
	g.footprints = keptFp

	// Ambient butterfly / cloud
	if !g.butterfly.active && !g.comp.TypingActive && rand.Intn(900) == 0 {
		minY, _ := trailYBounds(g.barH, g.comp.Size)
		g.butterfly = trailButterfly{
			active: true,
			x:      10,
			y:      minY,
			vx:     1.3,
			col:    color.RGBA{250, 204, 21, 255},
		}
	}
	if g.butterfly.active {
		g.butterfly.x += g.butterfly.vx
		g.butterfly.phase += 0.14
		g.butterfly.y += math.Sin(g.butterfly.phase) * 0.7
		if g.butterfly.x > float64(g.scrW) {
			g.butterfly.active = false
		}
	}
	if !g.cloud.active && rand.Intn(1400) == 0 {
		g.cloud = trailCloud{active: true, x: -60, vx: 0.7}
	}
	if g.cloud.active {
		g.cloud.x += g.cloud.vx
		if g.cloud.x > float64(g.scrW+80) {
			g.cloud.active = false
		}
	}

	// Spawn props & special events (5% NPC encounter, 15% friend visit)
	if g.nextPropIn > 0 {
		g.nextPropIn--
	} else {
		g.spawnRandomProp()
		g.nextPropIn = 120 + rand.Intn(140)
	}

	if g.nextEventIn > 0 {
		g.nextEventIn--
	} else if !g.comp.TypingActive && !g.npc.active && !g.friend.active && g.eatingIdx < 0 {
		roll := rand.Intn(100)
		if roll < 5 {
			g.startNpcEncounter()
		} else if roll < 20 && len(g.comp.Friends) > 0 {
			g.startFriendVisit()
		}
		g.nextEventIn = 360 + rand.Intn(360)
	}

	// Outgoing visit through portal door (exclusive presence rule)
	if g.awayActive {
		return g.updateOutgoingVisit()
	}

	// Active NPC encounter (10-15s)
	if g.npc.active {
		return g.updateNpcEncounter()
	}

	// Active friendly team visit (4s)
	if g.friend.active {
		return g.updateFriendVisit()
	}

	// Active berry-bush eating (1 berry every 3-8s)
	if g.eatingIdx >= 0 && g.eatingIdx < len(g.props) && g.props[g.eatingIdx].kind == propBerryBush {
		g.idleFrames = 0
		g.sleeping = false
		return g.updateBerryEating()
	}

	// Idle sleep ("Zzz") nap when inactive; wakes on typing or after ~10s so El Sendero stays alive
	if g.comp.TypingActive {
		g.idleFrames = 0
		g.sleepFrames = 0
		g.sleeping = false
	} else if g.sleeping {
		g.sleepFrames++
		if g.sleepFrames >= 240 {
			g.sleeping = false
			g.idleFrames = 0
			g.sleepFrames = 0
		} else {
			g.facing = dirDown
			g.flipLeft = false
			if g.bubbleTimer == 0 && (g.frame%120 == 0) {
				g.setBubble("Zzz", color.RGBA{148, 163, 184, 255}, 90)
			}
			return nil
		}
	} else {
		g.idleFrames++
		if g.idleFrames >= 1800 {
			g.sleeping = true
			g.sleepFrames = 0
			g.facing = dirDown
			g.flipLeft = false
			if g.bubbleTimer == 0 {
				g.setBubble("Zzz", color.RGBA{148, 163, 184, 255}, 90)
			}
			return nil
		}
	}

	// Subtle coding-error reaction (rate-limited ~60s)
	if g.comp.HasCodeErrors && g.errorReactCooldown == 0 && g.bubbleTimer == 0 && rand.Intn(480) == 0 {
		g.setBubble("Check!", color.RGBA{248, 113, 113, 255}, 90)
		g.errorReactCooldown = 1440
	}

	// Regular 2D wandering with random waypoints
	if g.pauseFrames > 0 {
		g.pauseFrames--
		g.facing = dirDown
		g.flipLeft = false
		return nil
	}
	if g.perchFrames > 0 {
		g.perchFrames--
		g.facing = dirDown
		return nil
	}

	// Look at nearby cursor gently
	cx, cy := ebiten.CursorPosition()
	if math.Hypot(float64(cx)-g.x, float64(cy)-g.y) < 105 && rand.Intn(180) == 0 {
		g.pauseFrames = 50
		g.facing = dirDown
		if g.bubbleTimer == 0 {
			g.setBubble("Hi!", color.RGBA{56, 189, 248, 255}, 90)
		}
		return nil
	}

	// Check if a berry bush is nearby to approach and eat
	for i := range g.props {
		if g.props[i].kind == propBerryBush && len(g.props[i].berries) > 0 {
			if math.Abs(g.x-g.props[i].x) < 420 {
				g.targetX = g.props[i].x - 14
				g.targetY = g.props[i].y - float64(g.comp.Size)*0.75
				break
			}
		}
	}

	dx := g.targetX - g.x
	dy := g.targetY - g.y
	dist := math.Hypot(dx, dy)
	if dist < 6 {
		g.pickNewWaypoint()
		if rand.Intn(3) == 0 {
			g.pauseFrames = 45 + rand.Intn(60)
			if g.bubbleTimer == 0 {
				msg := companionPhrases[rand.Intn(len(companionPhrases))]
				if g.comp.DeepWork && rand.Intn(2) == 0 {
					msg = "Deep Work!"
				}
				g.setBubble(msg, color.RGBA{250, 204, 21, 255}, 120)
			}
		}
	} else {
		speed := g.comp.Speed
		if g.comp.TypingActive {
			speed *= 0.45
		}
		g.vx = (dx / dist) * speed
		g.vy = (dy / dist) * speed
		g.x += g.vx
		g.y += g.vy

		if math.Abs(g.vx) >= math.Abs(g.vy) {
			g.facing = dirRight
			g.flipLeft = g.vx < 0
		} else if g.vy > 0 {
			g.facing = dirDown
			g.flipLeft = false
		} else {
			g.facing = dirUp
			g.flipLeft = false
		}

		if g.frame%14 == 0 && g.jumpTimer == 0 {
			g.footprints = append(g.footprints, trailFootprint{
				x:    g.x + float64(g.comp.Size)*0.45,
				y:    g.y + float64(g.comp.Size)*0.92,
				life: 0.9,
			})
		}
		if g.jumpTimer == 0 && rand.Intn(180) == 0 {
			g.jumpTimer = g.jumpDur
		}
	}

	// Interact with props
	centerX := g.x + float64(g.comp.Size)*0.5
	kept := g.props[:0]
	for i := range g.props {
		p := &g.props[i]
		p.ttlFrames--
		if p.ttlFrames <= 0 {
			continue
		}
		d := math.Abs(centerX - p.x)
		switch p.kind {
		case propBerryBush:
			if d < 24 && len(p.berries) > 0 && g.eatingIdx < 0 {
				g.eatingIdx = len(kept)
				g.eatCooldown = 45
				g.facing = dirDown
				g.flipLeft = false
			}
		case propPuddle:
			if d < 14 && g.jumpTimer == 0 && rand.Intn(40) == 0 {
				g.jumpTimer = g.jumpDur
				g.setBubble("Splash!", color.RGBA{56, 189, 248, 255}, 65)
			}
		case propFlowers:
			if d < 16 && g.pauseFrames == 0 && rand.Intn(90) == 0 {
				g.pauseFrames = 65
				if rand.Intn(3) == 0 {
					g.jumpTimer = 14
					g.setBubble("Achoo!", color.RGBA{244, 114, 182, 255}, 75)
				} else {
					g.setBubble("Sniff...", color.RGBA{74, 222, 128, 255}, 75)
				}
			}
		case propRock, propLog:
			if d < 36 && g.jumpTimer == 0 {
				if p.kind == propLog && rand.Intn(3) == 0 {
					g.perchFrames = 120
					g.setBubble("Lookout!", color.RGBA{250, 204, 21, 255}, 95)
				} else {
					g.jumpTimer = g.jumpDur
					g.setBubble("Hop!", color.RGBA{56, 189, 248, 255}, 55)
				}
			}
		}
		kept = append(kept, *p)
	}
	g.props = kept
	return nil
}

func (g *companionGame) updateBerryEating() error {
	p := &g.props[g.eatingIdx]
	g.facing = dirDown
	g.flipLeft = false
	if len(p.berries) == 0 {
		g.eatingIdx = -1
		g.bushCount++
		g.pauseFrames = 60
		g.setBubble("Full!", color.RGBA{74, 222, 128, 255}, 95)
		g.emitTrailEvent("berries", fmt.Sprintf("%s ate %d berries on El Sendero", g.comp.PetName, p.totalBerry), 0, 5)
		if g.bushCount%3 == 0 {
			g.emitTrailEvent("souvenir", fmt.Sprintf("%s found a Trail Souvenir!", g.comp.PetName), 25, 10)
		}
		p.ttlFrames = 90
		return nil
	}
	if g.eatCooldown > 0 {
		g.eatCooldown--
		return nil
	}
	// Eat 1 red berry every 3..8 seconds (72..192 frames at 24 TPS)
	p.berries = p.berries[:len(p.berries)-1]
	remaining := len(p.berries)
	eaten := p.totalBerry - remaining
	g.jumpTimer = 14
	g.setBubble(fmt.Sprintf("%d/%d Yum!", eaten, p.totalBerry), color.RGBA{244, 63, 94, 255}, 105)
	g.eatCooldown = 72 + rand.Intn(121)
	return nil
}

func (g *companionGame) updateNpcEncounter() error {
	// Fade sparks
	keptSparks := g.npc.sparks[:0]
	for _, sp := range g.npc.sparks {
		sp[2] -= 0.06
		if sp[2] > 0 {
			keptSparks = append(keptSparks, sp)
		}
	}
	g.npc.sparks = keptSparks

	if g.npc.fleeing {
		if g.npc.x < g.x {
			g.npc.x -= 2.8
		} else {
			g.npc.x += 2.8
		}
		if g.npc.x < -40 || g.npc.x > float64(g.scrW+40) {
			g.npc.active = false
		}
		return nil
	}

	targetX := g.x + 48
	if g.npc.x < g.x {
		targetX = g.x - 48
	}
	if math.Abs(g.npc.x-targetX) > 3 {
		if g.npc.x < targetX {
			g.npc.x += 1.8
		} else {
			g.npc.x -= 1.8
		}
		return nil
	}

	g.facing = dirRight
	g.flipLeft = g.npc.x < g.x
	g.npc.framesLeft--
	if g.npc.nextStrike > 0 {
		g.npc.nextStrike--
	} else {
		g.jumpTimer = 16
		midX := (g.x + g.npc.x) * 0.5
		g.npc.sparks = append(g.npc.sparks, [3]float64{midX, g.y + 10, 1.0})
		g.npc.nextStrike = 90 + rand.Intn(50)
	}

	if g.npc.framesLeft <= 0 {
		g.npc.fleeing = true
		g.facing = dirDown
		g.flipLeft = false
		if g.npc.playerWon {
			g.jumpTimer = 20
			g.setBubble("Win! +5G", color.RGBA{250, 204, 21, 255}, 150)
			g.emitTrailEvent("npc_win", fmt.Sprintf("%s defeated wild %s on El Sendero!", g.comp.PetName, g.npc.name), 5, 10)
		} else {
			g.setBubble("Escaped!", color.RGBA{148, 163, 184, 255}, 120)
		}
	}
	return nil
}

func (g *companionGame) updateOutgoingVisit() error {
	switch g.awayPhase {
	case "walking_out":
		dx := g.awayDoorX - g.x
		if math.Abs(dx) <= 4 {
			g.x = g.awayDoorX
			g.awayPhase = "away"
			g.bubbleTimer = 0
			return nil
		}
		g.facing = dirRight
		g.flipLeft = dx < 0
		if dx > 0 {
			g.x += 2.0
		} else {
			g.x -= 2.0
		}
	case "away":
		g.awayFramesLeft--
		if g.awayFramesLeft <= 0 {
			g.awayPhase = "returning"
		}
	case "returning":
		g.awayActive = false
		g.awayPhase = ""
		g.facing = dirDown
		g.flipLeft = false
		g.jumpTimer = 16
		g.setBubble("Back!", color.RGBA{74, 222, 128, 255}, 90)
	}
	return nil
}

func (g *companionGame) updateFriendVisit() error {
	if g.friend.leaving {
		g.friend.moving = true
		g.friend.facing = dirRight
		doorX := g.friend.doorX
		if doorX <= 0 {
			doorX = -40
		}
		if math.Abs(g.friend.x-doorX) <= 4 {
			g.friend.active = false
			return nil
		}
		if g.friend.x > doorX {
			g.friend.x -= 1.6
			g.friend.flipLeft = true
		} else {
			g.friend.x += 1.6
			g.friend.flipLeft = false
		}
		return nil
	}

	meetX := g.x + 36
	if g.friend.x < g.x {
		meetX = g.x - 36
	}
	if math.Abs(g.friend.x-meetX) > 4 {
		g.friend.moving = true
		g.friend.facing = dirRight
		if g.friend.x < meetX {
			g.friend.x += 1.5
			g.friend.flipLeft = false
		} else {
			g.friend.x -= 1.5
			g.friend.flipLeft = true
		}
		g.facing = dirRight
		g.flipLeft = g.friend.x < g.x
		return nil
	}

	g.friend.moving = true
	g.friend.facing = dirDown
	g.friend.flipLeft = false
	g.facing = dirDown
	g.flipLeft = false
	if g.friend.greetFrames == 240 {
		if !g.giftedToday[g.friend.name] {
			g.giftedToday[g.friend.name] = true
			g.friend.gifted = true
			g.setBubble(fmt.Sprintf("Hi %s! +10G", g.friend.name), color.RGBA{74, 222, 128, 255}, 220)
			g.emitTrailEvent("friend_visit", fmt.Sprintf("%s visited and gifted +10G!", g.friend.name), 10, 5)
		} else {
			g.setBubble(fmt.Sprintf("Hi %s!", g.friend.name), color.RGBA{56, 189, 248, 255}, 220)
			g.emitTrailEvent("friend_visit", fmt.Sprintf("%s stopped by to say hello!", g.friend.name), 0, 5)
		}
	}
	g.friend.greetFrames--
	if g.friend.greetFrames <= 0 {
		g.friend.leaving = true
	}
	return nil
}

func rgbaAlpha(r, g, b uint8, alpha float32) color.RGBA {
	if alpha < 0 {
		alpha = 0
	}
	if alpha > 1 {
		alpha = 1
	}
	return color.RGBA{
		R: uint8(float32(r) * alpha),
		G: uint8(float32(g) * alpha),
		B: uint8(float32(b) * alpha),
		A: uint8(255.0 * alpha),
	}
}

func (g *companionGame) drawProp(screen *ebiten.Image, p edgeProp, alpha float32) {
	px := float32(p.x)
	py := float32(p.y)
	switch p.kind {
	case propRock:
		vector.DrawFilledCircle(screen, px, py-2, 8, rgbaAlpha(71, 85, 105, alpha*0.45), false)
		vector.DrawFilledCircle(screen, px-3, py-5, 6, rgbaAlpha(100, 116, 139, alpha), false)
		vector.DrawFilledCircle(screen, px+3, py-4, 5, rgbaAlpha(100, 116, 139, alpha), false)
		vector.DrawFilledCircle(screen, px-1, py-7, 5, rgbaAlpha(148, 163, 184, alpha), false)
	case propLog:
		vector.DrawFilledCircle(screen, px-10, py-4, 4, rgbaAlpha(120, 53, 15, alpha), false)
		vector.DrawFilledRect(screen, px-10, py-8, 20, 8, rgbaAlpha(120, 53, 15, alpha), false)
		vector.DrawFilledCircle(screen, px+10, py-4, 4, rgbaAlpha(146, 64, 14, alpha), false)
		vector.DrawFilledRect(screen, px-8, py-7, 16, 2, rgbaAlpha(180, 83, 9, alpha*0.75), false)
	case propPuddle:
		vector.DrawFilledCircle(screen, px-5, py-3, 7, rgbaAlpha(56, 189, 248, alpha*0.55), false)
		vector.DrawFilledCircle(screen, px+4, py-3, 6, rgbaAlpha(56, 189, 248, alpha*0.55), false)
		vector.DrawFilledCircle(screen, px-1, py-3, 5, rgbaAlpha(186, 230, 253, alpha*0.65), false)
	case propFlowers:
		sway := float32(math.Sin(float64(g.frame)*0.08)) * 1.1
		vector.DrawFilledCircle(screen, px, py-3, 6, rgbaAlpha(22, 163, 74, alpha*0.85), false)
		vector.DrawFilledCircle(screen, px-4+sway, py-8, 2.5, rgbaAlpha(250, 204, 21, alpha), false)
		vector.DrawFilledCircle(screen, px+3+sway, py-9, 2.5, rgbaAlpha(244, 114, 182, alpha), false)
		vector.DrawFilledCircle(screen, px+sway, py-11, 2.2, rgbaAlpha(251, 146, 60, alpha), false)
	case propBerryBush:
		// Ground shadow + organic leafy canopy
		vector.DrawFilledCircle(screen, px, py-1, 13, rgbaAlpha(15, 23, 42, alpha*0.30), false)
		vector.DrawFilledCircle(screen, px-7, py-8, 9, rgbaAlpha(21, 128, 61, alpha), false)
		vector.DrawFilledCircle(screen, px+7, py-8, 9, rgbaAlpha(21, 128, 61, alpha), false)
		vector.DrawFilledCircle(screen, px, py-12, 11, rgbaAlpha(22, 163, 74, alpha), false)
		vector.DrawFilledCircle(screen, px-4, py-14, 7, rgbaAlpha(34, 197, 94, alpha), false)
		vector.DrawFilledCircle(screen, px+5, py-13, 6, rgbaAlpha(74, 222, 128, alpha*0.85), false)
		for _, b := range p.berries {
			vector.DrawFilledCircle(screen, px+b[0], py+b[1], 2.0, rgbaAlpha(220, 38, 38, alpha), false)
			vector.DrawFilledCircle(screen, px+b[0]-0.6, py+b[1]-0.6, 0.8, rgbaAlpha(254, 202, 202, alpha), false)
		}
	}
}

func relativeSpriteScale(fh int) float64 {
	if fh <= 0 {
		return 1.0
	}
	return math.Max(0.88, math.Min(1.32, float64(fh)/32.0))
}

func (g *companionGame) drawSprite(screen *ebiten.Image, frames [4][]*ebiten.Image, x, y, jumpY float64, dirRow int, flipLeft, moving bool, alpha float32) float64 {
	return g.drawSpriteScaled(screen, frames, x, y, jumpY, dirRow, flipLeft, moving, alpha, 1.0)
}

func (g *companionGame) drawSpriteScaled(screen *ebiten.Image, frames [4][]*ebiten.Image, x, y, jumpY float64, dirRow int, flipLeft, moving bool, alpha float32, extraScale float64) float64 {
	if extraScale <= 0 {
		extraScale = 1.0
	}
	if dirRow == dirRight && flipLeft && len(frames[dirLeft]) > 0 {
		dirRow = dirLeft
		flipLeft = false
	}
	rowFrames := frames[dirRow]
	if len(rowFrames) == 0 {
		rowFrames = frames[dirDown]
	}
	if len(rowFrames) == 0 {
		return float64(g.comp.Size)
	}
	col := 0
	if moving {
		col = (g.frame / 5) % len(rowFrames)
	} else if !g.sleeping && len(rowFrames) > 1 {
		col = (g.frame / 18) % 2
	}
	sub := rowFrames[col]
	if sub == nil {
		return float64(g.comp.Size)
	}
	fw := sub.Bounds().Dx()
	fh := sub.Bounds().Dy()
	// Subtle 2D perspective scale (0.90..1.0)
	minY, maxY := trailYBounds(g.barH, g.comp.Size)
	depthT := 1.0
	if maxY > minY {
		depthT = 0.90 + 0.10*((y-minY)/(maxY-minY))
	}
	idleBreath := 0.0
	if !moving && jumpY == 0 && (g.frame/30)%2 == 1 {
		idleBreath = -1.0
	}
	targetH := float64(g.comp.Size) * relativeSpriteScale(fh) * depthT * extraScale
	scale := targetH / float64(max(1, fh))
	targetW := float64(fw) * scale
	feetAlignY := float64(g.comp.Size) - targetH
	op := &ebiten.DrawImageOptions{}
	if flipLeft {
		op.GeoM.Scale(-scale, scale)
		op.GeoM.Translate(x+targetW, y+feetAlignY+jumpY+idleBreath)
	} else {
		op.GeoM.Scale(scale, scale)
		op.GeoM.Translate(x, y+feetAlignY+jumpY+idleBreath)
	}
	op.ColorScale.Scale(alpha, alpha, alpha, alpha)
	screen.DrawImage(sub, op)
	return targetW
}

func (g *companionGame) Draw(screen *ebiten.Image) {
	screen.Fill(color.RGBA{0, 0, 0, 0})

	cx, cy := ebiten.CursorPosition()
	dist := math.Hypot(float64(cx)-(g.x+16), float64(cy)-(g.y+16))
	alpha := float32(g.comp.Opacity)
	if g.comp.CursorGhostPx > 0 && dist < float64(g.comp.CursorGhostPx) {
		alpha = 0.08
	}

	if g.cloud.active {
		vector.DrawFilledCircle(screen, float32(g.cloud.x+20), float32(g.barH-18), 16, rgbaAlpha(15, 23, 42, alpha*0.18), false)
		vector.DrawFilledCircle(screen, float32(g.cloud.x+42), float32(g.barH-18), 14, rgbaAlpha(15, 23, 42, alpha*0.18), false)
	}

	for _, fp := range g.footprints {
		vector.DrawFilledCircle(screen, float32(fp.x), float32(fp.y), 1.2, rgbaAlpha(148, 163, 184, alpha*fp.life*0.55), false)
	}

	for _, p := range g.props {
		g.drawProp(screen, p, alpha)
	}

	if g.butterfly.active {
		bx := float32(g.butterfly.x)
		by := float32(g.butterfly.y)
		wingSpan := float32(2.0 + math.Abs(math.Sin(float64(g.frame)*0.35))*2.0)
		bCol := rgbaAlpha(g.butterfly.col.R, g.butterfly.col.G, g.butterfly.col.B, alpha)
		vector.DrawFilledCircle(screen, bx-1, by, wingSpan, bCol, false)
		vector.DrawFilledCircle(screen, bx+2, by-1, wingSpan*0.85, bCol, false)
	}

	if g.friend.active {
		if g.friend.doorX > 0 {
			g.drawPortalDoor(screen, g.friend.doorX, g.friend.y, "", alpha)
		}
		friendJumpY := 0.0
		if !g.friend.leaving && g.friend.greetFrames > 150 && g.friend.greetFrames < 240 {
			friendJumpY = -math.Abs(math.Sin(float64(g.frame)*0.24)) * 5.0
		}
		friendW := g.drawSprite(screen, g.friend.frames, g.friend.x, g.friend.y, friendJumpY, g.friend.facing, g.friend.flipLeft, g.friend.moving, alpha)
		g.drawVisitorNameplate(screen, g.friend.name, g.friend.x, g.friend.y+friendJumpY, friendW, alpha)
		if g.friend.gifted {
			gx := float32((g.x+g.friend.x)*0.5 + friendW*0.5)
			gy := float32(g.y+float64(g.comp.Size)*0.65) - float32(math.Abs(math.Sin(float64(g.frame)*0.22))*4.0)
			vector.DrawFilledCircle(screen, gx, gy, 3.2, rgbaAlpha(250, 204, 21, alpha), false)
			vector.StrokeCircle(screen, gx, gy, 4.6, 1.0, rgbaAlpha(254, 240, 138, alpha*0.8), true)
		}
	}
	if g.npc.active {
		npcFlip := g.npc.x > g.x
		if g.npc.fleeing {
			npcFlip = g.npc.x < float64(g.scrW)*0.5
		}
		npcJumpY := 0.0
		if !g.npc.fleeing && math.Abs(g.npc.x-g.x) < 60 {
			npcJumpY = -math.Abs(math.Sin(float64(g.frame)*0.22)) * 3.5
		}
		npcW := g.drawSpriteScaled(screen, g.npc.frames, g.npc.x, g.npc.y, npcJumpY, dirRight, npcFlip, true, alpha, 0.72)
		wildLabel := "Wild"
		if len(g.npc.name) > 0 {
			wildLabel = "Wild " + strings.ToUpper(g.npc.name[:1]) + g.npc.name[1:]
		}
		npcTopOffset := float64(g.comp.Size) * (1.0 - 0.72)
		g.drawNameplate(screen, wildLabel, g.npc.x, g.npc.y+npcTopOffset+npcJumpY, npcW, alpha, color.RGBA{249, 115, 22, 255})
		for _, sp := range g.npc.sparks {
			vector.DrawFilledCircle(screen, float32(sp[0]), float32(sp[1]), 2.5, rgbaAlpha(250, 204, 21, alpha*float32(sp[2])), false)
		}
	}

	if g.awayActive {
		g.drawPortalDoor(screen, g.awayDoorX, g.y, g.awayTargetName, alpha)
	}
	if !(g.awayActive && g.awayPhase == "away") {
		moving := !g.sleeping && (g.eatingIdx >= 0 || (g.pauseFrames == 0 && g.perchFrames == 0 && !g.friend.active))
		targetW := g.drawSprite(screen, g.frames, g.x, g.y, g.currentJumpOffsetY(), g.facing, g.flipLeft, moving, alpha)
		if g.comp.Aura != "" && g.comp.Aura != "none" {
			g.drawCompanionAura(screen, g.x, g.y+g.currentJumpOffsetY(), targetW, alpha)
		}

		if g.bubbleTimer > 0 && g.bubbleText != "" && g.face != nil {
			tw, _ := text.Measure(g.bubbleText, g.face, 0)
			bw := float32(tw) + 22
			bh := float32(18)
			bcx := float32(g.x + targetW*0.5)
			bx := bcx - bw/2
			if bx < 4 {
				bx = 4
			}
			if bx+bw > float32(g.scrW-4) {
				bx = float32(g.scrW) - bw - 4
			}
			by := float32(g.y+g.currentJumpOffsetY()) - bh - 6
			if by < 2 {
				by = 2
			}
			bg := rgbaAlpha(15, 23, 42, alpha*0.92)
			border := rgbaAlpha(g.bubbleCol.R, g.bubbleCol.G, g.bubbleCol.B, alpha)
			drawRoundedPill(screen, bx, by, bw, bh, bg, border, bcx, by+bh+4, true)
			vector.DrawFilledCircle(screen, bx+9, by+9, 3, border, false)
			txtOp := &text.DrawOptions{}
			txtOp.GeoM.Translate(float64(bx+15), float64(by+3))
			txtOp.ColorScale.Scale(alpha, alpha, alpha, alpha)
			text.Draw(screen, g.bubbleText, g.face, txtOp)
		}
	}
}

func (g *companionGame) drawPortalDoor(screen *ebiten.Image, x, y float64, targetName string, alpha float32) {
	dx := float32(x + float64(g.comp.Size)*0.2)
	dy := float32(y + float64(g.comp.Size)*0.15)
	dw := float32(22)
	dh := float32(g.comp.Size) * 0.85
	vector.DrawFilledRect(screen, dx-2, dy-2, dw+4, dh+2, rgbaAlpha(56, 189, 248, alpha*0.75), false)
	vector.DrawFilledRect(screen, dx, dy, dw, dh, rgbaAlpha(120, 53, 15, alpha*0.95), false)
	vector.DrawFilledCircle(screen, dx+dw-4, dy+dh*0.55, 2.0, rgbaAlpha(250, 204, 21, alpha), false)
	if targetName != "" {
		g.drawVisitorNameplate(screen, "-> "+targetName, x, y, float64(g.comp.Size), alpha)
	}
}

func (g *companionGame) drawCompanionAura(screen *ebiten.Image, x, y, spriteW float64, alpha float32) {
	var col color.RGBA
	switch g.comp.Aura {
	case "gold":
		col = color.RGBA{250, 204, 21, 255}
	case "flame":
		col = color.RGBA{249, 115, 22, 255}
	case "starlight":
		col = color.RGBA{168, 85, 247, 255}
	default:
		return
	}
	cx := x + spriteW*0.5
	cy := y + float64(g.comp.Size)*0.55
	for i := 0; i < 3; i++ {
		ang := float64(g.frame)*0.09 + float64(i)*2.094
		px := float32(cx + math.Cos(ang)*(spriteW*0.48))
		py := float32(cy + math.Sin(ang*1.3)*(float64(g.comp.Size)*0.36))
		vector.DrawFilledCircle(screen, px, py, 1.8, rgbaAlpha(col.R, col.G, col.B, alpha*0.85), false)
	}
}

func (g *companionGame) drawVisitorNameplate(screen *ebiten.Image, name string, x, y, spriteW float64, alpha float32) {
	g.drawNameplate(screen, name, x, y, spriteW, alpha, color.RGBA{56, 189, 248, 255})
}

func (g *companionGame) drawNameplate(screen *ebiten.Image, name string, x, y, spriteW float64, alpha float32, borderCol color.RGBA) {
	face := g.nameFace
	if face == nil {
		face = g.face
	}
	if name == "" || face == nil {
		return
	}
	// Keep nameplate crisp and legible even when companion opacity is low (e.g. 0.45)
	labelAlpha := float32(math.Max(float64(alpha), 0.92))
	if alpha <= 0.1 {
		labelAlpha = 0.45
	}
	tw, th := text.Measure(name, face, 0)
	bw := float32(tw) + 16
	bh := float32(math.Max(18, th+6))
	bx := float32(x+spriteW*0.5) - bw/2
	if bx < 4 {
		bx = 4
	}
	if bx+bw > float32(g.scrW-4) {
		bx = float32(g.scrW) - bw - 4
	}
	by := float32(y) - bh - 6
	if by < 2 {
		by = 2
	}
	bg := rgbaAlpha(15, 23, 42, labelAlpha*0.95)
	border := rgbaAlpha(borderCol.R, borderCol.G, borderCol.B, labelAlpha)
	drawRoundedPill(screen, bx, by, bw, bh, bg, border, 0, 0, false)
	txtOp := &text.DrawOptions{}
	txtOp.GeoM.Translate(float64(bx+8), float64(by+3))
	txtOp.ColorScale.Scale(labelAlpha, labelAlpha, labelAlpha, labelAlpha)
	text.Draw(screen, name, face, txtOp)
}

func (g *companionGame) Layout(_, _ int) (int, int) {
	return g.scrW, g.barH
}

func runCompanionMode() error {
	raw, err := io.ReadAll(os.Stdin)
	if err != nil || len(raw) == 0 {
		return err
	}
	var comp types.EdgeCompanionPayload
	if err := json.Unmarshal(raw, &comp); err != nil {
		return err
	}
	if !comp.Enabled {
		return nil
	}

	sw, sh := ebiten.Monitor().Size()
	if sw < 640 {
		sw = 1920
	}
	if sh < 480 {
		sh = 1080
	}
	sizePx := comp.Size
	if sizePx < 24 || sizePx > 96 {
		sizePx = 36
	}
	barH := int(math.Round(float64(sizePx)*1.32)) + 42
	yPos := sh - barH
	if comp.Edge == "top" {
		yPos = 0
	}

	game := newCompanionGame(comp, sw, barH)
	game.prevFocus = capturePrevFocus()
	ebiten.SetTPS(24)
	ebiten.SetVsyncEnabled(false)
	ebiten.SetWindowSize(sw, barH)
	ebiten.SetWindowTitle("wPokemon El Sendero")
	applyOverlayWindowIcon()
	ebiten.SetWindowDecorated(false)
	ebiten.SetWindowFloating(true)
	ebiten.SetWindowMousePassthrough(true)
	ebiten.SetWindowPosition(0, yPos)

	return ebiten.RunGameWithOptions(game, &ebiten.RunGameOptions{
		ScreenTransparent: true,
		SkipTaskbar:       true,
	})
}
