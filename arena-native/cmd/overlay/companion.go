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
	name         string
	specie       string
	x, y         float64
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
	pauseFrames int
	eatCooldown int
	eatingIdx   int
	perchFrames int
	bushCount   int
	props       []edgeProp
	footprints  []trailFootprint
	butterfly   trailButterfly
	cloud       trailCloud
	npc         trailNpcEncounter
	friend      trailFriendVisit
	giftedToday map[string]bool
	nextPropIn  int
	nextEventIn int
	bubbleText  string
	bubbleTimer int
	bubbleCol   color.RGBA
	face        *text.GoTextFace
	frames      [4][]*ebiten.Image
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
		giftedToday: make(map[string]bool),
		nextPropIn:  110,
		nextEventIn: 480,
		bubbleCol:   color.RGBA{250, 204, 21, 255},
	}
	if src, err := text.NewGoTextFaceSource(bytes.NewReader(gobold.TTF)); err == nil {
		g.face = &text.GoTextFace{Source: src, Size: 10}
	}
	spritePath := resolveOrDownloadSprite(comp.Specie, comp.Specie, "", "")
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
	return g
}

func trailYBounds(barH, sizePx int) (float64, float64) {
	maxY := float64(barH) - float64(sizePx) - 4
	minY := math.Max(18, maxY-36)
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
	if len(g.props) >= 2 || g.scrW < 240 {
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
	if g.friend.active || g.npc.active || len(g.comp.Friends) == 0 {
		return
	}
	f := g.comp.Friends[rand.Intn(len(g.comp.Friends))]
	startX := 12.0
	if g.x < float64(g.scrW)*0.5 {
		startX = float64(g.scrW - 52)
	}
	g.friend = trailFriendVisit{
		active:      true,
		name:        f.Name,
		specie:      f.Specie,
		x:           startX,
		y:           g.y,
		greetFrames: 240, // 4 seconds
	}
	if path := resolveOrDownloadSprite(f.Specie, f.Specie, "", ""); path != "" {
		g.friend.frames = loadAllDirFrames(path)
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
	if g.bubbleTimer > 0 {
		g.bubbleTimer--
	}
	if g.jumpTimer > 0 {
		g.jumpTimer--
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
		g.nextPropIn = 240 + rand.Intn(260)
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
		g.nextEventIn = 600 + rand.Intn(600)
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
		return g.updateBerryEating()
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
			if math.Abs(g.x-g.props[i].x) < 180 {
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
	// Eat 1 red berry every 3..8 seconds (180..480 frames)
	p.berries = p.berries[:len(p.berries)-1]
	remaining := len(p.berries)
	eaten := p.totalBerry - remaining
	g.jumpTimer = 14
	g.setBubble(fmt.Sprintf("%d/%d Yum!", eaten, p.totalBerry), color.RGBA{244, 63, 94, 255}, 105)
	g.eatCooldown = 180 + rand.Intn(301)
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

func (g *companionGame) updateFriendVisit() error {
	if g.friend.leaving {
		if g.friend.x < float64(g.scrW)*0.5 {
			g.friend.x -= 1.6
		} else {
			g.friend.x += 1.6
		}
		if g.friend.x < -40 || g.friend.x > float64(g.scrW+40) {
			g.friend.active = false
		}
		return nil
	}

	meetX := g.x + 36
	if g.friend.x < g.x {
		meetX = g.x - 36
	}
	if math.Abs(g.friend.x-meetX) > 4 {
		if g.friend.x < meetX {
			g.friend.x += 1.5
		} else {
			g.friend.x -= 1.5
		}
		return nil
	}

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

func (g *companionGame) drawProp(screen *ebiten.Image, p edgeProp, alpha float32) {
	a := uint8(math.Round(float64(alpha) * 255))
	px := float32(p.x)
	py := float32(p.y)
	switch p.kind {
	case propRock:
		vector.DrawFilledRect(screen, px-7, py-8, 14, 8, color.RGBA{100, 116, 139, a}, false)
		vector.DrawFilledRect(screen, px-5, py-11, 9, 3, color.RGBA{148, 163, 184, a}, false)
	case propLog:
		vector.DrawFilledRect(screen, px-12, py-7, 24, 7, color.RGBA{120, 53, 15, a}, false)
		vector.DrawFilledRect(screen, px-10, py-9, 18, 2, color.RGBA{146, 64, 14, a}, false)
	case propPuddle:
		vector.DrawFilledRect(screen, px-13, py-4, 26, 6, color.RGBA{56, 189, 248, uint8(float64(a)*0.65)}, false)
		vector.DrawFilledRect(screen, px-9, py-3, 14, 2, color.RGBA{186, 230, 253, uint8(float64(a)*0.7)}, false)
	case propFlowers:
		sway := float32(math.Sin(float64(g.frame)*0.08)) * 1.0
		vector.DrawFilledRect(screen, px-6, py-5, 12, 4, color.RGBA{22, 163, 74, a}, false)
		vector.DrawFilledRect(screen, px-4+sway, py-8, 3, 3, color.RGBA{250, 204, 21, a}, false)
		vector.DrawFilledRect(screen, px+2+sway, py-9, 3, 3, color.RGBA{244, 114, 182, a}, false)
	case propBerryBush:
		vector.DrawFilledRect(screen, px-13, py-14, 26, 14, color.RGBA{21, 128, 61, a}, false)
		vector.DrawFilledRect(screen, px-10, py-18, 20, 6, color.RGBA{34, 197, 94, a}, false)
		for _, b := range p.berries {
			vector.DrawFilledRect(screen, px+b[0], py+b[1], 3, 3, color.RGBA{239, 68, 68, a}, false)
		}
	}
}

func (g *companionGame) drawSprite(screen *ebiten.Image, frames [4][]*ebiten.Image, x, y, jumpY float64, dirRow int, flipLeft, moving bool, alpha float32) float64 {
	rowFrames := frames[dirRow]
	if len(rowFrames) == 0 {
		rowFrames = frames[dirDown]
	}
	if len(rowFrames) == 0 {
		return float64(g.comp.Size)
	}
	col := 0
	if moving {
		col = (g.frame / 10) % len(rowFrames)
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
	targetH := float64(g.comp.Size) * depthT
	scale := targetH / float64(max(1, fh))
	targetW := float64(fw) * scale
	op := &ebiten.DrawImageOptions{}
	if flipLeft {
		op.GeoM.Scale(-scale, scale)
		op.GeoM.Translate(x+targetW, y+jumpY+idleBreath)
	} else {
		op.GeoM.Scale(scale, scale)
		op.GeoM.Translate(x, y+jumpY+idleBreath)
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
	a := uint8(math.Round(float64(alpha) * 255))

	if g.cloud.active {
		vector.DrawFilledRect(screen, float32(g.cloud.x), float32(g.barH-24), 70, 12, color.RGBA{15, 23, 42, uint8(float64(a)*0.22)}, false)
	}

	for _, fp := range g.footprints {
		fa := uint8(math.Round(float64(alpha) * float64(fp.life) * 140))
		vector.DrawFilledRect(screen, float32(fp.x), float32(fp.y), 2, 2, color.RGBA{148, 163, 184, fa}, false)
	}

	for _, p := range g.props {
		g.drawProp(screen, p, alpha)
	}

	if g.butterfly.active {
		bx := float32(g.butterfly.x)
		by := float32(g.butterfly.y)
		vector.DrawFilledRect(screen, bx, by, 4, 3, color.RGBA{g.butterfly.col.R, g.butterfly.col.G, g.butterfly.col.B, a}, false)
	}

	if g.friend.active {
		g.drawSprite(screen, g.friend.frames, g.friend.x, g.friend.y, 0, dirDown, false, !g.friend.leaving && g.friend.greetFrames == 240, alpha)
	}
	if g.npc.active {
		g.drawSprite(screen, g.npc.frames, g.npc.x, g.npc.y, 0, dirRight, g.npc.x > g.x, g.npc.fleeing, alpha)
		for _, sp := range g.npc.sparks {
			sa := uint8(math.Round(float64(alpha) * sp[2] * 255))
			vector.DrawFilledRect(screen, float32(sp[0]), float32(sp[1]), 4, 4, color.RGBA{250, 204, 21, sa}, false)
		}
	}

	moving := g.pauseFrames == 0 && g.perchFrames == 0 && g.eatingIdx < 0 && !g.friend.active
	targetW := g.drawSprite(screen, g.frames, g.x, g.y, g.currentJumpOffsetY(), g.facing, g.flipLeft, moving, alpha)

	if g.bubbleTimer > 0 && g.bubbleText != "" && g.face != nil {
		ba := uint8(math.Round(float64(alpha) * 240))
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
		bg := color.RGBA{15, 23, 42, ba}
		border := color.RGBA{g.bubbleCol.R, g.bubbleCol.G, g.bubbleCol.B, ba}
		drawRoundedPill(screen, bx, by, bw, bh, bg, border, bcx, by+bh+4, true)
		vector.DrawFilledRect(screen, bx+6, by+6, 6, 6, border, false)
		txtOp := &text.DrawOptions{}
		txtOp.GeoM.Translate(float64(bx+15), float64(by+3))
		txtOp.ColorScale.ScaleWithColor(color.RGBA{248, 250, 252, ba})
		text.Draw(screen, g.bubbleText, g.face, txtOp)
	}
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
	barH := sizePx + 72
	yPos := sh - barH
	if comp.Edge == "top" {
		yPos = 0
	}

	game := newCompanionGame(comp, sw, barH)
	ebiten.SetWindowSize(sw, barH)
	ebiten.SetWindowTitle("wPokemon El Sendero")
	ebiten.SetWindowDecorated(false)
	ebiten.SetWindowFloating(true)
	ebiten.SetWindowMousePassthrough(true)
	ebiten.SetWindowPosition(0, yPos)

	return ebiten.RunGameWithOptions(game, &ebiten.RunGameOptions{
		ScreenTransparent: true,
		SkipTaskbar:       true,
	})
}
