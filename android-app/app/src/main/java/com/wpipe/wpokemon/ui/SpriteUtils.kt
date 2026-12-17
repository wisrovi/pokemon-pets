package com.wpipe.wpokemon.ui

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap

/**
 * Loads and caches cropped pixel-art frames from wPokemon's 4x4 sprite sheets.
 * Row 0 = down, Row 1 = left, Row 2 = right, Row 3 = up.
 */
object SpriteUtils {
    private val cache = mutableMapOf<String, List<List<ImageBitmap>>>()

    fun loadFrames(context: Context, specie: String): List<List<ImageBitmap>> {
        val key = specie.trim().lowercase().replace(" ", "_")
        cache[key]?.let { return it }

        val candidates = listOf("sprites/pokemons/$key.png", "sprites/pokemons/pikachu.png")
        for (path in candidates) {
            try {
                val bmp = context.assets.open(path).use { stream -> BitmapFactory.decodeStream(stream) }
                if (bmp != null) {
                    val cols = 4
                    val frameW = (bmp.width / cols).coerceAtLeast(1)
                    val rows = (bmp.height / frameW).coerceIn(1, 4)
                    val grid = List(rows) { r ->
                        List(cols) { c ->
                            val x = (c * frameW).coerceAtMost(bmp.width - frameW)
                            val y = (r * frameW).coerceAtMost(bmp.height - frameW)
                            Bitmap.createBitmap(bmp, x, y, frameW, frameW).asImageBitmap()
                        }
                    }
                    cache[key] = grid
                    return grid
                }
            } catch (_: Exception) {
                // Try next fallback
            }
        }
        return emptyList()
    }

    fun loadAssetBitmap(context: Context, assetPath: String): ImageBitmap? {
        return try {
            context.assets.open(assetPath).use { BitmapFactory.decodeStream(it)?.asImageBitmap() }
        } catch (_: Exception) {
            null
        }
    }
}

@Composable
fun rememberPokemonFrames(specie: String): List<List<ImageBitmap>> {
    val context = androidx.compose.ui.platform.LocalContext.current
    return remember(specie) { SpriteUtils.loadFrames(context, specie) }
}

@Composable
fun rememberPokemonPortrait(specie: String): ImageBitmap? {
    val frames = rememberPokemonFrames(specie)
    return remember(frames) {
        val row = if (frames.size >= 3) 2 else 0
        frames.getOrNull(row)?.firstOrNull() ?: frames.firstOrNull()?.firstOrNull()
    }
}
