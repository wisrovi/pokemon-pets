package com.wpipe.wpokemon.ui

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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wpipe.wpokemon.domain.ElementalCombat
import kotlinx.coroutines.delay
import kotlin.math.roundToInt
import kotlin.random.Random

/**
 * Interactive Pixel-Art Battle Arena screen mirroring wPokemon's VS Code Terminal Arena.
 * Uses the trainer's active Raider and real teammates/challengers, animated movement & hit shake,
 * weather effects, elemental projectiles, Ultimates, and 500-coin (+ underdog bonus) wagers.
 */
@Composable
fun ArenaScreen(
    myOwner: String,
    myPetName: String,
    mySpecie: String,
    myLevel: Int,
    myStreak: Int,
    opponentOwner: String,
    opponentPetName: String,
    opponentSpecie: String,
    opponentLevel: Int,
    money: Int,
    speed2x: Boolean,
    activeResult: ElementalCombat.CombatResult?,
    onStartDuel: () -> Unit,
    onCycleOpponent: () -> Unit,
    onDuelFinished: () -> Unit,
) {
    var leftHp by remember(activeResult) { mutableIntStateOf(100) }
    var rightHp by remember(activeResult) { mutableIntStateOf(100) }
    var callout by remember(activeResult) { mutableStateOf("Tap Start Duel to fight $opponentOwner's $opponentPetName!") }
    var projectileProgress by remember(activeResult) { mutableFloatStateOf(-1f) }
    var projectileFromLeft by remember(activeResult) { mutableStateOf(true) }
    var projectileColor by remember(activeResult) { mutableStateOf(Color(0xFFF1C40F)) }
    var projectileBig by remember(activeResult) { mutableStateOf(false) }
    var leftLunge by remember(activeResult) { mutableFloatStateOf(0f) }
    var rightLunge by remember(activeResult) { mutableFloatStateOf(0f) }
    var leftShake by remember(activeResult) { mutableFloatStateOf(0f) }
    var rightShake by remember(activeResult) { mutableFloatStateOf(0f) }
    var walkFrame by remember { mutableIntStateOf(0) }

    val animProj by animateFloatAsState(
        targetValue = if (projectileProgress >= 0f) projectileProgress else 0f,
        animationSpec = tween(durationMillis = if (speed2x) 200 else 340),
        label = "proj",
    )
    val animLeftX by animateFloatAsState(targetValue = leftLunge, animationSpec = tween(220), label = "lLunge")
    val animRightX by animateFloatAsState(targetValue = rightLunge, animationSpec = tween(220), label = "rLunge")

    LaunchedEffect(Unit) {
        while (true) {
            delay(220)
            walkFrame = (walkFrame + 1) % 4
        }
    }

    LaunchedEffect(activeResult) {
        if (activeResult == null) return@LaunchedEffect
        leftHp = 100
        rightHp = 100
        val rounds = activeResult.rounds
        val rawStep = (activeResult.durationMs / rounds.size.coerceAtLeast(1)).coerceIn(1100L, 2200L)
        val stepMs = if (speed2x) rawStep / 2 else rawStep

        for ((idx, r) in rounds.withIndex()) {
            val fromLeft = r.actor == "attacker"
            if (fromLeft) leftLunge = 0.14f else rightLunge = -0.14f
            delay(if (speed2x) 120 else 220)

            projectileFromLeft = fromLeft
            projectileColor = Color(r.element.colorHex)
            projectileBig = r.isUltimate || r.isCrit
            projectileProgress = 0f
            callout = if (r.isDodged) {
                "💨 ${if (fromLeft) opponentPetName else myPetName} dodged!"
            } else {
                val effTag = if (r.effectiveness > 1.1) " Super!" else if (r.effectiveness < 0.9) " Weak" else ""
                val modTag = when {
                    r.isUltimate -> " 💥${r.ultimateName ?: "ULT"}!"
                    r.isCrit -> " CRIT!"
                    else -> ""
                }
                "${r.element.icon} ${if (fromLeft) myPetName else opponentPetName} -${r.damage} HP$effTag$modTag"
            }
            delay(50)
            projectileProgress = 1f
            delay(if (speed2x) 210 else 360)

            if (!r.isDodged) {
                if (fromLeft) rightShake = 14f else leftShake = -14f
            }
            leftHp = r.attackerHpPct
            rightHp = r.defenderHpPct
            projectileProgress = -1f
            leftLunge = 0f
            rightLunge = 0f
            delay(100)
            leftShake = 0f
            rightShake = 0f
            delay((stepMs - 550).coerceAtLeast(450L))
            if (idx == rounds.lastIndex) break
        }

        val winner = if (activeResult.defenderWon) "$opponentPetName (🛡 $opponentOwner)" else "$myPetName (⚔ $myOwner)"
        val reward = ElementalCombat.RAID_WAGER_COINS + activeResult.underdogBonus
        callout = "🏆 $winner won (+${reward}$ / -500$)!"
        onDuelFinished()
    }

    val leftFrames = rememberPokemonFrames(mySpecie)
    val rightFrames = rememberPokemonFrames(opponentSpecie)
    val leftImg = leftFrames.getOrNull(if (leftFrames.size >= 3) 2 else 0)?.getOrNull(walkFrame % 4)
    val rightImg = rightFrames.getOrNull(if (rightFrames.size >= 2) 1 else 0)?.getOrNull(walkFrame % 4)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF0F172A))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("⚔ Battle Arena", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                activeResult?.let {
                    Surface(color = Color(0xFF1E293B), shape = RoundedCornerShape(10.dp)) {
                        Text(
                            it.weather.label,
                            color = Color(0xFF93C5FD),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        )
                    }
                }
                Surface(color = Color(0xFF1E293B), shape = RoundedCornerShape(10.dp)) {
                    Text(
                        "💰 $money$",
                        color = Color(0xFFFACC15),
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                    )
                }
            }
        }

        // Player Name + Level + HP HUD (always visible simultaneously)
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            FighterHpCard(
                ownerBadge = "${if (myStreak >= 3) "👑 " else ""}⚔ $myOwner",
                petName = "$myPetName · Lv.$myLevel",
                hpPct = leftHp,
                modifier = Modifier.weight(1f),
            )
            FighterHpCard(
                ownerBadge = "🛡 $opponentOwner",
                petName = "$opponentPetName · Lv.$opponentLevel",
                hpPct = rightHp,
                modifier = Modifier.weight(1f),
            )
        }

        // Pixel-Art Battle Arena Pitch Canvas
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
                .clip(RoundedCornerShape(16.dp)),
        ) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val weather = activeResult?.weather ?: ElementalCombat.ArenaWeather.CLEAR
                val skyColors = when (weather) {
                    ElementalCombat.ArenaWeather.RAIN -> listOf(Color(0xFF475569), Color(0xFF94A3B8))
                    ElementalCombat.ArenaWeather.SUN -> listOf(Color(0xFFFEF08A), Color(0xFFE0F2FE))
                    ElementalCombat.ArenaWeather.STORM -> listOf(Color(0xFF1E293B), Color(0xFF475569))
                    ElementalCombat.ArenaWeather.CLEAR -> listOf(Color(0xFFDFF3FF), Color(0xFFF4FBFF))
                }
                val floorTop = size.height * 0.62f
                drawRect(brush = Brush.verticalGradient(skyColors), size = Size(size.width, floorTop))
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
                    topLeft = Offset(size.width / 2f - 78f, floorTop + 26f),
                    size = Size(156f, 38f),
                    style = Stroke(width = 4f),
                )

                // Subtle weather particles
                if (weather == ElementalCombat.ArenaWeather.RAIN || weather == ElementalCombat.ArenaWeather.STORM) {
                    for (drop in 0..14) {
                        val rx = ((drop * 73 + walkFrame * 29) % size.width.toInt().coerceAtLeast(1)).toFloat()
                        val ry = ((drop * 41 + walkFrame * 37) % floorTop.toInt().coerceAtLeast(1)).toFloat()
                        drawLine(
                            color = Color(0xFF93C5FD).copy(alpha = 0.55f),
                            start = Offset(rx, ry),
                            end = Offset(rx - 6f, ry + 14f),
                            strokeWidth = 2f,
                        )
                    }
                }

                val spritePx = (size.height * 0.34f).toInt().coerceIn(72, 160)
                val spriteTop = (floorTop - spritePx + 22f).roundToInt()
                val leftX = (size.width * (0.14f + animLeftX) + leftShake).roundToInt()
                val rightX = (size.width * (0.68f + animRightX) + rightShake).roundToInt()

                // Shadows
                drawOval(
                    Color.Black.copy(alpha = 0.22f),
                    Offset(leftX + spritePx * 0.15f, floorTop + 4f),
                    Size(spritePx * 0.7f, 14f),
                )
                drawOval(
                    Color.Black.copy(alpha = 0.22f),
                    Offset(rightX + spritePx * 0.15f, floorTop + 4f),
                    Size(spritePx * 0.7f, 14f),
                )

                leftImg?.let {
                    drawImage(
                        image = it,
                        dstOffset = IntOffset(leftX, spriteTop),
                        dstSize = IntSize(spritePx, spritePx),
                        filterQuality = FilterQuality.None,
                    )
                }
                rightImg?.let {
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
                    val rad = if (projectileBig) 22f else 14f
                    drawCircle(color = projectileColor.copy(alpha = 0.35f), radius = rad * 1.5f, center = Offset(px, py))
                    drawCircle(color = projectileColor, radius = rad, center = Offset(px, py))
                    drawCircle(color = Color.White, radius = rad * 0.45f, center = Offset(px, py))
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

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(
                onClick = onCycleOpponent,
                colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White),
            ) {
                Text("🔄 Rival")
            }
            Button(
                onClick = onStartDuel,
                modifier = Modifier.weight(1f),
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFEF4444)),
            ) {
                Text("⚔ Start Duel (500$ Wager)", fontWeight = FontWeight.Bold)
            }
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
