package main

import (
	"bytes"
	_ "embed"
	"image"
	_ "image/png"

	"github.com/hajimehoshi/ebiten/v2"
)

//go:embed icon.png
var embeddedWindowIconPNG []byte

// applyOverlayWindowIcon sets the wPokemon window icon so desktop docks/taskbars
// never fall back to a generic gear icon if the compositor displays the overlay.
func applyOverlayWindowIcon() {
	img, _, err := image.Decode(bytes.NewReader(embeddedWindowIconPNG))
	if err != nil || img == nil {
		return
	}
	ebiten.SetWindowIcon([]image.Image{img})
}
