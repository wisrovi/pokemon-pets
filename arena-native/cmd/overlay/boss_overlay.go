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
	info    types.BossInspectPayload
	w, h    int
	sizePx  int
	frame   int
	bossX   float64
	bossVX  float64
	bossDir int
	pauseF    int
	face      *text.GoTextFace
	frames    [4][]*ebiten.Image
	prevFocus uintptr
}

func bossOverlayLayout(info types.BossInspectPayload, sw, sh int) (w, h, posX, posY, sizePx int) {
	sizePx = info.Size
	if sizePx < 32 || sizePx > 128 {
		sizePx = 52
	}
	scaleRatio := float64(sizePx) / 52.0
	w = int(math.Max(200, math.Round(240*scaleRatio)))
	h = int(math.Max(108, math.Round(132*scaleRatio)))
	switch info.Corner {
	case "top-left":
		posX, posY = 16, 28
	case "bottom-right":
		posX, posY = sw-w-16, sh-h-28
	case "bottom-left":
		posX, posY = 16, sh-h-28
	default:
		posX, posY = sw-w-16, 28
	}
	return w, h, posX, posY, sizePx
}

func newBossInspectGame(info types.BossInspectPayload, w, h, sizePx int) *bossInspectGame {
	if info.Opacity <= 0 || info.Opacity > 1 {
		info.Opacity = 0.18
	}
	if sizePx < 32 || sizePx > 128 {
		sizePx = 52
	}
	if info.Speed < 0.4 || info.Speed > 3.0 {
		info.Speed = 1.0
	}
	if info.BossName == "" {
		info.BossName = "Mewtwo-X"
	}
	if info.BossSpecie == "" {
		info.BossSpecie = "mewtwo"
	}
	g := &bossInspectGame{
		info:    info,
		w:       w,
		h:       h,
		sizePx:  sizePx,
		bossX:   float64(w)/2 - float64(sizePx)/2,
		bossVX:  0.75 * info.Speed,
		bossDir: dirRight,
	}
	fontSize := math.Max(9, math.Min(16, math.Round(10*float64(sizePx)/52.0)))
	if src, err := text.NewGoTextFaceSource(bytes.NewReader(gobold.TTF)); err == nil {
		g.face = &text.GoTextFace{Source: src, Size: fontSize}
	}
	if path := resolveOrDownloadSprite(info.BossSpecie, info.BossSpecie, "", info.BossPmdId); path != "" {
		g.frames = loadAllDirFrames(path)
	}
	return g
}

func (g *bossInspectGame) Update() error {
	g.frame++
	if g.frame == 1 || g.frame == 2 || g.frame == 4 {
		enforceNoFocus(g.prevFocus, "wPokemon Boss Inspect")
	}
	minX := 16.0
	maxX := math.Max(minX+10, float64(g.w)-float64(g.sizePx)-16.0)
	if g.pauseF > 0 {
		g.pauseF--
		g.bossDir = dirDown
		return nil
	}

	mult := 0.55
	if g.info.Fighting {
		mult = 1.25
	}
	g.bossX += g.bossVX * mult
	if g.bossX <= minX {
		g.bossX = minX
		g.bossVX = math.Abs(g.bossVX)
		g.pauseF = 18
	} else if g.bossX >= maxX {
		g.bossX = maxX
		g.bossVX = -math.Abs(g.bossVX)
		g.pauseF = 18
	}
	if g.bossVX >= 0 {
		g.bossDir = dirRight
	} else {
		g.bossDir = dirLeft
	}
	return nil
}

func (g *bossInspectGame) Draw(screen *ebiten.Image) {
	screen.Fill(color.RGBA{0, 0, 0, 0})
	opA := float32(g.info.Opacity)
	scaleRatio := float64(g.sizePx) / 52.0
	showHp := g.info.ShowHp == nil || *g.info.ShowHp
	showSlayers := g.info.ShowSlayers == nil || *g.info.ShowSlayers
	showCharge := g.info.ShowCharge == nil || *g.info.ShowCharge

	// 100% transparent background — no box or screen frame, only the living Boss & floating HUD
	// Draw living Boss sprite (patrolling, facing direction, breathing, or lunging in battle)
	rowFrames := g.frames[g.bossDir]
	if len(rowFrames) == 0 {
		rowFrames = g.frames[dirDown]
	}
	if len(rowFrames) > 0 {
		stepDiv := 9
		if g.info.Fighting {
			stepDiv = 5
		}
		col := (g.frame / stepDiv) % len(rowFrames)
		sub := rowFrames[col]
		if sub != nil {
			fh := sub.Bounds().Dy()
			scale := float64(g.sizePx) / float64(max(1, fh))
			bobY := math.Sin(float64(g.frame)*0.14) * 2.5
			lungeY := 0.0
			if g.info.Fighting {
				lungeY = -math.Abs(math.Sin(float64(g.frame)*0.24)) * 4.5
			}
			// Subtle energy aura when fighting
			if g.info.Fighting {
				auraR := float32(float64(g.sizePx)*0.48 + math.Sin(float64(g.frame)*0.25)*3.0)
				cx := float32(g.bossX) + float32(g.sizePx)/2
				cy := float32(26*scaleRatio+bobY+lungeY) + float32(g.sizePx)/2
				vector.StrokeCircle(screen, cx, cy, auraR, 1.2, rgbaAlpha(244, 114, 182, opA*0.7), true)
			}
			op := &ebiten.DrawImageOptions{}
			op.GeoM.Scale(scale, scale)
			op.GeoM.Translate(g.bossX, 24*scaleRatio+bobY+lungeY)
			op.ColorScale.Scale(opA, opA, opA, opA)
			screen.DrawImage(sub, op)
		}
	}

	// Boss HP bar
	if showHp {
		hpPct := math.Max(0, math.Min(100, float64(g.info.HpPct))) / 100.0
		barY := float32(g.h) - float32(math.Round(34*scaleRatio))
		barH := float32(math.Max(4, math.Round(6*scaleRatio)))
		vector.DrawFilledRect(screen, 14, barY, float32(g.w-28), barH, rgbaAlpha(30, 41, 59, opA), false)
		vector.DrawFilledRect(screen, 14, barY, float32(float64(g.w-28)*hpPct), barH, rgbaAlpha(239, 68, 68, opA), false)
	}

	if g.face != nil {
		stateTxt := "Patrolling"
		if g.info.Fighting {
			stateTxt = "Fighting!"
		} else if !g.info.HasPortal {
			stateTxt = "Need Portal"
		}
		title := fmt.Sprintf("%s · %s", g.info.BossName, stateTxt)
		if showCharge {
			title = fmt.Sprintf("%s · %s (%d%%)", g.info.BossName, stateTxt, g.info.BossCharge)
		}
		op1 := &text.DrawOptions{}
		op1.GeoM.Translate(10, 8)
		op1.ColorScale.Scale(opA, opA, opA, opA)
		text.Draw(screen, title, g.face, op1)

		if showSlayers {
			slayersTxt := "Slayers: None"
			if len(g.info.Slayers) > 0 {
				slayersTxt = "Slayers: " + strings.Join(g.info.Slayers, ", ")
			}
			op2 := &text.DrawOptions{}
			op2.GeoM.Translate(10, float64(g.h)-math.Round(22*scaleRatio))
			op2.ColorScale.Scale(opA*0.85, opA*0.85, opA*0.85, opA)
			text.Draw(screen, slayersTxt, g.face, op2)
		}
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

	sw, sh := ebiten.Monitor().Size()
	if sw < 640 {
		sw = 1920
	}
	if sh < 480 {
		sh = 1080
	}
	w, h, posX, posY, sizePx := bossOverlayLayout(info, sw, sh)
	game := newBossInspectGame(info, w, h, sizePx)
	game.prevFocus = capturePrevFocus()
	applyOverlayWindowIcon()
	ebiten.SetTPS(24)
	ebiten.SetVsyncEnabled(false)
	ebiten.SetWindowSize(w, h)
	ebiten.SetWindowTitle("wPokemon Boss Inspect")
	ebiten.SetWindowDecorated(false)
	ebiten.SetWindowFloating(true)
	ebiten.SetWindowMousePassthrough(true)
	ebiten.SetWindowPosition(posX, posY)

	return ebiten.RunGameWithOptions(game, &ebiten.RunGameOptions{
		ScreenTransparent: true,
		SkipTaskbar:       true,
	})
}
