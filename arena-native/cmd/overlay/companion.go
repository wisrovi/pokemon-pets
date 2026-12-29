package main

import (
	"encoding/json"
	"image"
	"image/color"
	"io"
	"math"
	"os"
	"wpokemon-arena/types"

	"github.com/hajimehoshi/ebiten/v2"
)

type companionGame struct {
	comp      types.EdgeCompanionPayload
	scrW      int
	barH      int
	x         float64
	dir       float64
	frame     int
	sheet     *ebiten.Image
	cols      int
	cellW     int
	cellH     int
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
		comp:  comp,
		scrW:  scrW,
		barH:  barH,
		x:     40,
		dir:   comp.Speed,
		cols:  3,
		cellW: 32,
		cellH: 32,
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

func (g *companionGame) Update() error {
	g.frame++
	g.x += g.dir
	maxX := float64(g.scrW - 48)
	if g.x >= maxX {
		g.x = maxX
		g.dir = -math.Abs(g.dir)
	} else if g.x <= 16 {
		g.x = 16
		g.dir = math.Abs(g.dir)
	}
	return nil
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

	if g.sheet == nil {
		return
	}
	row := dirRight
	if g.dir < 0 {
		row = dirLeft
	}
	col := (g.frame / 10) % max(1, g.cols)
	sx := col * g.cellW
	sy := row * g.cellH
	sub := g.sheet.SubImage(image.Rect(sx, sy, sx+g.cellW, sy+g.cellH)).(*ebiten.Image)

	op := &ebiten.DrawImageOptions{}
	targetH := float64(g.comp.Size)
	scale := targetH / float64(max(1, g.cellH))
	op.GeoM.Scale(scale, scale)
	op.GeoM.Translate(g.x, float64(g.barH)-targetH-4)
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
	barH := sizePx + 24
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
