package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"image"
	"image/color"
	_ "image/png"
	"io"
	"math"
	"math/rand"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
	"wpokemon-arena/types"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"
	"golang.org/x/image/font/gofont/gobold"
)

const (
	dirDown  = 0
	dirLeft  = 1
	dirRight = 2
	dirUp    = 3
)

var elemColors = map[string]color.RGBA{
	"fire":     {255, 107, 53, 255},
	"water":    {52, 152, 219, 255},
	"grass":    {46, 204, 113, 255},
	"electric": {250, 204, 21, 255},
	"ice":      {116, 185, 255, 255},
	"psychic":  {168, 85, 247, 255},
	"dragon":   {108, 92, 231, 255},
	"dark":     {148, 163, 184, 255},
	"fighting": {239, 68, 68, 255},
	"normal":   {203, 213, 225, 255},
}

var painLines = []string{"Ouch!", "Argh!", "That hurt!", "Nooo!", "Oof!", "Yikes!"}
var critPainLines = []string{"OUCH!!", "NO WAY!!", "SO STRONG!", "AGHHH!!"}
var lowHpLines = []string{"I won't give up!", "Still standing!", "Hanging in there!"}
var dodgeLines = []string{"Too slow!", "Missed me!", "Dodged!"}
var attackLines = []string{"Take this!", "Gotcha!", "Hyah!", "Eat this!"}

func elementColor(el string) color.RGBA {
	if c, ok := elemColors[strings.ToLower(strings.TrimSpace(el))]; ok {
		return c
	}
	return elemColors["electric"]
}

func findSpritePath(specie, spriteHint string) string {
	return resolveOrDownloadSprite(specie, spriteHint, "", "")
}

const maxCachedSprites = 80

func isValidPNG(data []byte) bool {
	if len(data) < 24 {
		return false
	}
	return data[0] == 0x89 && data[1] == 'P' && data[2] == 'N' && data[3] == 'G' &&
		data[4] == 0x0d && data[5] == 0x0a && data[6] == 0x1a && data[7] == 0x0a
}

func evictOldestSprites(dir string, maxFiles int, keep string) {
	if maxFiles < 1 {
		maxFiles = 1
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	type item struct {
		path  string
		mtime time.Time
	}
	var list []item
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(strings.ToLower(e.Name()), ".png") {
			continue
		}
		full := filepath.Join(dir, e.Name())
		if full == keep {
			continue
		}
		if info, err := e.Info(); err == nil {
			list = append(list, item{path: full, mtime: info.ModTime()})
		}
	}
	total := len(list)
	if keep != "" {
		total++
	}
	if total <= maxFiles {
		return
	}
	sort.Slice(list, func(i, j int) bool { return list[i].mtime.Before(list[j].mtime) })
	toRemove := total - maxFiles
	for i := 0; i < toRemove && i < len(list); i++ {
		_ = os.Remove(list[i].path)
	}
}

func resolveOrDownloadSprite(specie, spriteHint, spritePathHint, pmdID string) string {
	if p := strings.TrimSpace(spritePathHint); p != "" {
		if st, err := os.Stat(p); err == nil && !st.IsDir() {
			return p
		}
	}
	key := strings.TrimSpace(strings.ToLower(spriteHint))
	if key == "" {
		key = strings.TrimSpace(strings.ToLower(specie))
	}
	if key == "" {
		key = "pikachu"
	}
	key = strings.ReplaceAll(key, " ", "_")

	home, err := os.UserHomeDir()
	if err != nil {
		return ""
	}
	extPattern := filepath.Join(home, ".vscode", "extensions", "wpipe.wpokemon-*", "media", "sprites", "pokemons")
	extDirs, _ := filepath.Glob(extPattern)
	sort.Sort(sort.Reverse(sort.StringSlice(extDirs)))

	searchDirs := []string{
		filepath.Join(home, ".wpokemon", "sprites", "pokemons"),
		filepath.Join(home, ".config", "Code", "User", "globalStorage", "wpipe.wpokemon", "sprites"),
		filepath.Join(home, ".local", "share", "code-server", "User", "globalStorage", "wpipe.wpokemon", "sprites"),
	}
	if cfgDir, cfgErr := os.UserConfigDir(); cfgErr == nil && cfgDir != "" {
		searchDirs = append(searchDirs, filepath.Join(cfgDir, "Code", "User", "globalStorage", "wpipe.wpokemon", "sprites"))
	}
	searchDirs = append(searchDirs, extDirs...)
	for _, dir := range searchDirs {
		p := filepath.Join(dir, key+".png")
		if st, err := os.Stat(p); err == nil && !st.IsDir() {
			now := time.Now()
			_ = os.Chtimes(p, now, now)
			return p
		}
	}

	// Lazy download for opponent/extended sprites (render-only cache, does not unlock in farm)
	cleanPmd := strings.TrimSpace(pmdID)
	if cleanPmd != "" {
		cacheDir := filepath.Join(home, ".wpokemon", "sprites", "pokemons")
		if err := os.MkdirAll(cacheDir, 0o755); err == nil {
			dest := filepath.Join(cacheDir, key+".png")
			client := &http.Client{Timeout: 4 * time.Second}
			url := fmt.Sprintf("https://raw.githubusercontent.com/PMDCollab/SpriteCollab/master/sprite/%s/Walk-Anim.png", cleanPmd)
			if resp, err := client.Get(url); err == nil {
				defer resp.Body.Close()
				if resp.StatusCode == http.StatusOK {
					if data, err := io.ReadAll(io.LimitReader(resp.Body, 2<<20)); err == nil && isValidPNG(data) {
						if tmp, err := os.CreateTemp(cacheDir, key+".*.tmp"); err == nil {
							tmpName := tmp.Name()
							_, wErr := tmp.Write(data)
							cErr := tmp.Close()
							if wErr == nil && cErr == nil && os.Rename(tmpName, dest) == nil {
								evictOldestSprites(cacheDir, maxCachedSprites, dest)
								return dest
							}
							_ = os.Remove(tmpName)
						}
					}
				}
			}
		}
	}

	for _, dir := range searchDirs {
		p := filepath.Join(dir, "pikachu.png")
		if st, err := os.Stat(p); err == nil && !st.IsDir() {
			return p
		}
	}
	return ""
}

// detectWalkSheetCols inspects alpha-empty vertical columns across an 8-row
// PMDCollab Walk-Anim.png spritesheet to determine its true frame column count.
func detectWalkSheetCols(img image.Image, w, h, frameH int) int {
	b := img.Bounds()
	emptyX := make([]bool, w)
	for x := 0; x < w; x++ {
		empty := true
		for y := 0; y < h; y++ {
			_, _, _, a := img.At(b.Min.X+x, b.Min.Y+y).RGBA()
			if a > 0 {
				empty = false
				break
			}
		}
		emptyX[x] = empty
	}
	maxCols := w / 16
	if maxCols > 16 {
		maxCols = 16
	}
	for cols := maxCols; cols >= 2; cols-- {
		if w%cols != 0 {
			continue
		}
		fw := w / cols
		allClear := true
		for k := 1; k < cols; k++ {
			bx := k * fw
			if !emptyX[bx] && !emptyX[bx-1] {
				allClear = false
				break
			}
		}
		if allClear {
			return cols
		}
	}
	if frameH < 1 {
		frameH = 1
	}
	cols := w / frameH
	if cols < 1 {
		cols = 1
	}
	return cols
}

func loadAllDirFrames(path string) [4][]*ebiten.Image {
	var out [4][]*ebiten.Image
	if path == "" {
		return out
	}
	f, err := os.Open(path)
	if err != nil {
		return out
	}
	defer f.Close()

	img, _, err := image.Decode(f)
	if err != nil {
		return out
	}
	b := img.Bounds()
	w, h := b.Dx(), b.Dy()
	if w < 4 || h < 4 {
		return out
	}
	frameW := w / 4
	frameH := frameW
	// Handle 8-row PMDCollab Walk-Anim.png sheets (variable column count)
	if h%8 == 0 && w*12 != h*4 {
		frameH = h / 8
		if frameH < 1 {
			frameH = 1
		}
		cols := detectWalkSheetCols(img, w, h, frameH)
		frameW = w / cols
	}
	if frameW < 1 {
		frameW = 1
	}
	if frameH < 1 {
		frameH = 1
	}
	sheet := ebiten.NewImageFromImage(img)
	for row := 0; row < 4; row++ {
		srcY := row * frameH
		if srcY+frameH > h {
			srcY = h - frameH
			if srcY < 0 {
				srcY = 0
			}
		}
		frames := make([]*ebiten.Image, 0, 4)
		for col := 0; col < 4; col++ {
			x0 := col * frameW
			if x0+frameW > w {
				break
			}
			sub := sheet.SubImage(image.Rect(x0, srcY, x0+frameW, srcY+frameH)).(*ebiten.Image)
			frames = append(frames, sub)
		}
		out[row] = frames
	}
	return out
}

type afterimage struct {
	img   *ebiten.Image
	x, y  float64
	flipX bool
	scale float64
	life  float32
	maxL  float32
	col   color.RGBA
}

type footprint struct {
	x, y float32
	life float32
	maxL float32
}

type coinDrop struct {
	sx, sy float64
	ex, ey float64
	t      float64
}

type fighterState struct {
	owner         string
	name          string
	elem          string
	level         int
	isShiny       bool
	winStreak     int
	hasBuff       bool
	hudBorder     color.RGBA
	nameColor     color.RGBA
	fallbackCol   color.RGBA
	frames        [4][]*ebiten.Image
	dir           int
	flipX         bool
	x, y          float64
	vx, vy        float64
	targetX       float64
	targetY       float64
	jumpZ         float64
	jumpVz        float64
	stretchX      float64
	stretchY      float64
	tilt          float64
	spinAngle     float64
	zoomFactor    float64
	shakeX        float64
	retargetTimer int
	idleTimer     int
	aimLockTimer  int
	surpriseTimer int
	chargeTimer   int
	dashFrames    int
	aiMode        int // 0=chase/flank, 1=scatter, 2=flee
	aiModeTimer   int
	dispHp        float64
	lagHp         float64
	tgtHp         float64
	ultCharge     float64
	lastHits      [2]string
	flash         float64
	impactFrame   int
	frostTimer    int
	protectTimer  int
	statusElem    string
	statusTimer   int
	comboCount    int
	ko            bool
	won           bool
	bubbleText    string
	bubbleTimer   int
	bubbleCol     color.RGBA
	ultBanner     string
	ultTimer      int
	iconElem      string
	iconKind      string
	iconTimer     int
}

type projectile struct {
	x, y           float64
	startX, startY float64
	vx, vy         float64
	elem           string
	target         *fighterState
	round          types.DuelRound
	col            color.RGBA
	waveIdx        int
	steps          int
	maxSteps       int
}

type particle struct {
	x, y   float32
	vx, vy float32
	life   float32
	maxL   float32
	size   float32
	col    color.RGBA
}

type shockwave struct {
	x, y  float32
	r     float32
	maxR  float32
	alpha float32
	col   color.RGBA
}

type floatingText struct {
	x, y  float32
	text  string
	life  float32
	maxL  float32
	scale float64
	angle float64
	col   color.RGBA
}

type overlayGame struct {
	duel        types.DuelPayload
	prevFocus   uintptr
	scrW, scrH   int
	spriteScale  float64
	targetScale  float64
	opacity      float64
	revealClicks int
	lastClickAt  time.Time
	bottomZone   bool
	sfx         *soundFX
	boldFace    *text.GoTextFace
	smallFace   *text.GoTextFace
	bigFace     *text.GoTextFace
	shadowImg   *ebiten.Image
	fxLayer     *ebiten.Image
	atk         *fighterState
	def         *fighterState
	rounds      []types.DuelRound
	durationMs     int
	totalWaves     int
	waveFrames     int
	nextWaveAt     int
	waveIdx        int
	startedAt      time.Time
	waveIntervalMs int64
	nextWaveMs     int64
	outroStartMs   int64
	frame          int
	introFrames int
	vsFrames    int
	hitStop     int
	globalShake float64
	hudAlpha    float32
	finishFrame int
	outroStart  int
	outroEnd    int

	projectiles []*projectile
	afterimages []afterimage
	footprints  []footprint
	coins       []coinDrop
	particles   []particle
	waves       []shockwave
	floats      []floatingText
	rng         *rand.Rand
}

func newOverlayGame(duel types.DuelPayload, scrW, scrH int) (*overlayGame, error) {
	if scrW < 640 {
		scrW = 1920
	}
	if scrH < 480 {
		scrH = 1080
	}
	boldSrc, err := text.NewGoTextFaceSource(bytes.NewReader(gobold.TTF))
	if err != nil {
		return nil, err
	}

	rounds := duel.Rounds
	if len(rounds) == 0 {
		defWon := duel.DefenderWon
		atkHpEnd, defHpEnd := 56, 0
		lastActor, lastElem := "attacker", "electric"
		if defWon {
			atkHpEnd, defHpEnd = 0, 52
			lastActor, lastElem = "defender", "fire"
		}
		rounds = []types.DuelRound{
			{Actor: "attacker", Element: "electric", Damage: 18, Effectiveness: 1.0, AttackerHpPct: 100, DefenderHpPct: 82},
			{Actor: "defender", Element: "fire", Damage: 16, Effectiveness: 1.0, AttackerHpPct: 84, DefenderHpPct: 82},
			{Actor: "attacker", Element: "electric", Damage: 26, Effectiveness: 1.5, AttackerHpPct: 84, DefenderHpPct: 56, IsCrit: true},
			{Actor: "defender", Element: "fire", Damage: 28, Effectiveness: 1.0, AttackerHpPct: 56, DefenderHpPct: 56, IsDodged: true},
			{Actor: lastActor, Element: lastElem, Damage: 42, Effectiveness: 1.5, AttackerHpPct: atkHpEnd, DefenderHpPct: defHpEnd, IsUltimate: true, UltimateName: "Thunderbolt"},
		}
	}

	durMs := duel.DurationMs
	if durMs < 4000 {
		durMs = 5000
	}
	totalWaves := durMs / 750
	if totalWaves < len(rounds) {
		totalWaves = len(rounds)
	}
	if totalWaves < 8 {
		totalWaves = 8
	}
	if totalWaves > 18 {
		totalWaves = 18
	}
	fightMs := durMs - 2000
	if fightMs < 2500 {
		fightMs = durMs
	}
	waveIntervalMs := int64(fightMs) / int64(totalWaves)
	if waveIntervalMs < 250 {
		waveIntervalMs = 250
	}
	waveFrames := (fightMs * 60) / (1000 * totalWaves)
	if waveFrames < 16 {
		waveFrames = 16
	}

	wager := duel.WagerCoins
	if wager < 500 {
		wager = 500
	}
	duel.WagerCoins = wager
	if duel.AttackerOwner == "" {
		duel.AttackerOwner = "You"
	}
	if duel.AttackerPetName == "" {
		duel.AttackerPetName = "Leader"
	}
	if duel.DefenderOwner == "" {
		duel.DefenderOwner = "Rival"
	}
	if duel.DefenderPetName == "" {
		duel.DefenderPetName = "Rival"
	}
	if duel.AttackerLevel <= 0 {
		duel.AttackerLevel = 10
	}
	if duel.DefenderLevel <= 0 {
		duel.DefenderLevel = 10
	}
	if duel.AttackerType == "" {
		duel.AttackerType = "electric"
	}
	if duel.DefenderType == "" {
		duel.DefenderType = "fire"
	}

	targetScale := duel.SpriteScale
	if targetScale < 0.75 || targetScale > 2.2 {
		targetScale = 1.0
	}
	initialClicks := 0
	if duel.Opacity >= 0.99 {
		initialClicks = 5
	}
	revealClicks, spScale, opacity, initialHudAlpha := advanceRevealStep(initialClicks, targetScale)
	bottomZone := !strings.EqualFold(strings.TrimSpace(duel.ArenaZone), "full")

	var atkPath, defPath string
	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		atkPath = resolveOrDownloadSprite(duel.AttackerSpecie, duel.AttackerSprite, duel.AttackerSpritePath, duel.AttackerPmdID)
	}()
	go func() {
		defer wg.Done()
		defPath = resolveOrDownloadSprite(duel.DefenderSpecie, duel.DefenderSprite, duel.DefenderSpritePath, duel.DefenderPmdID)
	}()
	wg.Wait()

	sh := ebiten.NewImage(48, 16)
	for sy := 0; sy < 16; sy++ {
		for sx := 0; sx < 48; sx++ {
			nx := (float64(sx) - 23.5) / 23.5
			ny := (float64(sy) - 7.5) / 7.5
			d2 := nx*nx + ny*ny
			if d2 < 1.0 {
				a := uint8(115.0 * (1.0 - d2) * (1.0 - d2))
				sh.Set(sx, sy, color.RGBA{2, 6, 23, a})
			}
		}
	}

	rng := rand.New(rand.NewSource(time.Now().UnixNano()))

	minY := 180.0
	maxY := math.Max(260.0, float64(scrH)-72.0)
	cy := float64(scrH) / 2.0
	if bottomZone {
		minY = float64(scrH) * 0.80
		maxY = math.Max(minY+40, float64(scrH)-54.0)
		cy = float64(scrH) * 0.89
	}
	cx := float64(scrW) / 2.0

	// 30% center spawn, 70% random elsewhere on screen
	spawnX, spawnY := cx, cy
	if rng.Float64() >= 0.30 {
		minX := 240.0
		maxX := math.Max(minX+160, float64(scrW)-240.0)
		for tries := 0; tries < 8; tries++ {
			rx := minX + rng.Float64()*(maxX-minX)
			ry := minY + rng.Float64()*(maxY-minY)
			if math.Hypot(rx-cx, ry-cy) > 120 {
				spawnX, spawnY = rx, ry
				break
			}
		}
	}

	atk := &fighterState{
		owner:         duel.AttackerOwner,
		name:          duel.AttackerPetName,
		elem:          duel.AttackerType,
		level:         duel.AttackerLevel,
		isShiny:       duel.AttackerShiny,
		winStreak:     duel.AttackerStreak,
		hasBuff:       duel.HasCodingBuff,
		hudBorder:     color.RGBA{248, 113, 113, 210},
		nameColor:     color.RGBA{252, 165, 165, 255},
		fallbackCol:   color.RGBA{250, 204, 21, 255},
		frames:        loadAllDirFrames(atkPath),
		dir:           dirDown,
		flipX:         false,
		x:             spawnX - 44,
		y:             spawnY,
		targetX:       spawnX - 72,
		targetY:       spawnY - 24,
		stretchX:      1,
		stretchY:      1,
		zoomFactor:    1,
		retargetTimer: 16,
		dispHp:        100,
		lagHp:         100,
		tgtHp:         100,
		ultCharge:     0.25,
	}
	def := &fighterState{
		owner:         duel.DefenderOwner,
		name:          duel.DefenderPetName,
		elem:          duel.DefenderType,
		level:         duel.DefenderLevel,
		isShiny:       duel.DefenderShiny,
		winStreak:     duel.DefenderStreak,
		hudBorder:     color.RGBA{56, 189, 248, 210},
		nameColor:     color.RGBA{147, 197, 253, 255},
		fallbackCol:   color.RGBA{239, 68, 68, 255},
		frames:        loadAllDirFrames(defPath),
		dir:           dirDown,
		flipX:         true,
		x:             spawnX + 44,
		y:             spawnY,
		targetX:       spawnX + 72,
		targetY:       spawnY + 24,
		stretchX:      1,
		stretchY:      1,
		zoomFactor:    1,
		retargetTimer: 20,
		dispHp:        100,
		lagHp:         100,
		tgtHp:         100,
		ultCharge:     0.20,
	}

	intro := 46 // Parabolic Pokéball entry
	return &overlayGame{
		duel:        duel,
		scrW:         scrW,
		scrH:         scrH,
		spriteScale:  spScale,
		targetScale:  targetScale,
		opacity:      opacity,
		revealClicks: revealClicks,
		bottomZone:   bottomZone,
		sfx:         newSoundFX(duel.EnableSound),
		boldFace:    &text.GoTextFace{Source: boldSrc, Size: 11},
		smallFace:   &text.GoTextFace{Source: boldSrc, Size: 10},
		bigFace:     &text.GoTextFace{Source: boldSrc, Size: 15},
		shadowImg:      sh,
		fxLayer:        ebiten.NewImage(scrW, scrH),
		atk:         atk,
		def:         def,
		rounds:      rounds,
		durationMs:     durMs,
		totalWaves:     totalWaves,
		waveFrames:     waveFrames,
		waveIntervalMs: waveIntervalMs,
		nextWaveMs:     550,
		introFrames:    intro,
		vsFrames:       intro + 28,
		hudAlpha:       initialHudAlpha,
		nextWaveAt:     intro + 18,
		rng:            rng,
	}, nil
}

func advanceRevealStep(clicks int, targetScale float64) (int, float64, float64, float32) {
	if clicks < 0 {
		clicks = 0
	}
	if clicks > 5 {
		clicks = 0
	}
	if targetScale < 0.75 || targetScale > 2.2 {
		targetScale = 1.0
	}
	t := float64(clicks) / 5.0
	scale := 0.50 + t*(targetScale-0.50)
	opacity := 0.15 + t*(1.0-0.15)
	hudAlpha := float32(0.20 + t*0.80)
	return clicks, scale, opacity, hudAlpha
}

func setFacingFromVector(f *fighterState, dx, dy float64) {
	f.flipX = dx < 0
	if math.Abs(dy) > math.Abs(dx)*1.75 {
		if dy >= 0 {
			f.dir = dirDown
		} else {
			f.dir = dirUp
		}
		return
	}
	if dy < -28 {
		f.dir = dirUp
	} else if dy > 28 {
		f.dir = dirLeft
	} else {
		f.dir = dirRight
	}
}

func directionFromVector(dx, dy float64) int {
	if math.Abs(dx) >= math.Abs(dy) {
		if dx >= 0 {
			return dirRight
		}
		return dirLeft
	}
	if dy >= 0 {
		return dirDown
	}
	return dirUp
}

func (g *overlayGame) spawnDust(x, y float64, count int) {
	for i := 0; i < count; i++ {
		g.particles = append(g.particles, particle{
			x:    float32(x + g.rng.Float64()*18 - 9),
			y:    float32(y + 20 + g.rng.Float64()*6 - 3),
			vx:   float32(g.rng.Float64()*1.8 - 0.9),
			vy:   float32(-0.3 - g.rng.Float64()*0.8),
			life: 16,
			maxL: 16,
			size: float32(3.0 + g.rng.Float64()*2.5),
			col:  color.RGBA{203, 213, 225, 190},
		})
	}
}

func (g *overlayGame) spawnAfterimage(f *fighterState) {
	frames := f.frames[f.dir]
	if len(frames) == 0 {
		return
	}
	idx := (g.frame / 8) % len(frames)
	fr := frames[idx]
	scale := (68.0 * g.spriteScale) / float64(fr.Bounds().Dx())
	g.afterimages = append(g.afterimages, afterimage{
		img:   fr,
		x:     f.x,
		y:     f.y + f.jumpZ,
		flipX: f.flipX,
		scale: scale,
		life:  12,
		maxL:  12,
		col:   elementColor(f.elem),
	})
}

func (g *overlayGame) updateFighter(f, opp *fighterState) {
	f.dispHp += (f.tgtHp - f.dispHp) * 0.22
	if f.lagHp > f.dispHp {
		f.lagHp += (f.dispHp - f.lagHp) * 0.05
	} else {
		f.lagHp = f.dispHp
	}
	f.flash *= 0.80
	f.shakeX *= -0.72
	f.stretchX += (1.0 - f.stretchX) * 0.18
	f.stretchY += (1.0 - f.stretchY) * 0.18
	f.tilt *= 0.88
	if f.impactFrame > 0 {
		f.impactFrame--
	}
	if f.spinAngle > 0 {
		f.spinAngle += 0.55
		if f.spinAngle >= math.Pi*2 {
			f.spinAngle = 0
		}
	}
	if f.won && g.finishFrame > 0 {
		// Zoom subtle 1.0x -> 1.15x + 360° celebratory spin (#69, #72)
		f.zoomFactor += (1.15 - f.zoomFactor) * 0.08
		spinStep := (g.frame / 8) % 4
		f.dir = spinStep
		f.flipX = spinStep == 1
		if g.frame == g.finishFrame-18 {
			f.bubbleText = "GG!"
			f.bubbleCol = color.RGBA{250, 204, 21, 255}
			f.bubbleTimer = 25
		}
	}

	if f.surpriseTimer > 0 {
		f.surpriseTimer--
	}
	if f.chargeTimer > 0 {
		f.chargeTimer--
		if g.frame%3 == 0 {
			c := elementColor(f.elem)
			g.particles = append(g.particles, particle{
				x:    float32(f.x + g.rng.Float64()*44 - 22),
				y:    float32(f.y + f.jumpZ + g.rng.Float64()*34 - 17),
				vx:   float32(-f.vx * 0.2),
				vy:   -1.4,
				life: 12,
				maxL: 12,
				size: 2.5,
				col:  c,
			})
		}
	}

	// Passive elemental idle effects (#81-83)
	if !f.ko && g.frame%14 == 0 {
		switch f.elem {
		case "fire":
			g.particles = append(g.particles, particle{x: float32(f.x - 10), y: float32(f.y + f.jumpZ + 6), vx: -0.4, vy: -1.1, life: 16, maxL: 16, size: 2.4, col: color.RGBA{255, 130, 40, 210}})
		case "electric":
			g.particles = append(g.particles, particle{x: float32(f.x + g.rng.Float64()*26 - 13), y: float32(f.y + f.jumpZ - 4), vx: 0, vy: -0.4, life: 10, maxL: 10, size: 2.2, col: color.RGBA{250, 204, 21, 220}})
		case "water":
			g.particles = append(g.particles, particle{x: float32(f.x + g.rng.Float64()*24 - 12), y: float32(f.y + f.jumpZ), vx: 0.2, vy: -0.9, life: 22, maxL: 22, size: 2.8, col: color.RGBA{125, 211, 252, 185}})
		}
	}

	if f.bubbleTimer > 0 {
		f.bubbleTimer--
	}
	if f.ultTimer > 0 {
		f.ultTimer--
	}
	if f.frostTimer > 0 {
		f.frostTimer--
	}
	if f.protectTimer > 0 {
		f.protectTimer--
	}
	if f.iconTimer > 0 {
		f.iconTimer--
	} else if f.dispHp > 0 && f.dispHp < 30 && !f.ko && g.frame%50 == 0 {
		f.iconKind = "sweat"
		f.iconTimer = 28
	}

	if f.statusTimer > 0 {
		f.statusTimer--
		if g.frame%6 == 0 {
			c := elementColor(f.statusElem)
			if f.statusElem == "fire" {
				c = color.RGBA{148, 163, 184, 180}
			}
			g.particles = append(g.particles, particle{
				x:    float32(f.x + g.rng.Float64()*24 - 12),
				y:    float32(f.y + f.jumpZ - 10 + g.rng.Float64()*16),
				vx:   float32(g.rng.Float64()*0.8 - 0.4),
				vy:   float32(-0.8 - g.rng.Float64()*0.6),
				life: 16,
				maxL: 16,
				size: 2.8,
				col:  c,
			})
		}
	}

	if f.dashFrames > 0 {
		f.dashFrames--
		if f.dashFrames%2 == 0 {
			g.spawnAfterimage(f)
		}
	}

	if f.aimLockTimer > 0 {
		f.aimLockTimer--
		setFacingFromVector(f, opp.x-f.x, opp.y-f.y)
	}

	if f.jumpZ < 0 || f.jumpVz != 0 {
		f.jumpZ += f.jumpVz
		f.jumpVz += 0.45
		if f.jumpZ >= 0 {
			f.jumpZ = 0
			f.jumpVz = 0
			f.stretchX = 1.18
			f.stretchY = 0.84
			g.spawnDust(f.x, f.y, 4)
		}
	}

	if f.ko {
		f.vx *= 0.8
		f.vy *= 0.8
		f.dir = dirDown
		f.flipX = false
		return
	}

	// Tactical idle/breathing pauses (#36)
	if f.idleTimer > 0 {
		f.idleTimer--
		f.vx *= 0.78
		f.vy *= 0.78
		setFacingFromVector(f, opp.x-f.x, opp.y-f.y)
		return
	}

	// Pac-Man ghost-inspired mode switching (0=Chase/Flank, 1=Scatter, 2=Flee)
	f.aiModeTimer--
	distToOpp := math.Hypot(opp.x-f.x, opp.y-f.y)
	if f.aiModeTimer <= 0 && g.finishFrame == 0 {
		if distToOpp > 125 {
			f.aiMode = 0 // Keep fighters tightly together
		} else if distToOpp < 65 {
			f.aiMode = 2
		} else {
			f.aiMode = g.rng.Intn(3)
		}
		f.aiModeTimer = 60 + g.rng.Intn(65)
		f.retargetTimer = 0
		if g.rng.Float64() < 0.30 {
			f.idleTimer = 18 + g.rng.Intn(22)
		}
	}

	minY := 140.0
	maxY := math.Max(240.0, float64(g.scrH)-72.0)
	cy := float64(g.scrH) / 2.0
	if g.bottomZone {
		minY = float64(g.scrH) * 0.80
		maxY = math.Max(minY+40, float64(g.scrH)-54.0)
		cy = float64(g.scrH) * 0.89
	}
	cx := float64(g.scrW) / 2.0
	minX := 160.0
	maxX := math.Max(260.0, float64(g.scrW)-160.0)
	halfW := math.Min(110.0, (maxX-minX)/2.0)
	halfH := math.Min(38.0, (maxY-minY)/2.0)

	f.retargetTimer--
	if f.retargetTimer <= 0 && g.finishFrame == 0 {
		var goalX, goalY float64
		switch f.aiMode {
		case 0:
			goalX = opp.x + opp.vx*18 + float64(g.rng.Intn(70)-35)
			goalY = opp.y + opp.vy*18 + float64(g.rng.Intn(40)-20)
		case 1:
			quadX, quadY := 1.0, 1.0
			if g.rng.Intn(2) == 0 {
				quadX = -1.0
			}
			if g.rng.Intn(2) == 0 {
				quadY = -1.0
			}
			goalX = cx + quadX*(40+g.rng.Float64()*math.Max(15, halfW-40))
			goalY = cy + quadY*(14+g.rng.Float64()*math.Max(10, halfH-14))
		default:
			dx := f.x - opp.x
			dy := f.y - opp.y
			d := math.Max(1.0, math.Hypot(dx, dy))
			goalX = f.x + (dx/d)*55
			goalY = f.y + (dy/d)*35
		}

		cardinals := [][2]float64{{38, 0}, {-38, 0}, {0, 24}, {0, -24}, {28, 20}, {-28, 20}, {28, -20}, {-28, -20}}
		bestScore := 1e9
		bestX, bestY := f.x, f.y
		for _, c := range cardinals {
			nx := math.Max(cx-halfW, math.Min(cx+halfW, f.x+c[0]))
			ny := math.Max(cy-halfH, math.Min(cy+halfH, f.y+c[1]))
			if math.Hypot(nx-f.x, ny-f.y) < 10 {
				continue
			}
			dot := (nx-f.x)*f.vx + (ny-f.y)*f.vy
			revPenalty := 0.0
			if dot < -6 {
				revPenalty = 110.0
			}
			score := math.Hypot(goalX-nx, goalY-ny) + revPenalty + g.rng.Float64()*60.0
			if score < bestScore {
				bestScore = score
				bestX, bestY = nx, ny
			}
		}
		f.targetX = bestX
		f.targetY = bestY
		f.retargetTimer = 24 + g.rng.Intn(22)

		if f.jumpZ == 0 && g.rng.Float64() < 0.14 {
			f.jumpVz = -5.0 - g.rng.Float64()*1.5
			f.stretchX = 0.86
			f.stretchY = 1.16
		}
	}

	if g.finishFrame == 0 {
		dx := f.targetX - f.x
		dy := f.targetY - f.y
		dist := math.Hypot(dx, dy)
		if f.aimLockTimer > 8 {
			f.vx *= 0.72
			f.vy *= 0.72
		} else if dist > 6 {
			spd := 1.15
			if f.dispHp < 30 {
				spd = 0.96 // Cautious slower pace when <30% HP (#77)
			}
			perpX := -dy / dist
			perpY := dx / dist
			sway := math.Sin(float64(g.frame)*0.09) * 0.35
			f.vx = f.vx*0.84 + ((dx/dist)*spd+perpX*sway)*0.16
			f.vy = f.vy*0.84 + ((dy/dist)*spd+perpY*sway)*0.16
			f.x += f.vx
			f.y += f.vy
			f.tilt = math.Max(-0.09, math.Min(0.09, f.vx*0.04))
			if g.frame%16 == 0 && f.jumpZ == 0 {
				g.footprints = append(g.footprints, footprint{x: float32(f.x), y: float32(f.y + 24), life: 34, maxL: 34})
			}
			if f.aimLockTimer <= 0 {
				// Occasional lateral strafe keeping eyes on opponent (#74)
				if g.frame%90 < 30 {
					setFacingFromVector(f, opp.x-f.x, opp.y-f.y)
				} else {
					setFacingFromVector(f, f.vx, f.vy)
				}
			}
		} else {
			f.vx *= 0.8
			f.vy *= 0.8
			setFacingFromVector(f, opp.x-f.x, opp.y-f.y)
		}
	} else {
		if !f.won {
			f.dir = dirDown
			f.flipX = false
		}
	}

	bounced := false
	if f.x < 90 {
		f.x = 90
		bounced = true
	} else if f.x > float64(g.scrW-90) {
		f.x = float64(g.scrW - 90)
		bounced = true
	}
	if f.y < minY {
		f.y = minY
		bounced = true
	} else if f.y > maxY {
		f.y = maxY
		bounced = true
	}
	if bounced && f.flash > 0.2 {
		g.spawnDust(f.x, f.y, 4) // Boundary bounce sparks/dust (#68)
	}
}

func (g *overlayGame) spawnWeatherParticles() {
	w := strings.ToLower(g.duel.Weather)
	cx := float64(g.scrW) / 2.0
	cy := float64(g.scrH) / 2.0
	if w == "rain" && g.frame%2 == 0 {
		g.particles = append(g.particles, particle{
			x:    float32(cx + g.rng.Float64()*840 - 420),
			y:    float32(cy - 280 + g.rng.Float64()*80),
			vx:   -1.2,
			vy:   7.5,
			life: 32,
			maxL: 32,
			size: 2.0,
			col:  color.RGBA{125, 211, 252, 130},
		})
	} else if (w == "snow" || w == "ice") && g.frame%4 == 0 {
		g.particles = append(g.particles, particle{
			x:    float32(cx + g.rng.Float64()*840 - 420),
			y:    float32(cy - 280),
			vx:   float32(g.rng.Float64()*1.2 - 0.6),
			vy:   2.2,
			life: 65,
			maxL: 65,
			size: 2.6,
			col:  color.RGBA{224, 242, 254, 165},
		})
	} else if (w == "sun" || w == "sunny") && g.frame%6 == 0 {
		g.particles = append(g.particles, particle{
			x:    float32(cx + g.rng.Float64()*720 - 360),
			y:    float32(cy + g.rng.Float64()*360 - 180),
			vx:   0.3,
			vy:   -0.8,
			life: 40,
			maxL: 40,
			size: 2.4,
			col:  color.RGBA{253, 224, 71, 130},
		})
	} else if g.frame%10 == 0 {
		// Gentle wind-blown petals/leaves in clear/sun weather (#65)
		g.particles = append(g.particles, particle{
			x:    float32(cx - 420),
			y:    float32(cy + g.rng.Float64()*340 - 170),
			vx:   1.8,
			vy:   0.45,
			life: 70,
			maxL: 70,
			size: 2.2,
			col:  color.RGBA{134, 239, 172, 130},
		})
	}
}

func (g *overlayGame) Update() error {
	if g.startedAt.IsZero() {
		g.startedAt = time.Now()
	}
	elapsedMs := time.Since(g.startedAt).Milliseconds()
	g.frame++
	if g.frame == 1 || g.frame == 2 || g.frame == 4 {
		enforceNoFocus(g.prevFocus, "wPokemon Arena")
	}
	// Panic hide corner + debounced progressive click-on-Pokemon reveal (5 clicks -> 1.0, 6th click -> 0.15 stealth)
	if g.frame > 4 {
		if cx, cy, clicked := getLeftClickPos(); clicked {
			if cx >= g.scrW-84 && cy >= g.scrH-36 {
				return ebiten.Termination
			}
			if time.Since(g.lastClickAt) >= 180*time.Millisecond {
				hitRadius := 58.0
				if math.Hypot(float64(cx)-g.atk.x, float64(cy)-g.atk.y) <= hitRadius ||
					math.Hypot(float64(cx)-g.def.x, float64(cy)-g.def.y) <= hitRadius {
					g.lastClickAt = time.Now()
					g.revealClicks, g.spriteScale, g.opacity, g.hudAlpha = advanceRevealStep(g.revealClicks+1, g.targetScale)
				}
			}
		}
	}

	if g.finishFrame > 0 && g.frame >= g.finishFrame-18 {
		g.hudAlpha = float32(math.Max(0, float64(g.finishFrame-g.frame)/18.0)) // Smooth HUD fade-out (#70)
	}

	if g.globalShake > 0.2 {
		g.globalShake *= 0.80
	} else {
		g.globalShake = 0
	}

	if g.hitStop > 0 {
		g.hitStop--
		return nil
	}

	if g.frame == g.introFrames {
		g.waves = append(g.waves,
			shockwave{x: float32(g.atk.x), y: float32(g.atk.y), r: 6, maxR: 52, alpha: 1, col: elementColor(g.atk.elem)},
			shockwave{x: float32(g.def.x), y: float32(g.def.y), r: 6, maxR: 52, alpha: 1, col: elementColor(g.def.elem)},
		)
		// Shiny star burst on Pokéball open (#90)
		for _, f := range []*fighterState{g.atk, g.def} {
			if f.isShiny {
				for s := 0; s < 14; s++ {
					ang := float64(s) * math.Pi * 2 / 14.0
					g.particles = append(g.particles, particle{
						x: float32(f.x), y: float32(f.y),
						vx: float32(math.Cos(ang) * 2.6), vy: float32(math.Sin(ang) * 2.6),
						life: 24, maxL: 24, size: 3.2, col: color.RGBA{250, 204, 21, 245},
					})
				}
			}
		}
	}

	// Curious look toward user (dirDown) for 0.2s before facing each other (#73)
	if g.frame == g.introFrames+12 {
		g.atk.dir, g.atk.flipX = dirRight, false
		g.def.dir, g.def.flipX = dirRight, true
	}

	if g.frame > g.introFrames {
		g.updateFighter(g.atk, g.def)
		g.updateFighter(g.def, g.atk)
	}
	g.spawnWeatherParticles()

	// Pre-attack surprise '!' & charge aura 0.25s before next wave (#63, #79)
	if g.frame > g.introFrames && g.finishFrame == 0 && g.waveIdx < g.totalWaves && g.frame == g.nextWaveAt-14 {
		rIdx := (g.waveIdx * len(g.rounds)) / g.totalWaves
		if rIdx < len(g.rounds) {
			shooter := g.atk
			if strings.ToLower(g.rounds[rIdx].Actor) != "attacker" {
				shooter = g.def
			}
			shooter.surpriseTimer = 14
			shooter.chargeTimer = 14
			shooter.stretchX, shooter.stretchY = 1.12, 0.90 // Crouch prep (#71)
		}
	}

	// Final tension aura sparks when both fighters <25% HP (#38)
	if g.atk.dispHp < 25 && g.def.dispHp < 25 && !g.atk.ko && !g.def.ko && g.frame%10 == 0 {
		g.particles = append(g.particles, particle{
			x:    float32(g.atk.x + g.rng.Float64()*40 - 20),
			y:    float32(g.atk.y + g.rng.Float64()*20 - 10),
			vx:   0,
			vy:   -1.8,
			life: 16,
			maxL: 16,
			size: 2.2,
			col:  color.RGBA{250, 204, 21, 180},
		})
	}

	if elapsedMs > 550 && g.finishFrame == 0 && elapsedMs >= g.nextWaveMs {
		if g.waveIdx >= g.totalWaves {
			winner, loser := g.atk, g.def
			if g.duel.DefenderWon {
				winner, loser = g.def, g.atk
			}
			loser.ko = true
			loser.tgtHp = 0
			winner.won = true
			winner.jumpVz = -8.5
			winner.stretchX = 0.85
			winner.stretchY = 1.18
			winner.bubbleText = fmt.Sprintf("%s wins! +%d$", winner.name, g.duel.WagerCoins)
			winner.bubbleCol = color.RGBA{250, 204, 21, 255}
			winner.bubbleTimer = 95
			winner.iconKind = "win"
			winner.iconTimer = 95
			g.sfx.playWin()

			// Arcing gold coins from loser to winner (#58)
			for i := 0; i < 6; i++ {
				g.coins = append(g.coins, coinDrop{
					sx: loser.x + float64(i*5-12),
					sy: loser.y - 10,
					ex: winner.x,
					ey: winner.y - 24,
					t:  -float64(i) * 0.08,
				})
			}

			for i := 0; i < 20; i++ {
				ang := g.rng.Float64() * math.Pi * 2
				spd := 1.5 + g.rng.Float64()*3.5
				g.particles = append(g.particles, particle{
					x:    float32(winner.x),
					y:    float32(winner.y - 20),
					vx:   float32(math.Cos(ang) * spd),
					vy:   float32(math.Sin(ang)*spd - 1.2),
					life: 45,
					maxL: 45,
					size: 3.2,
					col:  color.RGBA{250, 204, 21, 240},
				})
			}

			g.finishFrame = g.frame + 45
			g.outroStart = g.finishFrame
			g.outroEnd = g.outroStart + 22
			g.outroStartMs = elapsedMs + 850
		} else {
			g.triggerWave(g.waveIdx)
			g.waveIdx++
			g.nextWaveMs = elapsedMs + g.waveIntervalMs
			g.nextWaveAt = g.frame + g.waveFrames
		}
	}

	// Update coins (#58)
	aliveCoins := g.coins[:0]
	for _, c := range g.coins {
		c.t += 0.045
		if c.t < 1.0 {
			aliveCoins = append(aliveCoins, c)
		}
	}
	g.coins = aliveCoins

	// Update footprints (#35)
	aliveFP := g.footprints[:0]
	for _, fp := range g.footprints {
		fp.life--
		if fp.life > 0 {
			aliveFP = append(aliveFP, fp)
		}
	}
	g.footprints = aliveFP

	// Update angled 2D projectiles
	aliveProj := g.projectiles[:0]
	for i, pr := range g.projectiles {
		pr.steps++
		dx := pr.target.x - pr.x
		dy := (pr.target.y + pr.target.jumpZ) - pr.y
		dist := math.Hypot(dx, dy)
		spd := 15.5
		if dist <= spd+14 || pr.steps >= pr.maxSteps {
			g.onProjectileHit(pr)
			continue
		}
		pr.vx = (dx / dist) * spd
		pr.vy = (dy / dist) * spd
		pr.x += pr.vx
		pr.y += pr.vy

		for j := i + 1; j < len(g.projectiles); j++ {
			other := g.projectiles[j]
			if math.Hypot(pr.x-other.x, pr.y-other.y) < 22 {
				g.waves = append(g.waves, shockwave{x: float32(pr.x), y: float32(pr.y), r: 8, maxR: 52, alpha: 1, col: color.RGBA{255, 255, 255, 240}})
				break
			}
		}

		for k := 0; k < 2; k++ {
			g.particles = append(g.particles, particle{
				x:    float32(pr.x) + float32(g.rng.Float64()*8-4),
				y:    float32(pr.y) + float32(g.rng.Float64()*8-4),
				vx:   float32(g.rng.Float64()*1.6 - 0.8),
				vy:   float32(g.rng.Float64()*1.6 - 0.8),
				life: 14,
				maxL: 14,
				size: float32(2.2 + g.rng.Float64()*2.4),
				col:  pr.col,
			})
		}
		aliveProj = append(aliveProj, pr)
	}
	g.projectiles = aliveProj

	aliveA := g.afterimages[:0]
	for _, a := range g.afterimages {
		a.life--
		if a.life > 0 {
			aliveA = append(aliveA, a)
		}
	}
	g.afterimages = aliveA

	aliveP := g.particles[:0]
	for _, p := range g.particles {
		p.x += p.vx
		p.y += p.vy
		p.life--
		if p.life > 0 {
			aliveP = append(aliveP, p)
		}
	}
	g.particles = aliveP

	aliveW := g.waves[:0]
	for _, w := range g.waves {
		w.r += (w.maxR - w.r) * 0.22
		w.alpha -= 0.055
		if w.alpha > 0.02 {
			aliveW = append(aliveW, w)
		}
	}
	g.waves = aliveW

	aliveF := g.floats[:0]
	for _, ft := range g.floats {
		ft.y -= 0.72
		ft.life--
		if ft.life > 0 {
			aliveF = append(aliveF, ft)
		}
	}
	g.floats = aliveF

	if (g.outroStartMs > 0 && elapsedMs >= g.outroStartMs+420) || elapsedMs >= int64(g.durationMs)+400 {
		return ebiten.Termination
	}
	return nil
}

func (g *overlayGame) triggerWave(wIdx int) {
	rIdx := (wIdx * len(g.rounds)) / g.totalWaves
	if rIdx >= len(g.rounds) {
		rIdx = len(g.rounds) - 1
	}
	r := g.rounds[rIdx]
	if len(g.rounds) < g.totalWaves && wIdx != (rIdx*g.totalWaves)/len(g.rounds) {
		r.IsDodged = false
	}
	isAtk := strings.ToLower(r.Actor) == "attacker"
	if len(g.rounds) < g.totalWaves && wIdx%2 == 1 && wIdx < g.totalWaves-1 {
		isAtk = false
	}

	shooter, target := g.atk, g.def
	if !isAtk {
		shooter, target = g.def, g.atk
	}

	dx := target.x - shooter.x
	dy := target.y - shooter.y
	dist := math.Max(1, math.Hypot(dx, dy))
	shooter.aimLockTimer = 36
	setFacingFromVector(shooter, dx, dy)
	shooter.dashFrames = 10
	shooter.tilt = math.Max(-0.15, math.Min(0.15, (dx/dist)*0.14))
	shooter.vx += (dx / dist) * 3.0
	shooter.vy += (dy / dist) * 3.0
	if shooter.jumpZ == 0 {
		shooter.jumpVz = -4.5
		shooter.stretchX = 0.88
		shooter.stretchY = 1.15
	}
	g.spawnDust(shooter.x, shooter.y, 3)

	el := strings.ToLower(strings.TrimSpace(r.Element))
	if el == "" {
		el = shooter.elem
	}
	col := elementColor(el)
	shooter.iconElem = el
	shooter.iconKind = "attack"
	shooter.iconTimer = 28

	if r.IsUltimate && r.UltimateName != "" {
		shooter.ultCharge = 0
		shooter.ultBanner = strings.ToUpper(r.UltimateName) + "!"
		shooter.ultTimer = 46
		g.waves = append(g.waves, shockwave{x: float32(shooter.x), y: float32(shooter.y), r: 10, maxR: 54, alpha: 1, col: col})
	} else {
		shooter.ultCharge = math.Min(1.0, shooter.ultCharge+0.35)
		if g.rng.Float64() < 0.55 {
			shooter.bubbleText = attackLines[g.rng.Intn(len(attackLines))]
			shooter.bubbleCol = col
			shooter.bubbleTimer = 34
		}
	}

	sx := shooter.x + (dx/dist)*22
	sy := shooter.y + shooter.jumpZ + (dy/dist)*22
	g.projectiles = append(g.projectiles, &projectile{
		x:        sx,
		y:        sy,
		startX:   sx,
		startY:   sy,
		elem:     el,
		target:   target,
		round:    r,
		col:      col,
		waveIdx:  wIdx,
		maxSteps: 65,
	})
}

func (g *overlayGame) onProjectileHit(pr *projectile) {
	t := pr.target
	shooter := g.atk
	if t == g.atk {
		shooter = g.def
	}
	r := pr.round
	hx, hy := float32(t.x), float32(t.y+t.jumpZ)

	if r.IsDodged {
		shooter.comboCount = 0
		g.sfx.playDodge()
		t.protectTimer = 20
		if r.IsUltimate {
			t.spinAngle = 0.2 // Double-dodge somersault on Ultimate (#76)
		}
		if t.jumpZ == 0 {
			t.jumpVz = -7.8
			t.stretchX = 0.85
			t.stretchY = 1.2
		}
		t.dashFrames = 10
		t.bubbleText = dodgeLines[g.rng.Intn(len(dodgeLines))]
		t.bubbleCol = color.RGBA{148, 163, 184, 255}
		t.bubbleTimer = 42
		t.iconKind = "dodge"
		t.iconTimer = 32
		g.floats = append(g.floats, floatingText{
			x:     hx,
			y:     hy - 30,
			text:  "DODGE!",
			life:  38,
			maxL:  38,
			scale: 1.0,
			col:   color.RGBA{203, 213, 225, 255},
		})
	} else {
		shooter.comboCount++
		g.sfx.playHit(r.IsCrit || r.IsUltimate)
		t.lastHits = [2]string{t.lastHits[1], pr.elem} // Last 2 elemental hits (#89)
		t.flash = 1.0
		t.shakeX = 8.0
		t.stretchX = 1.22
		t.stretchY = 0.82
		vLen := math.Max(1, math.Hypot(pr.vx, pr.vy))
		slide := 16.0
		if r.IsCrit || r.IsUltimate {
			slide = 24.0
			g.hitStop = 3
			t.tilt = 0.34 // Pronounced stumble tilt on crit (#75)
			if r.IsUltimate {
				g.globalShake = 2.5
				t.impactFrame = 2
			}
		}
		t.x += (pr.vx / vLen) * slide
		t.y += (pr.vy / vLen) * slide
		g.spawnDust(t.x, t.y, 5)

		if pr.elem == "psychic" {
			t.jumpVz = -6.0
		} else if pr.elem == "ice" {
			t.frostTimer = 32
		} else if t.jumpZ == 0 {
			t.jumpVz = -4.2
		}
		if pr.elem == "electric" || pr.elem == "fire" {
			t.statusElem = pr.elem
			t.statusTimer = 45
		}

		dmg := r.Damage
		if dmg <= 0 {
			dmg = 12
		}
		tag := ""
		if r.IsUltimate && r.UltimateName != "" {
			tag = " " + r.UltimateName + "!"
		} else if r.IsCrit {
			tag = " CRIT!"
		}

		if r.IsCrit {
			t.bubbleText = critPainLines[g.rng.Intn(len(critPainLines))]
			t.iconKind = "crit"
			t.iconTimer = 42
			g.waves = append(g.waves, shockwave{x: hx, y: hy, r: 10, maxR: 62, alpha: 1, col: color.RGBA{250, 204, 21, 255}})
		} else if t.tgtHp < 30 {
			t.bubbleText = lowHpLines[g.rng.Intn(len(lowHpLines))]
			t.iconKind = "hit"
			t.iconTimer = 34
		} else {
			t.bubbleText = painLines[g.rng.Intn(len(painLines))]
			t.iconKind = "hit"
			t.iconTimer = 34
		}
		t.bubbleCol = color.RGBA{252, 165, 165, 255}
		t.bubbleTimer = 46
		t.iconElem = pr.elem

		angle := 0.0
		if r.IsCrit {
			angle = -0.10
		}
		g.floats = append(g.floats, floatingText{
			x:     hx,
			y:     hy - 36,
			text:  fmt.Sprintf("-%d HP%s", dmg, tag),
			life:  46,
			maxL:  46,
			scale: 1.0,
			angle: angle,
			col:   pr.col,
		})

		if shooter.comboCount >= 2 {
			g.floats = append(g.floats, floatingText{
				x:     float32(shooter.x),
				y:     float32(shooter.y - 68),
				text:  fmt.Sprintf("%dx COMBO!", shooter.comboCount),
				life:  34,
				maxL:  34,
				scale: 0.95,
				col:   color.RGBA{250, 204, 21, 255},
			})
		}

		if r.Effectiveness >= 1.4 {
			g.floats = append(g.floats, floatingText{
				x:     hx,
				y:     hy - 58,
				text:  "SUPER EFFECTIVE!",
				life:  48,
				maxL:  48,
				scale: 1.12,
				col:   color.RGBA{250, 204, 21, 255},
			})
		} else if r.Effectiveness > 0 && r.Effectiveness <= 0.72 {
			t.protectTimer = 18
			g.floats = append(g.floats, floatingText{
				x:     hx,
				y:     hy - 54,
				text:  "Not very effective...",
				life:  42,
				maxL:  42,
				scale: 0.9,
				col:   color.RGBA{148, 163, 184, 255},
			})
		}
	}

	g.waves = append(g.waves, shockwave{x: hx, y: hy, r: 6, maxR: 44, alpha: 1, col: pr.col})
	for i := 0; i < 14; i++ {
		ang := g.rng.Float64() * math.Pi * 2
		spd := 1.4 + g.rng.Float64()*3.4
		g.particles = append(g.particles, particle{
			x:    hx,
			y:    hy,
			vx:   float32(math.Cos(ang) * spd),
			vy:   float32(math.Sin(ang) * spd),
			life: 20,
			maxL: 20,
			size: float32(2.4 + g.rng.Float64()*2.6),
			col:  pr.col,
		})
	}

	progress := float64(pr.waveIdx+1) / float64(math.Max(1, float64(g.totalWaves)))
	atkInterp := float64(clampInt(r.AttackerHpPct, 0, 100))
	defInterp := float64(clampInt(r.DefenderHpPct, 0, 100))
	if len(g.rounds) > 1 {
		fIdx := progress * float64(len(g.rounds)-1)
		i0 := clampInt(int(math.Floor(fIdx)), 0, len(g.rounds)-1)
		i1 := clampInt(i0+1, 0, len(g.rounds)-1)
		frac := fIdx - float64(i0)
		atkInterp = float64(g.rounds[i0].AttackerHpPct)*(1-frac) + float64(g.rounds[i1].AttackerHpPct)*frac
		defInterp = float64(g.rounds[i0].DefenderHpPct)*(1-frac) + float64(g.rounds[i1].DefenderHpPct)*frac
	}
	if !r.IsDodged {
		minStep := math.Max(8.0, 100.0/float64(math.Max(1, float64(g.totalWaves))))
		floorHp := 12.0
		if (t == g.def && !g.duel.DefenderWon) || (t == g.atk && g.duel.DefenderWon) {
			floorHp = 0.0
		}
		if t == g.atk {
			nextHp := math.Min(g.atk.tgtHp-minStep, atkInterp)
			if nextHp < floorHp {
				nextHp = floorHp
			}
			g.atk.tgtHp = math.Max(0, math.Min(100, nextHp))
			g.def.tgtHp = math.Max(0, math.Min(100, math.Min(g.def.tgtHp, defInterp)))
		} else {
			nextHp := math.Min(g.def.tgtHp-minStep, defInterp)
			if nextHp < floorHp {
				nextHp = floorHp
			}
			g.def.tgtHp = math.Max(0, math.Min(100, nextHp))
			g.atk.tgtHp = math.Max(0, math.Min(100, math.Min(g.atk.tgtHp, atkInterp)))
		}
		if pr.waveIdx >= g.totalWaves-1 {
			if g.duel.DefenderWon {
				g.atk.tgtHp = 0
			} else {
				g.def.tgtHp = 0
			}
		}
	}
}

func clampInt(v, lo, hi int) int {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}

func drawHPBar(dst *ebiten.Image, x, y, w, h float32, dispPct, lagPct float64, borderCol color.RGBA, alpha float32) {
	if alpha <= 0.05 {
		return
	}
	if dispPct < 0 {
		dispPct = 0
	}
	if dispPct > 100 {
		dispPct = 100
	}
	a := uint8(235 * alpha)
	vector.DrawFilledRect(dst, x, y, w, h, color.RGBA{15, 23, 42, a}, true)
	if lagPct > dispPct {
		lagW := float32((float64(w) * math.Min(100, lagPct)) / 100.0)
		vector.DrawFilledRect(dst, x, y, lagW, h, color.RGBA{255, 255, 255, uint8(190 * alpha)}, true)
	}
	fillW := float32((float64(w) * dispPct) / 100.0)
	if fillW > 1 {
		col := color.RGBA{34, 197, 94, uint8(255 * alpha)}
		if dispPct <= 25 {
			col = color.RGBA{239, 68, 68, uint8(255 * alpha)}
		} else if dispPct <= 50 {
			col = color.RGBA{250, 204, 21, uint8(255 * alpha)}
		}
		vector.DrawFilledRect(dst, x, y, fillW, h, col, true)
		vector.DrawFilledRect(dst, x, y, fillW, 1.5, color.RGBA{255, 255, 255, uint8(85 * alpha)}, true)
	}
	bc := borderCol
	bc.A = uint8(float32(borderCol.A) * alpha)
	vector.StrokeRect(dst, x, y, w, h, 1.2, bc, true)
}

func (g *overlayGame) drawCenteredText(dst *ebiten.Image, s string, cx, y float64, face *text.GoTextFace, col color.RGBA, angle float64) {
	tw, th := text.Measure(s, face, 0)
	sop := &text.DrawOptions{}
	if angle != 0 {
		sop.GeoM.Translate(-tw/2, -th/2)
		sop.GeoM.Rotate(angle)
		sop.GeoM.Translate(cx+1, y+th/2+1)
	} else {
		sop.GeoM.Translate(cx-tw/2+1, y+1)
	}
	sop.ColorScale.ScaleWithColor(color.RGBA{2, 6, 23, col.A})
	text.Draw(dst, s, face, sop)

	op := &text.DrawOptions{}
	if angle != 0 {
		op.GeoM.Translate(-tw/2, -th/2)
		op.GeoM.Rotate(angle)
		op.GeoM.Translate(cx, y+th/2)
	} else {
		op.GeoM.Translate(cx-tw/2, y)
	}
	op.ColorScale.ScaleWithColor(col)
	text.Draw(dst, s, face, op)
}

func (g *overlayGame) drawFighter(dst *ebiten.Image, f *fighterState, gx, gy float64) {
	// Time-of-day shadow offset (#67)
	hr := time.Now().Hour()
	sunOff := float64(hr-12) * 0.65
	if g.shadowImg != nil {
		jumpFactor := math.Max(0.45, 1.0+f.jumpZ/90.0)
		sop := &ebiten.DrawImageOptions{}
		sop.GeoM.Scale(jumpFactor*g.spriteScale, jumpFactor*g.spriteScale)
		sop.GeoM.Translate(f.x+gx-24*jumpFactor*g.spriteScale+f.vx*2+sunOff, f.y+gy+22*g.spriteScale)
		dst.DrawImage(g.shadowImg, sop)
	}

	// Continuous 6px hover for flying/psychic types (#84)
	hoverY := 0.0
	if f.elem == "psychic" || f.elem == "dragon" {
		hoverY = -6.0 + math.Sin(float64(g.frame)*0.11)*3.0
	}

	cy := f.y + f.jumpZ + hoverY + gy
	drawX := f.x + f.shakeX + gx
	frames := f.frames[f.dir]
	if len(frames) == 0 {
		frames = f.frames[dirDown]
	}

	if f.dashFrames > 0 || f.ultTimer > 0 {
		drawSpeedLines(dst, float32(drawX), float32(cy), elementColor(f.elem), g.frame)
	}

	if len(frames) > 0 {
		moving := math.Hypot(f.vx, f.vy) > 0.25
		stepDiv := 14
		if f.dispHp < 25 && !f.ko {
			stepDiv = 8
		} else if moving {
			stepDiv = 10
		}
		idx := (g.frame / stepDiv) % len(frames)
		fr := frames[idx]
		bw, bh := fr.Bounds().Dx(), fr.Bounds().Dy()
		maxDim := bw
		if bh > maxDim {
			maxDim = bh
		}
		baseScale := (68.0 * g.spriteScale * f.zoomFactor) / float64(maxDim)
		sx := baseScale * f.stretchX
		sy := baseScale * f.stretchY

		// Subtle rain reflection underneath fighter (#64)
		if strings.EqualFold(g.duel.Weather, "rain") && !f.ko {
			rop := &ebiten.DrawImageOptions{Filter: ebiten.FilterNearest}
			if f.flipX {
				rop.GeoM.Scale(-sx, -sy*0.45)
				rop.GeoM.Translate(drawX+(float64(bw)*sx)/2, f.y+gy+38*g.spriteScale)
			} else {
				rop.GeoM.Scale(sx, -sy*0.45)
				rop.GeoM.Translate(drawX-(float64(bw)*sx)/2, f.y+gy+38*g.spriteScale)
			}
			rop.ColorScale.Scale(0.5, 0.7, 1.0, 0.22)
			dst.DrawImage(fr, rop)
		}

		op := &ebiten.DrawImageOptions{Filter: ebiten.FilterNearest}
		if f.flipX {
			op.GeoM.Scale(-sx, sy)
		} else {
			op.GeoM.Scale(sx, sy)
		}
		totalAngle := f.tilt + f.spinAngle
		if totalAngle != 0 {
			op.GeoM.Rotate(totalAngle)
		}
		if f.flipX {
			op.GeoM.Translate(drawX+(float64(bw)*sx)/2, cy-(float64(bh)*sy)/2)
		} else {
			op.GeoM.Translate(drawX-(float64(bw)*sx)/2, cy-(float64(bh)*sy)/2)
		}
		if f.impactFrame > 0 {
			op.ColorScale.Scale(1.4, 1.4, 1.4, 1.0)
		} else if f.ko {
			op.ColorScale.Scale(0.6, 0.6, 0.7, 0.85)
		} else if f.frostTimer > 0 {
			op.ColorScale.Scale(0.7, 0.95, 1.3, 1.0)
		} else if f.flash > 0.1 {
			op.ColorScale.Scale(1+float32(f.flash*1.1), 1+float32(f.flash*0.3), 1+float32(f.flash*0.3), 1.0)
		}
		dst.DrawImage(fr, op)
	} else {
		vector.DrawFilledCircle(dst, float32(drawX), float32(cy), float32(22*g.spriteScale), f.fallbackCol, true)
		vector.StrokeCircle(dst, float32(drawX), float32(cy), float32(22*g.spriteScale), 2, color.RGBA{255, 255, 255, 220}, true)
	}

	if f.protectTimer > 0 {
		drawProtectShield(dst, float32(drawX), float32(cy), float32(f.protectTimer)/20.0)
	}
	if f.surpriseTimer > 0 {
		drawSurpriseMark(dst, float32(drawX), float32(cy-34*g.spriteScale), float32(f.surpriseTimer)/14.0)
	}
	if f.winStreak > 0 && !f.ko {
		drawCrown(dst, float32(drawX), float32(cy-66*g.spriteScale), g.hudAlpha)
	}

	if f.ko {
		for k := 0; k < 3; k++ {
			a := float64(g.frame)*0.12 + float64(k)*(math.Pi*2/3)
			sx := float32(drawX + math.Cos(a)*20)
			sy := float32(cy - 28 + math.Sin(a)*6)
			vector.DrawFilledCircle(dst, sx, sy, 3.2, color.RGBA{250, 204, 21, 235}, true)
		}
	}

	hudA := g.hudAlpha
	if hudA > 0.05 {
		buffTag := ""
		if f.hasBuff {
			buffTag = " [BUFF]"
		}
		nc := f.nameColor
		nc.A = uint8(float32(f.nameColor.A) * hudA)
		label := fmt.Sprintf("Lv.%d %s (%s)%s", f.level, f.name, f.owner, buffTag)
		g.drawCenteredText(dst, label, drawX, cy-58*g.spriteScale, g.boldFace, nc, 0)
		drawMiniElemIcon(dst, float32(drawX-50), float32(cy-38*g.spriteScale), f.elem)
		drawHPBar(dst, float32(drawX-42), float32(cy-41*g.spriteScale), 88, 6, f.dispHp, f.lagHp, f.hudBorder, hudA)
		drawEnergyBar(dst, float32(drawX-42), float32(cy-33*g.spriteScale), 88, f.ultCharge, hudA)
		drawLastHits(dst, float32(drawX+50), float32(cy-38*g.spriteScale), f.lastHits, hudA)
	}

	if f.ultTimer > 0 && f.ultBanner != "" {
		tw, _ := text.Measure(f.ultBanner, g.boldFace, 0)
		bw := float32(tw) + 24
		bx := float32(drawX) - bw/2
		by := float32(cy - 90*g.spriteScale)
		drawRoundedPill(dst, bx, by, bw, 22, color.RGBA{15, 23, 42, 240}, elementColor(f.elem), float32(drawX), float32(cy-64), true)
		g.drawCenteredText(dst, f.ultBanner, drawX, float64(by+4), g.boldFace, color.RGBA{250, 204, 21, 255}, 0)
	} else if f.bubbleTimer > 0 && f.bubbleText != "" {
		tw, _ := text.Measure(f.bubbleText, g.smallFace, 0)
		bw := float32(tw) + 20
		bx := float32(drawX) - bw/2
		by := float32(cy - 86*g.spriteScale)
		drawRoundedPill(dst, bx, by, bw, 20, color.RGBA{15, 23, 42, 230}, f.bubbleCol, float32(drawX), float32(cy-62), true)
		g.drawCenteredText(dst, f.bubbleText, drawX, float64(by+4), g.smallFace, f.bubbleCol, 0)
	}

	if f.iconTimer > 0 && f.iconKind != "" {
		drawActionIcon(dst, float32(drawX+34*g.spriteScale), float32(cy-22), f.iconKind, f.iconElem)
	}
}

func (g *overlayGame) Draw(screen *ebiten.Image) {
	gx := math.Sin(float64(g.frame)*1.7) * g.globalShake
	gy := math.Cos(float64(g.frame)*2.1) * g.globalShake

	// Phase 1: Parabolic Pokéball throw from left/right screen edges (#31)
	if g.frame <= g.introFrames {
		t := float64(g.frame) / float64(g.introFrames)
		moveT := math.Min(1.0, t*1.45)
		openFrac := float32(0)
		if t > 0.70 {
			openFrac = float32((t - 0.70) / 0.30)
		}
		arcY := float32(-140.0 * math.Sin(moveT*math.Pi))
		ax := float32((g.atk.x-260)*(1.0-moveT) + g.atk.x*moveT)
		dx := float32((g.def.x+260)*(1.0-moveT) + g.def.x*moveT)
		drawPokeball(screen, ax, float32(g.atk.y)+arcY, 15, openFrac, float32(g.opacity))
		drawPokeball(screen, dx, float32(g.def.y)+arcY, 15, openFrac, float32(g.opacity))
		return
	}

	// Phase 3: Outro Pokéball recall
	if g.outroStart > 0 && g.frame >= g.outroStart {
		t := float32(g.frame-g.outroStart) / float32(g.outroEnd-g.outroStart)
		if t > 1 {
			t = 1
		}
		alpha := (1.0 - t) * float32(g.opacity)
		drawPokeball(screen, float32(g.atk.x), float32(g.atk.y), 14, 1.0-t, alpha)
		drawPokeball(screen, float32(g.def.x), float32(g.def.y), 14, 1.0-t, alpha)
		return
	}

	// Brief 0.5s "VS" flash (#32) & 1s weather icon (#57)
	if g.frame <= g.vsFrames {
		vsA := uint8(240 * g.opacity)
		g.drawCenteredText(screen, "VS", float64(g.scrW)/2, float64(g.scrH)/2-24, g.bigFace, color.RGBA{250, 204, 21, vsA}, -0.08)
	}
	if g.frame <= g.introFrames+65 && g.duel.Weather != "" && g.duel.Weather != "clear" {
		alpha := float32(g.opacity)
		if g.frame > g.introFrames+45 {
			alpha = (float32(g.introFrames+65-g.frame) / 20.0) * float32(g.opacity)
		}
		drawWeatherBadge(screen, float32(g.scrW)/2, float32(g.scrH)/2-64, strings.ToLower(g.duel.Weather), alpha)
	}

	// Render all VFX onto fxLayer so stealth opacity applies uniformly to projectiles, waves, particles, coins & floats
	if g.fxLayer == nil {
		g.fxLayer = ebiten.NewImage(g.scrW, g.scrH)
	}
	g.fxLayer.Clear()

	// Footprints (#35)
	for _, fp := range g.footprints {
		a := uint8(90 * (fp.life / fp.maxL))
		vector.DrawFilledCircle(g.fxLayer, fp.x+float32(gx), fp.y+float32(gy), 3.0, color.RGBA{15, 23, 42, a}, true)
	}

	// Afterimages (#16)
	for _, a := range g.afterimages {
		bw, bh := a.img.Bounds().Dx(), a.img.Bounds().Dy()
		op := &ebiten.DrawImageOptions{}
		if a.flipX {
			op.GeoM.Scale(-a.scale, a.scale)
			op.GeoM.Translate(a.x+gx+(float64(bw)*a.scale)/2, a.y+gy-(float64(bh)*a.scale)/2)
		} else {
			op.GeoM.Scale(a.scale, a.scale)
			op.GeoM.Translate(a.x+gx-(float64(bw)*a.scale)/2, a.y+gy-(float64(bh)*a.scale)/2)
		}
		alpha := (a.life / a.maxL) * 0.45
		op.ColorScale.Scale(float32(a.col.R)/255.0, float32(a.col.G)/255.0, float32(a.col.B)/255.0, alpha)
		g.fxLayer.DrawImage(a.img, op)
	}

	// Fighters (drawn onto fxLayer so stealth premultiplied alpha applies uniformly to sprites & all fighter VFX)
	if g.atk.y <= g.def.y {
		g.drawFighter(g.fxLayer, g.atk, gx, gy)
		g.drawFighter(g.fxLayer, g.def, gx, gy)
	} else {
		g.drawFighter(g.fxLayer, g.def, gx, gy)
		g.drawFighter(g.fxLayer, g.atk, gx, gy)
	}

	// Arcing gold coins (#58)
	for _, c := range g.coins {
		if c.t < 0 || c.t > 1 {
			continue
		}
		cx := float32(c.sx + (c.ex-c.sx)*c.t)
		cy := float32(c.sy + (c.ey-c.sy)*c.t - math.Sin(c.t*math.Pi)*65)
		vector.DrawFilledCircle(g.fxLayer, cx, cy, 5.5, color.RGBA{250, 204, 21, 245}, true)
		vector.StrokeCircle(g.fxLayer, cx, cy, 5.5, 1.4, color.RGBA{255, 255, 255, 220}, true)
	}

	for _, w := range g.waves {
		c := w.col
		c.A = uint8(255 * w.alpha)
		vector.StrokeCircle(g.fxLayer, w.x+float32(gx), w.y+float32(gy), w.r, 2.2, c, true)
	}

	for _, p := range g.particles {
		c := p.col
		c.A = uint8(float32(p.col.A) * (p.life / p.maxL))
		vector.DrawFilledCircle(g.fxLayer, p.x+float32(gx), p.y+float32(gy), p.size, c, true)
	}

	for _, pr := range g.projectiles {
		drawElementalProjectile(g.fxLayer, pr, g.frame, g.rng)
	}

	for _, ft := range g.floats {
		c := ft.col
		c.A = uint8(255 * (ft.life / ft.maxL))
		face := g.boldFace
		if ft.scale > 1.05 {
			face = g.bigFace
			if g.frame%6 < 3 {
				c = color.RGBA{255, 255, 255, c.A}
			}
		}
		g.drawCenteredText(g.fxLayer, ft.text, float64(ft.x)+gx, float64(ft.y)+gy, face, c, ft.angle)
	}

	opA := float32(g.opacity)
	fxOp := &ebiten.DrawImageOptions{}
	fxOp.ColorScale.Scale(opA, opA, opA, opA)
	screen.DrawImage(g.fxLayer, fxOp)

	// Clickable [x Hide] pill at bottom-right corner
	pillX, pillY, pillW, pillH := float32(g.scrW-78), float32(g.scrH-30), float32(70), float32(22)
	drawRoundedPill(screen, pillX, pillY, pillW, pillH, color.RGBA{15, 23, 42, 175}, color.RGBA{248, 113, 113, 210}, 0, 0, false)
	g.drawCenteredText(screen, "x Hide", float64(pillX+pillW/2), float64(pillY+5), g.smallFace, color.RGBA{248, 250, 252, 225}, 0)
}

func (g *overlayGame) Layout(_, _ int) (int, int) {
	return g.scrW, g.scrH
}

func runOverlayMode() error {
	raw, err := io.ReadAll(os.Stdin)
	if err != nil {
		return err
	}
	if len(bytes.TrimSpace(raw)) == 0 {
		return nil
	}
	var duel types.DuelPayload
	if err := json.Unmarshal(raw, &duel); err != nil {
		return err
	}

	sw, sh := ebiten.Monitor().Size()
	primaryW := sw
	if primaryW > 1920 {
		primaryW = 1920
	}
	if primaryW < 640 {
		primaryW = 1920
	}
	if sh < 480 {
		sh = 1080
	}

	game, err := newOverlayGame(duel, primaryW, sh)
	if err != nil {
		return err
	}
	game.prevFocus = capturePrevFocus()
	applyOverlayWindowIcon()

	ebiten.SetWindowSize(primaryW, sh)
	ebiten.SetWindowTitle("wPokemon Arena")
	ebiten.SetWindowDecorated(false)
	ebiten.SetWindowFloating(true)
	ebiten.SetWindowMousePassthrough(true)
	ebiten.SetWindowPosition(0, 0)

	return ebiten.RunGameWithOptions(game, &ebiten.RunGameOptions{
		ScreenTransparent: true,
		SkipTaskbar:       true,
	})
}

func main() {
	mode := os.Getenv("WPOKEMON_OVERLAY_MODE")
	if mode == "companion" {
		if err := runCompanionMode(); err != nil {
			os.Exit(1)
		}
		return
	}
	if mode == "boss_inspect" {
		if err := runBossInspectMode(); err != nil {
			os.Exit(1)
		}
		return
	}
	if err := runOverlayMode(); err != nil {
		os.Exit(1)
	}
}
