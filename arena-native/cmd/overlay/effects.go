package main

import (
	"image/color"
	"math"
	"math/rand"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"
)

// drawPokeball renders a crisp vector Pokéball with optional opening split and alpha.
func drawPokeball(dst *ebiten.Image, cx, cy, radius, openFrac, alpha float32) {
	if alpha <= 0.02 || radius < 2 {
		return
	}
	a := uint8(255 * alpha)
	split := openFrac * radius * 0.45

	vector.DrawFilledCircle(dst, cx, cy-split, radius, color.RGBA{239, 68, 68, a}, true)
	vector.DrawFilledRect(dst, cx-radius, cy+split, radius*2, radius*0.95, color.RGBA{248, 250, 252, a}, true)
	vector.DrawFilledCircle(dst, cx, cy+split, radius*0.96, color.RGBA{248, 250, 252, a}, true)
	vector.DrawFilledCircle(dst, cx, cy-split-1, radius*0.96, color.RGBA{239, 68, 68, a}, true)
	vector.DrawFilledRect(dst, cx-radius, cy-2-split*0.2, radius*2, 4, color.RGBA{15, 23, 42, a}, true)
	vector.StrokeCircle(dst, cx, cy, radius, 1.8, color.RGBA{15, 23, 42, a}, true)
	vector.DrawFilledCircle(dst, cx, cy, radius*0.30, color.RGBA{15, 23, 42, a}, true)
	vector.DrawFilledCircle(dst, cx, cy, radius*0.18, color.RGBA{255, 255, 255, a}, true)
}

// drawRoundedPill draws a smooth capsule-shaped dark glass pill with optional pointer tail.
func drawRoundedPill(dst *ebiten.Image, x, y, w, h float32, fill, border color.RGBA, tailX, tailY float32, hasTail bool) {
	r := h * 0.45
	if r > w*0.4 {
		r = w * 0.4
	}
	// Body + rounded left/right caps
	vector.DrawFilledRect(dst, x+r, y, w-2*r, h, fill, true)
	vector.DrawFilledCircle(dst, x+r, y+h/2, h/2, fill, true)
	vector.DrawFilledCircle(dst, x+w-r, y+h/2, h/2, fill, true)
	// Clean border arcs/lines
	vector.StrokeLine(dst, x+r, y, x+w-r, y, 1.3, border, true)
	vector.StrokeLine(dst, x+r, y+h, x+w-r, y+h, 1.3, border, true)
	vector.StrokeCircle(dst, x+r, y+h/2, h/2, 1.2, border, true)
	vector.StrokeCircle(dst, x+w-r, y+h/2, h/2, 1.2, border, true)
	if hasTail {
		vector.StrokeLine(dst, x+w/2-4, y+h, tailX, tailY, 2.0, border, true)
		vector.StrokeLine(dst, x+w/2+4, y+h, tailX, tailY, 2.0, border, true)
	}
}

// drawMiniElemIcon draws a crisp vector element symbol beside the fighter's nameplate.
func drawMiniElemIcon(dst *ebiten.Image, cx, cy float32, elem string) {
	col := elementColor(elem)
	switch elem {
	case "electric":
		vector.StrokeLine(dst, cx+2, cy-5, cx-2, cy, 2.2, col, true)
		vector.StrokeLine(dst, cx-2, cy, cx+2, cy, 2.2, col, true)
		vector.StrokeLine(dst, cx+2, cy, cx-2, cy+5, 2.2, col, true)
	case "fire":
		vector.DrawFilledCircle(dst, cx, cy+1, 4.2, col, true)
		vector.DrawFilledCircle(dst, cx, cy-2, 2.6, color.RGBA{253, 224, 71, 240}, true)
	case "water":
		vector.DrawFilledCircle(dst, cx, cy+2, 3.8, col, true)
		vector.StrokeLine(dst, cx, cy-5, cx, cy+1, 2.4, col, true)
	case "grass":
		vector.StrokeLine(dst, cx-4, cy+3, cx+4, cy-4, 3.0, col, true)
		vector.StrokeLine(dst, cx-2, cy+4, cx+2, cy, 1.5, color.RGBA{187, 247, 208, 220}, true)
	default:
		vector.DrawFilledCircle(dst, cx, cy, 4.0, col, true)
	}
}

// drawWeatherBadge renders a brief 1s weather indicator icon near the center top.
func drawWeatherBadge(dst *ebiten.Image, cx, cy float32, weather string, alpha float32) {
	if alpha <= 0.05 {
		return
	}
	a := uint8(230 * alpha)
	switch weather {
	case "rain":
		for i := -1; i <= 1; i++ {
			x := cx + float32(i*7)
			vector.StrokeLine(dst, x, cy-5, x-2, cy+5, 2.2, color.RGBA{125, 211, 252, a}, true)
		}
	case "snow", "ice":
		for i := 0; i < 3; i++ {
			ang := float64(i) * math.Pi / 3.0
			dx := float32(math.Cos(ang) * 7)
			dy := float32(math.Sin(ang) * 7)
			vector.StrokeLine(dst, cx-dx, cy-dy, cx+dx, cy+dy, 2.0, color.RGBA{224, 242, 254, a}, true)
		}
	case "sun", "sunny":
		vector.DrawFilledCircle(dst, cx, cy, 5.5, color.RGBA{250, 204, 21, a}, true)
		vector.StrokeCircle(dst, cx, cy, 8.5, 1.5, color.RGBA{253, 224, 71, a}, true)
	}
}

// drawProtectShield draws a translucent cyan Protect hexagon/dome for 0.3s.
func drawProtectShield(dst *ebiten.Image, cx, cy, alpha float32) {
	if alpha <= 0.03 {
		return
	}
	aFill := uint8(65 * alpha)
	aStroke := uint8(220 * alpha)
	vector.DrawFilledCircle(dst, cx, cy, 34, color.RGBA{56, 189, 248, aFill}, true)
	vector.StrokeCircle(dst, cx, cy, 34, 2.2, color.RGBA{125, 211, 252, aStroke}, true)
}

// drawElementalProjectile renders anime-style elemental attacks & Ultimates.
func drawElementalProjectile(dst *ebiten.Image, pr *projectile, frame int, rng *rand.Rand) {
	px, py := float32(pr.x), float32(pr.y)
	sx, sy := float32(pr.startX), float32(pr.startY)
	tx, ty := float32(pr.target.x), float32(pr.target.y+pr.target.jumpZ)
	el := pr.elem
	col := pr.col
	isUlt := pr.round.IsUltimate

	switch el {
	case "electric":
		if isUlt {
			// Sky Thunder bolt striking vertically down onto target!
			prevX, prevY := tx+float32(rng.Float64()*14-7), ty-260
			for i := 1; i <= 7; i++ {
				t := float32(i) / 7.0
				nx := tx + float32(rng.Float64()*20-10)*(1-t)
				ny := (ty - 260) + 260*t
				vector.StrokeLine(dst, prevX, prevY, nx, ny, 7.0, color.RGBA{250, 204, 21, 180}, true)
				vector.StrokeLine(dst, prevX, prevY, nx, ny, 3.0, color.RGBA{255, 255, 255, 245}, true)
				prevX, prevY = nx, ny
			}
			return
		}
		segs := 6
		prevX, prevY := sx, sy
		for i := 1; i <= segs; i++ {
			t := float32(i) / float32(segs)
			nx := sx + (px-sx)*t
			ny := sy + (py-sy)*t
			if i < segs {
				nx += float32(rng.Float64()*18 - 9)
				ny += float32(rng.Float64()*18 - 9)
			}
			vector.StrokeLine(dst, prevX, prevY, nx, ny, 4.5, color.RGBA{250, 204, 21, 170}, true)
			vector.StrokeLine(dst, prevX, prevY, nx, ny, 2.0, color.RGBA{255, 255, 255, 240}, true)
			prevX, prevY = nx, ny
		}
		vector.DrawFilledCircle(dst, px, py, 10, color.RGBA{250, 204, 21, 190}, true)
		vector.DrawFilledCircle(dst, px, py, 5, color.RGBA{255, 255, 255, 245}, true)

	case "fire":
		if isUlt {
			// Spinning 5-point Fire Blast star!
			for i := 0; i < 5; i++ {
				a := float64(frame)*0.22 + float64(i)*(math.Pi*2/5)
				ex := px + float32(math.Cos(a)*22)
				ey := py + float32(math.Sin(a)*22)
				vector.StrokeLine(dst, px, py, ex, ey, 6.0, color.RGBA{249, 115, 22, 220}, true)
				vector.DrawFilledCircle(dst, ex, ey, 5.5, color.RGBA{253, 224, 71, 235}, true)
			}
			vector.DrawFilledCircle(dst, px, py, 11, color.RGBA{239, 68, 68, 230}, true)
			return
		}
		for k := 0; k < 4; k++ {
			back := float32(k) * 0.14
			bx := px - float32(pr.vx)*back*2.2
			by := py - float32(pr.vy)*back*2.2 + float32(math.Sin(float64(frame+k*3)*0.4)*3.5)
			r := float32(12 - k*2)
			c := color.RGBA{255, uint8(210 - k*40), uint8(60 - k*15), uint8(230 - k*35)}
			vector.DrawFilledCircle(dst, bx, by, r, c, true)
		}
		vector.DrawFilledCircle(dst, px, py, 5, color.RGBA{255, 250, 210, 245}, true)

	case "water":
		// Surf / Whirlpool crescent with white foam crest
		for k := 0; k < 5; k++ {
			back := float32(k) * 0.12
			bx := px - float32(pr.vx)*back*2.0
			by := py - float32(pr.vy)*back*2.0 + float32(math.Cos(float64(frame+k*2)*0.45)*5.0)
			r := float32(10) - float32(k)*1.5
			vector.DrawFilledCircle(dst, bx, by, r, color.RGBA{56, 189, 248, uint8(220 - k*30)}, true)
			vector.StrokeCircle(dst, bx, by, r+2, 1.4, color.RGBA{255, 255, 255, 190}, true)
		}

	case "grass":
		// Wavy Vine Whip curve + razor leaves
		mx := (sx + px) / 2
		my := (sy+py)/2 + float32(math.Sin(float64(frame)*0.3)*14)
		vector.StrokeLine(dst, sx, sy, mx, my, 3.0, color.RGBA{34, 197, 94, 210}, true)
		vector.StrokeLine(dst, mx, my, px, py, 3.0, color.RGBA{34, 197, 94, 210}, true)
		for k := -1; k <= 1; k++ {
			ang := float64(frame)*0.3 + float64(k)*0.6
			lx := px + float32(math.Cos(ang)*11)
			ly := py + float32(math.Sin(ang)*11)
			x2 := lx + float32(math.Cos(ang+0.8)*10)
			y2 := ly + float32(math.Sin(ang+0.8)*10)
			vector.StrokeLine(dst, lx, ly, x2, y2, 4.5, color.RGBA{34, 197, 94, 235}, true)
		}

	case "ice":
		// Blizzard / Ice beam + spinning crystal shards
		vector.StrokeLine(dst, sx, sy, px, py, 5, color.RGBA{125, 211, 252, 140}, true)
		for i := 0; i < 3; i++ {
			a := float64(frame)*0.22 + float64(i)*math.Pi/3.0
			dx := float32(math.Cos(a) * 12)
			dy := float32(math.Sin(a) * 12)
			vector.StrokeLine(dst, px-dx, py-dy, px+dx, py+dy, 2.5, color.RGBA{224, 242, 254, 240}, true)
		}

	case "dark", "ghost":
		// Shadow Ball: irregular pulsing dark-violet orb
		r := float32(11 + math.Sin(float64(frame)*0.4)*2.5)
		vector.DrawFilledCircle(dst, px, py, r+4, color.RGBA{88, 28, 135, 130}, true)
		vector.DrawFilledCircle(dst, px, py, r, color.RGBA{59, 7, 100, 235}, true)
		vector.StrokeCircle(dst, px, py, r+2, 1.8, color.RGBA{192, 132, 252, 210}, true)

	case "dragon":
		// Draco Meteor: diagonal meteors streaking down
		for k := -1; k <= 1; k++ {
			mx := px + float32(k*16)
			my := py + float32(k*10)
			vector.StrokeLine(dst, mx-24, my-28, mx, my, 4.0, color.RGBA{99, 102, 241, 180}, true)
			vector.DrawFilledCircle(dst, mx, my, 7, color.RGBA{56, 189, 248, 235}, true)
		}

	case "fighting":
		// Sonic focus rings along the path
		for k := 0; k < 3; k++ {
			back := float32(k) * 0.16
			bx := px - float32(pr.vx)*back*2.0
			by := py - float32(pr.vy)*back*2.0
			vector.StrokeCircle(dst, bx, by, float32(8+k*4), 2.2, color.RGBA{248, 113, 113, uint8(220 - k*50)}, true)
		}

	case "psychic":
		for k := 0; k < 3; k++ {
			r := float32(6 + (frame+k*4)%14)
			a := uint8(230 - int(r)*12)
			vector.StrokeCircle(dst, px, py, r, 2.2, color.RGBA{192, 132, 252, a}, true)
		}

	default:
		glow := col
		glow.A = 120
		vector.DrawFilledCircle(dst, px, py, 14, glow, true)
		vector.DrawFilledCircle(dst, px, py, 8, col, true)
		vector.DrawFilledCircle(dst, px, py, 4, color.RGBA{255, 255, 255, 240}, true)
	}
}

// drawActionIcon renders anime/manga expressive icons.
func drawActionIcon(dst *ebiten.Image, cx, cy float32, kind, elem string) {
	col := elementColor(elem)
	switch kind {
	case "hit":
		for i := 0; i < 6; i++ {
			a := float64(i) * math.Pi / 3.0
			x1 := cx + float32(math.Cos(a)*4)
			y1 := cy + float32(math.Sin(a)*4)
			x2 := cx + float32(math.Cos(a)*11)
			y2 := cy + float32(math.Sin(a)*11)
			vector.StrokeLine(dst, x1, y1, x2, y2, 2.4, col, true)
		}
		vector.DrawFilledCircle(dst, cx, cy, 4, color.RGBA{255, 255, 255, 245}, true)
	case "crit":
		for i := 0; i < 4; i++ {
			a := float64(i)*math.Pi/2.0 + math.Pi/4.0
			x1 := cx + float32(math.Cos(a)*3)
			y1 := cy + float32(math.Sin(a)*3)
			x2 := cx + float32(math.Cos(a)*14)
			y2 := cy + float32(math.Sin(a)*14)
			vector.StrokeLine(dst, x1, y1, x2, y2, 3.0, color.RGBA{250, 204, 21, 245}, true)
		}
		vector.DrawFilledCircle(dst, cx, cy, 5, color.RGBA{255, 255, 255, 250}, true)
	case "sweat":
		vector.DrawFilledCircle(dst, cx, cy+3, 4.5, color.RGBA{56, 189, 248, 225}, true)
		vector.StrokeLine(dst, cx, cy-4, cx, cy+2, 3.0, color.RGBA{186, 230, 253, 230}, true)
	case "attack":
		vector.DrawFilledCircle(dst, cx, cy, 7, col, true)
		vector.DrawFilledCircle(dst, cx, cy, 3.5, color.RGBA{255, 255, 255, 240}, true)
	case "dodge":
		vector.StrokeLine(dst, cx-8, cy-3, cx+6, cy-3, 2, color.RGBA{203, 213, 225, 230}, true)
		vector.StrokeLine(dst, cx-5, cy+2, cx+9, cy+2, 2, color.RGBA{203, 213, 225, 230}, true)
	case "win":
		vector.DrawFilledCircle(dst, cx-3, cy, 4.5, color.RGBA{244, 63, 94, 240}, true)
		vector.DrawFilledCircle(dst, cx+3, cy, 4.5, color.RGBA{244, 63, 94, 240}, true)
		vector.StrokeCircle(dst, cx, cy+1, 10, 1.6, color.RGBA{250, 204, 21, 220}, true)
	}
}

// drawCrown renders a mini 6px golden crown above streak leaders (#87).
func drawCrown(dst *ebiten.Image, cx, cy float32, alpha float32) {
	a := uint8(240 * alpha)
	col := color.RGBA{250, 204, 21, a}
	vector.DrawFilledRect(dst, cx-6, cy, 12, 4, col, true)
	vector.StrokeLine(dst, cx-6, cy, cx-4, cy-4, 2.0, col, true)
	vector.StrokeLine(dst, cx, cy, cx, cy-5, 2.0, col, true)
	vector.StrokeLine(dst, cx+6, cy, cx+4, cy-4, 2.0, col, true)
}

// drawSurpriseMark draws a yellow '!' alert above the fighter before an attack (#79).
func drawSurpriseMark(dst *ebiten.Image, cx, cy, alpha float32) {
	a := uint8(245 * alpha)
	col := color.RGBA{250, 204, 21, a}
	vector.StrokeLine(dst, cx, cy-11, cx, cy-3, 3.0, col, true)
	vector.DrawFilledCircle(dst, cx, cy+1, 2.0, col, true)
}

// drawSpeedLines renders faint radial anime speed lines during dashes/Ultimates (#62).
func drawSpeedLines(dst *ebiten.Image, cx, cy float32, col color.RGBA, frame int) {
	c := col
	c.A = 85
	for i := 0; i < 8; i++ {
		ang := float64(i)*(math.Pi/4.0) + float64(frame)*0.08
		r1 := float64(38 + (frame*3+i*7)%18)
		r2 := r1 + 22
		vector.StrokeLine(dst, cx+float32(math.Cos(ang)*r1), cy+float32(math.Sin(ang)*r1), cx+float32(math.Cos(ang)*r2), cy+float32(math.Sin(ang)*r2), 1.6, c, true)
	}
}

// drawEnergyBar renders a 2px Ultimate charge bar below the HP bar (#85).
func drawEnergyBar(dst *ebiten.Image, x, y, w float32, charge float64, alpha float32) {
	if alpha <= 0.05 {
		return
	}
	a := uint8(220 * alpha)
	vector.DrawFilledRect(dst, x, y, w, 2.2, color.RGBA{15, 23, 42, a}, true)
	fw := float32(float64(w) * math.Max(0, math.Min(1.0, charge)))
	if fw > 1 {
		c := color.RGBA{56, 189, 248, a}
		if charge >= 0.95 {
			c = color.RGBA{250, 204, 21, a}
		}
		vector.DrawFilledRect(dst, x, y, fw, 2.2, c, true)
	}
}

// drawLastHits renders up to 2 mini colored dots showing the last elemental hits received (#89).
func drawLastHits(dst *ebiten.Image, x, y float32, hits [2]string, alpha float32) {
	if alpha <= 0.05 {
		return
	}
	for i, el := range hits {
		if el == "" {
			continue
		}
		c := elementColor(el)
		c.A = uint8(230 * alpha)
		vector.DrawFilledCircle(dst, x+float32(i*7), y, 2.5, c, true)
	}
}
