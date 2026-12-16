package com.wpipe.wpokemon.ui

import android.graphics.BitmapFactory
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wpipe.wpokemon.domain.ElementalCombat
import kotlinx.coroutines.delay

@Composable
private fun rememberSpriteBitmap(specie: String): ImageBitmap? {
    val context = LocalContext.current
    return remember(specie) {
        val key = specie.trim().lowercase().replace(" ", "_")
        val candidates = listOf("sprites/pokemons/$key.png", "sprites/pokemons/pikachu.png")
        for (path in candidates) {
            try {
                context.assets.open(path).use { stream ->
                    val bmp = BitmapFactory.decodeStream(stream)
                    if (bmp != null) {
                        // Sprite sheets are 4 columns of square frames (32x32 or 48x48); crop 1 square frame
                        val frameSize = (bmp.width / 4).coerceAtLeast(1).coerceAtMost(bmp.height)
                        val rowOffset = if (bmp.height >= frameSize * 3) frameSize * 2 else 0
                        val cropped = android.graphics.Bitmap.createBitmap(bmp, 0, rowOffset, frameSize, frameSize)
                        return@remember cropped.asImageBitmap()
                    }
                }
            } catch (_: Exception) {
                // Fallback to next candidate
            }
        }
        null
    }
}

/**
 * Interactive Pixel-Art Battle Arena screen mirroring wPokemon's VS Code Terminal Arena.
 * Displays player name badges + live HP bars + elemental projectiles + 500-coin wager banner.
 */
@Composable
fun ArenaScreen(
    myOwner: String,
    myPetName: String,
    mySpecie: String,
    opponentOwner: String,
    opponentPetName: String,
    opponentSpecie: String,
    money: Int,
    activeResult: ElementalCombat.CombatResult?,
    onStartPracticeDuel: () -> Unit,
) {
    var leftHp by remember(activeResult) { mutableIntStateOf(100) }
    var rightHp by remember(activeResult) { mutableIntStateOf(100) }
    var callout by remember(activeResult) { mutableStateOf("Ready for battle!") }
    var projectileProgress by remember(activeResult) { mutableFloatStateOf(-1f) }
    var projectileFromLeft by remember(activeResult) { mutableStateOf(true) }
    var projectileColor by remember(activeResult) { mutableStateOf(Color(0xFFF1C40F)) }

    val animProj by animateFloatAsState(
        targetValue = if (projectileProgress >= 0f) projectileProgress else 0f,
        animationSpec = tween(durationMillis = 360),
        label = "proj",
    )

    LaunchedEffect(activeResult) {
        if (activeResult == null) return@LaunchedEffect
        leftHp = 100
        rightHp = 100
        val rounds = activeResult.rounds
        val stepMs = (activeResult.durationMs / rounds.size.coerceAtLeast(1)).coerceIn(1200L, 2500L)
        for ((idx, r) in rounds.withIndex()) {
            val fromLeft = r.actor == "attacker"
            projectileFromLeft = fromLeft
            projectileColor = Color(r.element.colorHex)
            projectileProgress = 0f
            callout = "${r.element.icon} ${if (fromLeft) myPetName else opponentPetName} -${r.damage} HP!"
            delay(60)
            projectileProgress = 1f
            delay(380)
            leftHp = r.attackerHpPct
            rightHp = r.defenderHpPct
            projectileProgress = -1f
            delay((stepMs - 440).coerceAtLeast(600L))
            if (idx == rounds.lastIndex) break
        }
        val winner = if (activeResult.defenderWon) "$opponentPetName (🛡 $opponentOwner)" else "$myPetName (⚔ $myOwner)"
        callout = "🏆 $winner won (+500$ / -500$)!"
    }

    val leftSprite = rememberSpriteBitmap(mySpecie)
    val rightSprite = rememberSpriteBitmap(opponentSpecie)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF0F172A))
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("⚔ Battle Arena", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
            Surface(color = Color(0xFF1E293B), shape = RoundedCornerShape(10.dp)) {
                Text(
                    "💰 $money$",
                    color = Color(0xFFFACC15),
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                )
            }
        }

        // Player Name + HP HUD (always visible simultaneously)
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            FighterHpCard(
                ownerBadge = "⚔ $myOwner",
                petName = myPetName,
                hpPct = leftHp,
                modifier = Modifier.weight(1f),
            )
            FighterHpCard(
                ownerBadge = "🛡 $opponentOwner",
                petName = opponentPetName,
                hpPct = rightHp,
                modifier = Modifier.weight(1f),
            )
        }

        // Pixel-Art Battle Arena Pitch Canvas
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(220.dp)
                .background(Color(0xFFDFF3FF), RoundedCornerShape(14.dp)),
        ) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val floorTop = size.height * 0.62f
                drawRect(
                    brush = Brush.verticalGradient(listOf(Color(0xFFDFF3FF), Color(0xFFF4FBFF))),
                    size = Size(size.width, floorTop),
                )
                drawRect(color = Color(0xFF7ED957), topLeft = Offset(0f, floorTop), size = Size(size.width, 12f))
                drawRect(
                    color = Color(0xFF5AB543),
                    topLeft = Offset(0f, floorTop + 12f),
                    size = Size(size.width, size.height - floorTop - 12f),
                )
                drawLine(
                    color = Color.White.copy(alpha = 0.35f),
                    start = Offset(size.width / 2f, floorTop + 14f),
                    end = Offset(size.width / 2f, size.height - 8f),
                    strokeWidth = 4f,
                )
                drawOval(
                    color = Color.White.copy(alpha = 0.45f),
                    topLeft = Offset(size.width / 2f - 70f, floorTop + 22f),
                    size = Size(140f, 34f),
                    style = Stroke(width = 4f),
                )

                val spritePx = (size.height * 0.32f).toInt().coerceAtLeast(64)
                val spriteTop = (floorTop - spritePx + 18f).toInt()
                val leftX = (size.width * 0.16f).toInt()
                val rightX = (size.width * 0.72f).toInt()

                leftSprite?.let {
                    drawImage(
                        image = it,
                        dstOffset = IntOffset(leftX, spriteTop),
                        dstSize = IntSize(spritePx, spritePx),
                        filterQuality = FilterQuality.None,
                    )
                }
                rightSprite?.let {
                    drawImage(
                        image = it,
                        dstOffset = IntOffset(rightX, spriteTop),
                        dstSize = IntSize(spritePx, spritePx),
                        filterQuality = FilterQuality.None,
                    )
                }

                if (projectileProgress >= 0f) {
                    val startX = if (projectileFromLeft) leftX + spritePx else rightX
                    val endX = if (projectileFromLeft) rightX else leftX + spritePx
                    val px = startX + (endX - startX) * animProj
                    val py = spriteTop + spritePx * 0.45f
                    drawCircle(color = projectileColor, radius = 14f, center = Offset(px, py))
                    drawCircle(color = Color.White, radius = 6f, center = Offset(px, py))
                }
            }
        }

        Surface(
            modifier = Modifier.fillMaxWidth(),
            color = Color(0xFF1E293B),
            shape = RoundedCornerShape(10.dp),
        ) {
            Text(
                text = callout,
                color = Color.White,
                fontWeight = FontWeight.Medium,
                modifier = Modifier.padding(12.dp),
            )
        }

        Button(
            onClick = onStartPracticeDuel,
            modifier = Modifier.fillMaxWidth(),
            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFEF4444)),
        ) {
            Text("⚔ Start Elemental Duel (500$ Wager)", fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun FighterHpCard(
    ownerBadge: String,
    petName: String,
    hpPct: Int,
    modifier: Modifier = Modifier,
) {
    Surface(
        modifier = modifier,
        color = Color(0xFF1E293B),
        shape = RoundedCornerShape(10.dp),
    ) {
        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(ownerBadge, color = Color(0xFFFCA5A5), fontSize = 11.sp, fontWeight = FontWeight.Bold)
            Text(petName, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Bold)
            LinearProgressIndicator(
                progress = { (hpPct / 100f).coerceIn(0f, 1f) },
                modifier = Modifier.fillMaxWidth().height(8.dp),
                color = when {
                    hpPct > 50 -> Color(0xFF2ECC71)
                    hpPct > 25 -> Color(0xFFF1C40F)
                    else -> Color(0xFFE74C3C)
                },
                trackColor = Color(0xFF334155),
            )
            Text("$hpPct% HP", color = Color(0xFFCBD5E1), fontSize = 11.sp)
        }
    }
}
