package main

import (
	"image"
	"image/color"
	"testing"
)

func makeSyntheticSheet(w, h, cols int) *image.RGBA {
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	fw := w / cols
	fill := color.RGBA{R: 255, G: 200, B: 0, A: 255}
	for c := 0; c < cols; c++ {
		xStart := c*fw + 2
		xEnd := (c+1)*fw - 2
		for y := 2; y < h-2; y++ {
			for x := xStart; x < xEnd; x++ {
				img.SetRGBA(x, y, fill)
			}
		}
	}
	return img
}

// Validates that detectWalkSheetCols detects 4 columns for a 96x320 sheet
// (24x40 frames like Psyduck) and 6 columns for a 240x512 sheet (40x64 like Mew).
func TestDetectWalkSheetCols(t *testing.T) {
	psyduck := makeSyntheticSheet(96, 320, 4)
	if got := detectWalkSheetCols(psyduck, 96, 320, 40); got != 4 {
		t.Fatalf("expected 4 cols for 96x320 sheet, got %d", got)
	}

	mew := makeSyntheticSheet(240, 512, 6)
	if got := detectWalkSheetCols(mew, 240, 512, 64); got != 6 {
		t.Fatalf("expected 6 cols for 240x512 sheet, got %d", got)
	}
}
