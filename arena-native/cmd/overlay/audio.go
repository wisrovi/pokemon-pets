package main

import (
	"math"

	"github.com/hajimehoshi/ebiten/v2/audio"
)

const sampleRate = 44100

type soundFX struct {
	enabled bool
	ctx     *audio.Context
}

func newSoundFX(enabled bool) *soundFX {
	if !enabled {
		return &soundFX{enabled: false}
	}
	return &soundFX{
		enabled: true,
		ctx:     audio.NewContext(sampleRate),
	}
}

func (s *soundFX) playSweep(fStart, fEnd, durSec, vol float64) {
	if !s.enabled || s.ctx == nil {
		return
	}
	n := int(sampleRate * durSec)
	if n <= 0 {
		return
	}
	buf := make([]byte, n*4)
	phase := 0.0
	for i := 0; i < n; i++ {
		t := float64(i) / float64(n)
		freq := fStart + (fEnd-fStart)*t
		phase += 2 * math.Pi * freq / sampleRate
		env := (1.0 - t) * vol
		// Soft square/triangle chiptune wave
		val := math.Sin(phase) * 0.7
		if math.Sin(phase) >= 0 {
			val += 0.25
		} else {
			val -= 0.25
		}
		sample := int16(val * env * 32767)
		idx := i * 4
		buf[idx] = byte(sample)
		buf[idx+1] = byte(sample >> 8)
		buf[idx+2] = byte(sample)
		buf[idx+3] = byte(sample >> 8)
	}
	p := s.ctx.NewPlayerFromBytes(buf)
	p.Play()
}

func (s *soundFX) playHit(crit bool) {
	if crit {
		s.playSweep(520, 140, 0.16, 0.22)
	} else {
		s.playSweep(320, 120, 0.11, 0.16)
	}
}

func (s *soundFX) playDodge() {
	s.playSweep(420, 760, 0.09, 0.12)
}

func (s *soundFX) playWin() {
	s.playSweep(523, 784, 0.22, 0.18)
}
