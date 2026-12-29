package main

import (
	"bytes"
	"encoding/json"
	"image/color"
	"io"
	"math"
	"math/rand"
	"os"
	"wpokemon-arena/types"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"
	"golang.org/x/image/font/gofont/gobold"
)

type edgePropKind int

const (
	propRock edgePropKind = iota
	propBush
	propBerry
)

type edgeProp struct {
	kind      edgePropKind
	x         float64
	ttlFrames int
}

type companionGame struct {
	comp        types.EdgeCompanionPayload
	scrW        int
	barH        int
	x           float64
	dir         float64
	frame       int
	jumpTimer   int
	jumpDur     int
	pauseFrames int
	props       []edgeProp
	nextPropIn  int
	bubbleText  string
	bubbleTimer int
	bubbleCol   color.RGBA
	face        *text.GoTextFace
	frames      [4][]*ebiten.Image
}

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
	g := &companionGame{
		comp:       comp,
		scrW:       scrW,
		barH:       barH,
		x:          40,
		dir:        comp.Speed,
		jumpDur:    36,
		nextPropIn: 140,
		bubbleCol:  color.RGBA{250, 204, 21, 255},
	}
	if src, err := text.NewGoTextFaceSource(bytes.NewReader(gobold.TTF)); err == nil {
		g.face = &text.GoTextFace{Source: src, Size: 10}
	}
	if comp.PomodoroBubble != "" {
		g.setBubble(comp.PomodoroBubble, color.RGBA{56, 189, 248, 255}, 240)
	} else {
		g.setBubble("Ready!", color.RGBA{250, 204, 21, 255}, 120)
	}
	spritePath := resolveOrDownloadSprite(comp.Specie, comp.Specie, "", "")
	if spritePath != "" {
		g.frames = loadAllDirFrames(spritePath)
	}
	return g
}

func (g *companionGame) spawnRandomProp() {
	if len(g.props) >= 2 || g.scrW < 220 {
		return
	}
	ahead := 110.0 + float64(rand.Intn(140))
	px := g.x + ahead
	if g.dir < 0 {
		px = g.x - ahead
	}
	if px < 40 || px > float64(g.scrW-60) {
		return
	}
	roll := rand.Intn(3)
	kind := propRock
	if roll == 1 {
		kind = propBush
	} else if roll == 2 {
		kind = propBerry
	}
	g.props = append(g.props, edgeProp{kind: kind, x: px, ttlFrames: 540})
}

func (g *companionGame) currentJumpOffsetY() float64 {
	if g.jumpTimer <= 0 || g.jumpDur <= 0 {
		return 0
	}
	progress := 1.0 - float64(g.jumpTimer)/float64(g.jumpDur)
	return -22.0 * math.Sin(progress*math.Pi)
}

var companionPhrases = []string{"Focus!", "Nice code!", "Keep going!", "Ready!", "Hi!"}

func (g *companionGame) setBubble(txt string, iconCol color.RGBA, frames int) {
	g.bubbleText = txt
	g.bubbleCol = iconCol
	g.bubbleTimer = frames
}

func (g *companionGame) Update() error {
	g.frame++
	if g.bubbleTimer > 0 {
		g.bubbleTimer--
	}

	if g.nextPropIn > 0 {
		g.nextPropIn--
	} else {
		g.spawnRandomProp()
		g.nextPropIn = 220 + rand.Intn(220)
	}

	if g.jumpTimer > 0 {
		g.jumpTimer--
	}

	if g.pauseFrames > 0 {
		g.pauseFrames--
	} else {
		g.x += g.dir
		maxX := float64(g.scrW - 48)
		if g.x >= maxX {
			g.x = maxX
			g.dir = -math.Abs(g.dir)
		} else if g.x <= 16 {
			g.x = 16
			g.dir = math.Abs(g.dir)
		}
		if g.jumpTimer == 0 && rand.Intn(500) == 0 {
			g.pauseFrames = 45 + rand.Intn(40)
			if g.bubbleTimer == 0 {
				msg := companionPhrases[rand.Intn(len(companionPhrases))]
				if g.comp.PomodoroBubble != "" && rand.Intn(2) == 0 {
					msg = g.comp.PomodoroBubble
				}
				g.setBubble(msg, color.RGBA{250, 204, 21, 255}, 140)
			}
		}
	}

	// Interact with rocks/bushes (jump over) and berries (pick up happily)
	centerX := g.x + float64(g.comp.Size)*0.5
	kept := g.props[:0]
	for _, p := range g.props {
		p.ttlFrames--
		if p.ttlFrames <= 0 {
			continue
		}
		dist := math.Abs(centerX - p.x)
		if p.kind == propBerry {
			if dist < 16 {
				g.pauseFrames = 26
				g.jumpTimer = 14
				g.setBubble("Yum! +1", color.RGBA{244, 63, 94, 255}, 95)
				continue
			}
		} else if dist < 36 && g.jumpTimer == 0 {
			g.jumpTimer = g.jumpDur
			g.setBubble("Hop!", color.RGBA{56, 189, 248, 255}, 55)
		}
		kept = append(kept, p)
	}
	g.props = kept
	return nil
}

func (g *companionGame) drawProp(screen *ebiten.Image, p edgeProp, alpha float32) {
	a := uint8(math.Round(float64(alpha) * 255))
	baseY := float32(g.barH - 4)
	px := float32(p.x)
	switch p.kind {
	case propRock:
		vector.DrawFilledRect(screen, px-7, baseY-8, 14, 8, color.RGBA{100, 116, 139, a}, false)
		vector.DrawFilledRect(screen, px-5, baseY-11, 9, 3, color.RGBA{148, 163, 184, a}, false)
	case propBush:
		vector.DrawFilledRect(screen, px-8, baseY-10, 16, 10, color.RGBA{22, 163, 74, a}, false)
		vector.DrawFilledRect(screen, px-5, baseY-13, 10, 4, color.RGBA{74, 222, 128, a}, false)
	case propBerry:
		vector.DrawFilledRect(screen, px-4, baseY-8, 8, 8, color.RGBA{239, 68, 68, a}, false)
		vector.DrawFilledRect(screen, px-2, baseY-10, 4, 2, color.RGBA{74, 222, 128, a}, false)
	}
}

func (g *companionGame) Draw(screen *ebiten.Image) {
	screen.Fill(color.RGBA{0, 0, 0, 0})

	// Cursor ghosting: drop opacity near mouse pointer
	cx, cy := ebiten.CursorPosition()
	dx := float64(cx) - (g.x + 16)
	dy := float64(cy) - float64(g.barH/2)
	dist := math.Hypot(dx, dy)
	alpha := float32(g.comp.Opacity)
	if g.comp.CursorGhostPx > 0 && dist < float64(g.comp.CursorGhostPx) {
		alpha = 0.08
	}

	for _, p := range g.props {
		g.drawProp(screen, p, alpha)
	}

	rowFrames := g.frames[dirRight]
	if len(rowFrames) == 0 {
		rowFrames = g.frames[dirDown]
	}
	if len(rowFrames) == 0 {
		return
	}
	col := 0
	if g.pauseFrames == 0 {
		col = (g.frame / 10) % len(rowFrames)
	}
	sub := rowFrames[col]
	if sub == nil {
		return
	}
	fw := sub.Bounds().Dx()
	fh := sub.Bounds().Dy()
	op := &ebiten.DrawImageOptions{}
	targetH := float64(g.comp.Size)
	scale := targetH / float64(max(1, fh))
	targetW := float64(fw) * scale
	if g.dir < 0 {
		op.GeoM.Scale(-scale, scale)
		op.GeoM.Translate(g.x+targetW, float64(g.barH)-targetH-4+g.currentJumpOffsetY())
	} else {
		op.GeoM.Scale(scale, scale)
		op.GeoM.Translate(g.x, float64(g.barH)-targetH-4+g.currentJumpOffsetY())
	}
	op.ColorScale.Scale(alpha, alpha, alpha, alpha)
	screen.DrawImage(sub, op)

	if g.bubbleTimer > 0 && g.bubbleText != "" && g.face != nil {
		a := uint8(math.Round(float64(alpha) * 240))
		tw, _ := text.Measure(g.bubbleText, g.face, 0)
		bw := float32(tw) + 22
		bh := float32(18)
		cx := float32(g.x + targetW*0.5)
		bx := cx - bw/2
		if bx < 4 {
			bx = 4
		}
		if bx+bw > float32(g.scrW-4) {
			bx = float32(g.scrW) - bw - 4
		}
		by := float32(float64(g.barH)-targetH-4+g.currentJumpOffsetY()) - bh - 6
		if by < 2 {
			by = 2
		}
		bg := color.RGBA{15, 23, 42, a}
		border := color.RGBA{g.bubbleCol.R, g.bubbleCol.G, g.bubbleCol.B, a}
		drawRoundedPill(screen, bx, by, bw, bh, bg, border, cx, by+bh+4, true)
		// Small pixel icon inside left side of speech bubble
		vector.DrawFilledRect(screen, bx+6, by+6, 6, 6, border, false)
		txtOp := &text.DrawOptions{}
		txtOp.GeoM.Translate(float64(bx+15), float64(by+3))
		txtOp.ColorScale.ScaleWithColor(color.RGBA{248, 250, 252, a})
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
	barH := sizePx + 52
	yPos := sh - barH
	if comp.Edge == "top" {
		yPos = 0
	}

	game := newCompanionGame(comp, sw, barH)
	ebiten.SetWindowSize(sw, barH)
	ebiten.SetWindowTitle("wPokemon Companion")
	ebiten.SetWindowDecorated(false)
	ebiten.SetWindowFloating(true)
	ebiten.SetWindowMousePassthrough(true)
	ebiten.SetWindowPosition(0, yPos)

	return ebiten.RunGameWithOptions(game, &ebiten.RunGameOptions{
		ScreenTransparent: true,
		SkipTaskbar:       true,
	})
}
