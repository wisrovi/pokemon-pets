package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"image/color"
	"io"
	"math"
	"os"
	"strings"
	"wpokemon-arena/types"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"
	"golang.org/x/image/font/gofont/gobold"
)

type bossInspectGame struct {
	info   types.BossInspectPayload
	w, h   int
	frame  int
	face   *text.GoTextFace
	frames [4][]*ebiten.Image
}

func newBossInspectGame(info types.BossInspectPayload, w, h int) *bossInspectGame {
	if info.Opacity <= 0 || info.Opacity > 1 {
		info.Opacity = 0.18
	}
	if info.BossName == "" {
		info.BossName = "Mewtwo-X"
	}
	if info.BossSpecie == "" {
		info.BossSpecie = "mewtwo"
	}
	g := &bossInspectGame{info: info, w: w, h: h}
	if src, err := text.NewGoTextFaceSource(bytes.NewReader(gobold.TTF)); err == nil {
		g.face = &text.GoTextFace{Source: src, Size: 10}
	}
	if path := resolveOrDownloadSprite(info.BossSpecie, info.BossSpecie, "", ""); path != "" {
		g.frames = loadAllDirFrames(path)
	}
	return g
}

func (g *bossInspectGame) Update() error {
	g.frame++
	return nil
}

func (g *bossInspectGame) Draw(screen *ebiten.Image) {
	screen.Fill(color.RGBA{0, 0, 0, 0})
	opA := float32(g.info.Opacity)
	a := uint8(math.Round(float64(opA) * 255))

	// Ultra-stealth top-right card
	drawRoundedPill(screen, 2, 2, float32(g.w-4), float32(g.h-4), color.RGBA{15, 23, 42, a}, color.RGBA{168, 85, 247, a}, 0, 0, false)

	// Draw Boss sprite (resting if not fighting, active lunge/sparks if fighting)
	rowFrames := g.frames[dirDown]
	if len(rowFrames) > 0 {
		col := 0
		if g.info.Fighting {
			col = (g.frame / 8) % len(rowFrames)
		}
		sub := rowFrames[col]
		if sub != nil {
			fh := sub.Bounds().Dy()
			scale := 52.0 / float64(max(1, fh))
			bobY := 0.0
			shakeX := 0.0
			if g.info.Fighting {
				shakeX = math.Sin(float64(g.frame)*0.35) * 3.0
				bobY = math.Abs(math.Sin(float64(g.frame)*0.18)) * -4.0
			} else if (g.frame/35)%2 == 1 {
				bobY = -1.0
			}
			op := &ebiten.DrawImageOptions{}
			op.GeoM.Scale(scale, scale)
			op.GeoM.Translate(float64(g.w)/2-26+shakeX, 26+bobY)
			op.ColorScale.Scale(opA, opA, opA, opA)
			screen.DrawImage(sub, op)
		}
	}

	// Boss HP bar
	hpPct := math.Max(0, math.Min(100, float64(g.info.HpPct))) / 100.0
	vector.DrawFilledRect(screen, 14, float32(g.h-34), float32(g.w-28), 6, color.RGBA{30, 41, 59, a}, false)
	vector.DrawFilledRect(screen, 14, float32(g.h-34), float32(float64(g.w-28)*hpPct), 6, color.RGBA{239, 68, 68, a}, false)

	if g.face != nil {
		stateTxt := "Resting (zZz)"
		if g.info.Fighting {
			stateTxt = "Fighting!"
		} else if !g.info.HasPortal {
			stateTxt = "Need Boss Portal"
		}
		title := fmt.Sprintf("%s · %s", g.info.BossName, stateTxt)
		op1 := &text.DrawOptions{}
		op1.GeoM.Translate(12, 8)
		op1.ColorScale.ScaleWithColor(color.RGBA{248, 250, 252, a})
		text.Draw(screen, title, g.face, op1)

		slayersTxt := "Slayers: None"
		if len(g.info.Slayers) > 0 {
			slayersTxt = "Slayers: " + strings.Join(g.info.Slayers, ", ")
		}
		op2 := &text.DrawOptions{}
		op2.GeoM.Translate(12, float64(g.h-22))
		op2.ColorScale.ScaleWithColor(color.RGBA{203, 213, 225, a})
		text.Draw(screen, slayersTxt, g.face, op2)
	}
}

func (g *bossInspectGame) Layout(_, _ int) (int, int) {
	return g.w, g.h
}

func runBossInspectMode() error {
	raw, err := io.ReadAll(os.Stdin)
	if err != nil || len(raw) == 0 {
		return err
	}
	var info types.BossInspectPayload
	if err := json.Unmarshal(raw, &info); err != nil {
		return err
	}
	if !info.Show {
		return nil
	}

	sw, _ := ebiten.Monitor().Size()
	if sw < 640 {
		sw = 1920
	}
	w, h := 228, 124
	game := newBossInspectGame(info, w, h)
	ebiten.SetWindowSize(w, h)
	ebiten.SetWindowTitle("wPokemon Boss Inspect")
	ebiten.SetWindowDecorated(false)
	ebiten.SetWindowFloating(true)
	ebiten.SetWindowMousePassthrough(true)
	ebiten.SetWindowPosition(sw-w-16, 28)

	return ebiten.RunGameWithOptions(game, &ebiten.RunGameOptions{
		ScreenTransparent: true,
		SkipTaskbar:       true,
	})
}
