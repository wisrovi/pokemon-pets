package main

import (
	"encoding/json"
	"image"
	"image/color"
	"io"
	"math"
	"math/rand"
	"os"
	"wpokemon-arena/types"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"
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
	sheet       *ebiten.Image
	cols        int
	cellW       int
	cellH       int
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
		jumpDur:    26,
		nextPropIn: 140,
		cols:       3,
		cellW:      32,
		cellH:      32,
	}
	spritePath := resolveOrDownloadSprite(comp.Specie, comp.Specie, "", "")
	if spritePath != "" {
		if f, err := os.Open(spritePath); err == nil {
			defer f.Close()
			if img, _, err := image.Decode(f); err == nil {
				g.sheet = ebiten.NewImageFromImage(img)
				b := g.sheet.Bounds()
				if b.Dy() >= 48 && b.Dy()%4 == 0 {
					g.cellH = b.Dy() / 4
					g.cols = detectWalkSheetCols(img, b.Dx(), b.Dy(), g.cellH)
					if g.cols > 0 {
						g.cellW = b.Dx() / g.cols
					}
				}
			}
		}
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
	return -18.0 * math.Sin(progress*math.Pi)
}

func (g *companionGame) Update() error {
	g.frame++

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
		if g.jumpTimer == 0 && rand.Intn(600) == 0 {
			g.pauseFrames = 35 + rand.Intn(35)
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
				g.pauseFrames = 22
				g.jumpTimer = 14
				continue
			}
		} else if dist < 24 && g.jumpTimer == 0 {
			g.jumpTimer = g.jumpDur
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

	if g.sheet == nil {
		return
	}
	row := dirRight
	if g.dir < 0 {
		row = dirLeft
	}
	col := 0
	if g.pauseFrames == 0 {
		col = (g.frame / 10) % max(1, g.cols)
	}
	sx := col * g.cellW
	sy := row * g.cellH
	sub := g.sheet.SubImage(image.Rect(sx, sy, sx+g.cellW, sy+g.cellH)).(*ebiten.Image)

	op := &ebiten.DrawImageOptions{}
	targetH := float64(g.comp.Size)
	scale := targetH / float64(max(1, g.cellH))
	op.GeoM.Scale(scale, scale)
	op.GeoM.Translate(g.x, float64(g.barH)-targetH-4+g.currentJumpOffsetY())
	op.ColorScale.Scale(alpha, alpha, alpha, alpha)
	screen.DrawImage(sub, op)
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
	barH := sizePx + 30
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
