package com.wpipe.wpokemon.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wpipe.wpokemon.domain.ElementalCombat
import com.wpipe.wpokemon.domain.GameModels
import kotlinx.coroutines.delay
import java.util.Calendar
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.random.Random

private data class PetWalker(
    val id: String,
    var xNorm: Float,
    var yNorm: Float,
    var targetX: Float,
    var targetY: Float,
    var dirRow: Int = 0, // 0=down, 1=left, 2=right, 3=up
    var frameIdx: Int = 0,
    var waitTicks: Int = 0,
)

/**
 * Interactive Pixel-Art Garden & Farm screen mirroring the VS Code wPokemon webview.
 * Features draggable camera panning, autonomous walking Pokémon, crop growth & harvesting,
 * day/night tinting, Raider flag indicator, and pet inspection/training/evolution.
 */
@Composable
fun FarmScreen(
    state: GameModels.GameState,
    raiderAwayInArena: Boolean,
    canClaimDaily: Boolean,
    onClaimDaily: () -> Unit,
    onSelectRaider: (String) -> Unit,
    onRenamePet: (String, String) -> Unit,
    onFeedPet: (String) -> Unit,
    onEvolvePet: (String) -> Unit,
    onSendPetToBattle: (String) -> Unit,
    onUseOrEquipItem: (String, GameModels.ItemKind) -> Unit,
    onUnequipItem: (String) -> Unit,
    onPlaceDecoration: (GameModels.DecorationKind, Float, Float) -> Unit,
    onHarvestDecoration: (String) -> Unit,
    onGoToArena: () -> Unit,
) {
    val context = LocalContext.current
    var cameraX by remember { mutableFloatStateOf(0f) }
    var cameraY by remember { mutableFloatStateOf(0f) }
    var selectedPetId by remember { mutableStateOf<String?>(null) }
    var showBuildSheet by remember { mutableStateOf(false) }
    var pendingBuildKind by remember { mutableStateOf<GameModels.DecorationKind?>(null) }
    var animTick by remember { mutableIntStateOf(0) }
    var renameText by remember { mutableStateOf("") }

    // Autonomous walkers for every owned pet
    val walkers = remember { mutableStateMapOf<String, PetWalker>() }
    LaunchedEffect(state.pets.map { it.id }) {
        val existingIds = state.pets.map { it.id }.toSet()
        walkers.keys.filter { it !in existingIds }.forEach { walkers.remove(it) }
        state.pets.forEachIndexed { idx, pet ->
            if (!walkers.containsKey(pet.id)) {
                val startX = (0.22f + (idx * 0.17f)) % 0.78f
                val startY = (0.30f + (idx * 0.15f)) % 0.74f
                walkers[pet.id] = PetWalker(
                    id = pet.id,
                    xNorm = startX,
                    yNorm = startY,
                    targetX = (startX + 0.15f).coerceAtMost(0.85f),
                    targetY = startY,
                )
            }
        }
    }

    // Load all sprite frames for current pets
    val framesBySpecie = remember(state.pets.map { it.specie }) {
        state.pets.associate { it.specie to SpriteUtils.loadFrames(context, it.specie) }
    }

    // 160ms AI & animation loop
    LaunchedEffect(Unit) {
        while (true) {
            delay(160)
            animTick++
            for (pet in state.pets) {
                if (pet.isRaider && raiderAwayInArena) continue
                val w = walkers[pet.id] ?: continue
                if (w.waitTicks > 0) {
                    w.waitTicks--
                    w.frameIdx = 0
                    continue
                }
                val dx = w.targetX - w.xNorm
                val dy = w.targetY - w.yNorm
                val dist = kotlin.math.sqrt(dx * dx + dy * dy)
                if (dist < 0.02f) {
                    w.waitTicks = Random.nextInt(5, 16)
                    w.targetX = Random.nextFloat() * 0.76f + 0.12f
                    w.targetY = Random.nextFloat() * 0.62f + 0.20f
                } else {
                    val speed = 0.012f
                    w.xNorm = (w.xNorm + (dx / dist) * speed).coerceIn(0.08f, 0.90f)
                    w.yNorm = (w.yNorm + (dy / dist) * speed).coerceIn(0.16f, 0.86f)
                    w.dirRow = if (abs(dx) > abs(dy)) {
                        if (dx < 0) 1 else 2
                    } else {
                        if (dy < 0) 3 else 0
                    }
                    w.frameIdx = (w.frameIdx + 1) % 4
                }
            }
        }
    }

    val hour = remember { Calendar.getInstance().get(Calendar.HOUR_OF_DAY) }
    val isNight = state.dayNightEnabled && (hour >= 19 || hour < 6)
    val nowMs = System.currentTimeMillis()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF0F172A))
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        // Top HUD bar
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text("🌿 Pokémon Farm", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                Text(
                    "${state.pets.size} Pokémon · ${if (isNight) "🌙 Night" else "☀ Day"} · Drag map",
                    color = Color(0xFF94A3B8),
                    fontSize = 11.sp,
                    maxLines = 1,
                )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                if (canClaimDaily) {
                    FilledTonalButton(
                        onClick = onClaimDaily,
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                        colors = ButtonDefaults.filledTonalButtonColors(containerColor = Color(0xFF16A34A)),
                    ) {
                        Text("📅 +150$", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false)
                    }
                }
                Surface(color = Color(0xFF1E293B), shape = RoundedCornerShape(10.dp)) {
                    Text(
                        "🏅${state.defeatedGyms.size} 💰${state.money}$",
                        color = Color(0xFFFACC15),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        softWrap = false,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                    )
                }
            }
        }

        if (pendingBuildKind != null) {
            Surface(color = Color(0xFF1D4ED8), shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        "Tap anywhere on the farm to place ${pendingBuildKind!!.emoji} ${pendingBuildKind!!.label}",
                        color = Color.White,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                    TextButton(onClick = { pendingBuildKind = null }) {
                        Text("Cancel", color = Color(0xFFBFDBFE))
                    }
                }
            }
        }

        // Draggable Pixel-Art Farm Canvas
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
                .clip(RoundedCornerShape(16.dp))
                .background(if (isNight) Color(0xFF13262F) else Color(0xFF4CA64C))
                .pointerInput(pendingBuildKind, state.pets, state.decorations) {
                    detectDragGestures { change, dragAmount ->
                        change.consume()
                        val maxPanX = size.width * 0.45f
                        val maxPanY = size.height * 0.35f
                        cameraX = (cameraX + dragAmount.x).coerceIn(-maxPanX, maxPanX)
                        cameraY = (cameraY + dragAmount.y).coerceIn(-maxPanY, maxPanY)
                    }
                }
                .pointerInput(pendingBuildKind, state.pets, state.decorations) {
                    detectTapGestures { offset ->
                        val worldW = size.width * 1.4f
                        val worldH = size.height * 1.3f
                        val originX = -size.width * 0.2f + cameraX
                        val originY = -size.height * 0.15f + cameraY
                        val normX = ((offset.x - originX) / worldW).coerceIn(0.08f, 0.92f)
                        val normY = ((offset.y - originY) / worldH).coerceIn(0.15f, 0.88f)

                        pendingBuildKind?.let { kind ->
                            onPlaceDecoration(kind, normX, normY)
                            pendingBuildKind = null
                            return@detectTapGestures
                        }

                        // Check if tapped a mature plant to harvest
                        val maturePlant = state.decorations.firstOrNull { dec ->
                            dec.isReadyToHarvest(nowMs) &&
                                abs(dec.xNorm - normX) < 0.08f &&
                                abs(dec.yNorm - normY) < 0.08f
                        }
                        if (maturePlant != null) {
                            onHarvestDecoration(maturePlant.id)
                            return@detectTapGestures
                        }

                        // Check if tapped a walking Pokémon
                        val tappedPet = state.pets.firstOrNull { pet ->
                            val w = walkers[pet.id] ?: return@firstOrNull false
                            abs(w.xNorm - normX) < 0.11f && abs(w.yNorm - normY) < 0.11f
                        }
                        if (tappedPet != null) {
                            selectedPetId = tappedPet.id
                        }
                    }
                },
        ) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                // Force redraw on animTick
                val tick = animTick
                val worldW = size.width * 1.4f
                val worldH = size.height * 1.3f
                val ox = -size.width * 0.2f + cameraX
                val oy = -size.height * 0.15f + cameraY

                // Grass tile backdrop
                val baseGrass = if (isNight) Color(0xFF1A3A3A) else Color(0xFF56B456)
                val altGrass = if (isNight) Color(0xFF1E4442) else Color(0xFF4EA74E)
                drawRect(color = baseGrass, topLeft = Offset(ox, oy), size = Size(worldW, worldH))

                val tileSize = 44f
                var r = 0
                var y = oy
                while (y < oy + worldH) {
                    var c = 0
                    var x = ox
                    while (x < ox + worldW) {
                        if ((r + c) % 2 == 0) {
                            drawRect(color = altGrass, topLeft = Offset(x, y), size = Size(tileSize, tileSize))
                        }
                        x += tileSize
                        c++
                    }
                    y += tileSize
                    r++
                }

                // Stone path with cobblestones across the middle
                drawRect(
                    color = if (isNight) Color(0xFF334155) else Color(0xFFD6C39A),
                    topLeft = Offset(ox + worldW * 0.06f, oy + worldH * 0.45f),
                    size = Size(worldW * 0.88f, 36f),
                )
                for (stoneIdx in 0..11) {
                    val sx = ox + worldW * (0.09f + stoneIdx * 0.075f)
                    val sy = oy + worldH * 0.46f + if (stoneIdx % 2 == 0) 4f else 14f
                    drawRoundRect(
                        color = if (isNight) Color(0xFF475569) else Color(0xFFC2AE84),
                        topLeft = Offset(sx, sy),
                        size = Size(22f, 12f),
                        cornerRadius = CornerRadius(4f, 4f),
                    )
                }

                // Farm decorations (full biome)
                for (dec in state.decorations) {
                    val dx = ox + dec.xNorm * worldW
                    val dy = oy + dec.yNorm * worldH
                    when (dec.kind) {
                        GameModels.DecorationKind.POND -> {
                            drawOval(Color(0xFF64748B), Offset(dx - 54f, dy - 32f), Size(108f, 64f))
                            drawOval(Color(0xFF0284C7), Offset(dx - 48f, dy - 27f), Size(96f, 54f))
                            drawOval(Color(0xFF38BDF8), Offset(dx - 36f, dy - 19f), Size(72f, 38f))
                            // Lily pad
                            drawCircle(Color(0xFF16A34A), 9f, Offset(dx + 18f, dy + 6f))
                            val ripple = ((tick % 10) / 10f) * 16f
                            drawOval(Color.White.copy(alpha = 0.35f), Offset(dx - ripple, dy - ripple * 0.5f), Size(ripple * 2, ripple))
                        }
                        GameModels.DecorationKind.TREE -> {
                            drawOval(Color.Black.copy(alpha = 0.18f), Offset(dx - 24f, dy + 16f), Size(48f, 14f))
                            drawRect(Color(0xFF78350F), Offset(dx - 9f, dy - 2f), Size(18f, 26f))
                            drawCircle(Color(0xFF14532D), 32f, Offset(dx, dy - 14f))
                            drawCircle(Color(0xFF15803D), 26f, Offset(dx - 4f, dy - 18f))
                            drawCircle(Color(0xFF22C55E), 18f, Offset(dx + 6f, dy - 22f))
                        }
                        GameModels.DecorationKind.HOUSE -> {
                            drawOval(Color.Black.copy(alpha = 0.2f), Offset(dx - 40f, dy + 22f), Size(80f, 16f))
                            // Chimney
                            drawRect(Color(0xFF7F1D1D), Offset(dx + 16f, dy - 44f), Size(12f, 22f))
                            drawRect(Color(0xFFFDE68A), Offset(dx - 36f, dy - 18f), Size(72f, 48f))
                            val roof = Path().apply {
                                moveTo(dx - 44f, dy - 18f)
                                lineTo(dx, dy - 52f)
                                lineTo(dx + 44f, dy - 18f)
                                close()
                            }
                            drawPath(roof, Color(0xFFDC2626))
                            drawRect(Color(0xFF78350F), Offset(dx - 9f, dy + 4f), Size(18f, 26f))
                            // Window (glows warm at night)
                            drawRect(
                                if (isNight) Color(0xFFFDE047) else Color(0xFFBAE6FD),
                                Offset(dx + 13f, dy - 4f),
                                Size(14f, 14f),
                            )
                        }
                        GameModels.DecorationKind.FENCE -> {
                            drawRect(Color(0xFF78350F), Offset(dx - 28f, dy - 12f), Size(9f, 26f))
                            drawRect(Color(0xFF78350F), Offset(dx + 19f, dy - 12f), Size(9f, 26f))
                            drawRect(Color(0xFFB45309), Offset(dx - 34f, dy - 6f), Size(68f, 6f))
                            drawRect(Color(0xFF92400E), Offset(dx - 34f, dy + 4f), Size(68f, 6f))
                        }
                        GameModels.DecorationKind.FLOWER, GameModels.DecorationKind.BERRY -> {
                            val stage = dec.growthStage(nowMs)
                            drawOval(Color(0xFF713F12), Offset(dx - 16f, dy - 4f), Size(32f, 18f))
                            val color = when {
                                stage == 0 -> Color(0xFF86EFAC)
                                stage == 1 -> Color(0xFF22C55E)
                                dec.kind == GameModels.DecorationKind.FLOWER -> Color(0xFFFACC15)
                                else -> Color(0xFF3B82F6)
                            }
                            if (stage == 2 && dec.kind == GameModels.DecorationKind.FLOWER) {
                                drawCircle(Color(0xFFFDE047), 7f, Offset(dx - 6f, dy - 4f))
                                drawCircle(Color(0xFFFDE047), 7f, Offset(dx + 6f, dy - 4f))
                                drawCircle(Color(0xFFFDE047), 7f, Offset(dx, dy - 10f))
                                drawCircle(Color(0xFFEA580C), 5f, Offset(dx, dy - 4f))
                            } else {
                                val radius = 8f + stage * 5f
                                drawCircle(color, radius, Offset(dx, dy - 4f))
                            }
                            if (stage == 2) {
                                drawCircle(Color.White.copy(alpha = 0.85f), 4f, Offset(dx + 11f, dy - 15f))
                            }
                        }
                    }
                }

                // Autonomous Pokémon sprites (or Raid Flag if Raider is in Arena)
                val spriteSize = 86
                for (pet in state.pets) {
                    val w = walkers[pet.id] ?: continue
                    val px = (ox + w.xNorm * worldW - spriteSize / 2f).roundToInt()
                    val py = (oy + w.yNorm * worldH - spriteSize / 2f).roundToInt()

                    if (pet.isRaider && raiderAwayInArena) {
                        // Draw crimson/gold departure flag
                        drawRect(Color(0xFFE2E8F0), Offset(px + 38f, py + 18f), Size(5f, 52f))
                        drawRoundRect(
                            Color(0xFFDC2626),
                            Offset(px + 43f, py + 18f),
                            Size(30f, 20f),
                            CornerRadius(4f, 4f),
                        )
                        continue
                    }

                    // Shadow
                    drawOval(
                        Color.Black.copy(alpha = 0.25f),
                        Offset(px + 14f, py + spriteSize - 14f),
                        Size(spriteSize - 28f, 14f),
                    )

                    // Golden productivity/streak aura for Raider
                    if (pet.isRaider) {
                        drawCircle(
                            color = Color(0xFFFACC15).copy(alpha = 0.35f),
                            radius = spriteSize * 0.48f,
                            center = Offset(px + spriteSize / 2f, py + spriteSize / 2f),
                        )
                    }

                    val sheet = framesBySpecie[pet.specie]
                    val frame = sheet?.getOrNull(w.dirRow.coerceIn(0, (sheet.size - 1).coerceAtLeast(0)))
                        ?.getOrNull(w.frameIdx % 4)
                    if (frame != null) {
                        drawImage(
                            image = frame,
                            dstOffset = IntOffset(px, py),
                            dstSize = IntSize(spriteSize, spriteSize),
                            filterQuality = FilterQuality.None,
                        )
                    }
                }

                // Night overlay
                if (isNight) {
                    drawRect(Color(0xFF0F172A).copy(alpha = 0.24f), topLeft = Offset.Zero, size = size)
                }
            }
        }

        // Pet quick-inspect strip
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            for (pet in state.pets) {
                val portrait = rememberPokemonPortrait(pet.specie)
                Surface(
                    color = if (pet.isRaider) Color(0xFF1E3A8A) else Color(0xFF1E293B),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.clickable { selectedPetId = pet.id },
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        if (portrait != null) {
                            Image(
                                bitmap = portrait,
                                contentDescription = pet.specie,
                                modifier = Modifier.size(30.dp),
                                filterQuality = FilterQuality.None,
                            )
                        }
                        Column {
                            Text(
                                "${if (pet.isRaider) "⚔ " else ""}${pet.name}",
                                color = Color.White,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                            )
                            Text("Lv.${pet.level} · Pwr ${pet.power}", color = Color(0xFFCBD5E1), fontSize = 10.sp)
                        }
                    }
                }
            }
        }

        // Action bar
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(
                onClick = { showBuildSheet = true },
                modifier = Modifier.weight(1f),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White),
            ) {
                Text("🏗 Build / Plant")
            }
            Button(
                onClick = onGoToArena,
                modifier = Modifier.weight(1f),
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFEF4444)),
            ) {
                Text("⚔ Arena Battle", fontWeight = FontWeight.Bold)
            }
        }
    }

    // Pet Inspector Dialog
    val selectedPet = state.pets.firstOrNull { it.id == selectedPetId }
    if (selectedPet != null) {
        LaunchedEffect(selectedPet.id) { renameText = selectedPet.name }
        val portrait = rememberPokemonPortrait(selectedPet.specie)
        val el = ElementalCombat.elementForSpecies(selectedPet.specie)
        val evoTarget = selectedPet.evolutionTarget()
        AlertDialog(
            onDismissRequest = { selectedPetId = null },
            containerColor = Color(0xFF1E293B),
            titleContentColor = Color.White,
            textContentColor = Color(0xFFE2E8F0),
            title = {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (portrait != null) {
                        Image(bitmap = portrait, contentDescription = selectedPet.specie, modifier = Modifier.size(44.dp), filterQuality = FilterQuality.None)
                    }
                    Column {
                        Text("${selectedPet.name} (${selectedPet.specie})", fontWeight = FontWeight.Bold, fontSize = 17.sp)
                        val itemBadge = selectedPet.heldItem?.let { GameModels.ItemKind.fromId(it)?.emoji } ?: ""
                        Text("${el.icon} ${el.id.uppercase()} · Lv.${selectedPet.level} · Pwr ${selectedPet.effectivePower()} $itemBadge", fontSize = 12.sp, color = Color(0xFF93C5FD))
                    }
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("XP: ${selectedPet.xp} / ${selectedPet.xpToNext()} · Wins: ${selectedPet.wins}", fontSize = 12.sp)
                    LinearProgressIndicator(
                        progress = { (selectedPet.xp.toFloat() / selectedPet.xpToNext().coerceAtLeast(1)).coerceIn(0f, 1f) },
                        modifier = Modifier.fillMaxWidth().height(8.dp),
                        color = Color(0xFF38BDF8),
                        trackColor = Color(0xFF334155),
                    )
                    Button(
                        onClick = {
                            selectedPetId = null
                            onSendPetToBattle(selectedPet.id)
                        },
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFEF4444)),
                    ) {
                        Text("⚔ Send ${selectedPet.name} to Battle!", fontWeight = FontWeight.Bold)
                    }
                    OutlinedTextField(
                        value = renameText,
                        onValueChange = { renameText = it },
                        label = { Text("Nickname") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Button(
                            onClick = { onFeedPet(selectedPet.id) },
                            enabled = state.money >= 100,
                            modifier = Modifier.weight(1f),
                        ) {
                            Text("🍖 Train (100$)", fontSize = 12.sp)
                        }
                        if (!selectedPet.isRaider) {
                            Button(
                                onClick = { onSelectRaider(selectedPet.id) },
                                modifier = Modifier.weight(1f),
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB)),
                            ) {
                                Text("⚔ Set Raider", fontSize = 12.sp)
                            }
                        }
                    }
                    // Held Item & Bag Items section
                    val heldKind = selectedPet.heldItem?.let { GameModels.ItemKind.fromId(it) }
                    if (heldKind != null) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("Held: ${heldKind.emoji} ${heldKind.label}", color = Color(0xFFFACC15), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                            TextButton(onClick = { onUnequipItem(selectedPet.id) }) {
                                Text("Unequip", color = Color(0xFFF87171), fontSize = 12.sp)
                            }
                        }
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        for (kind in GameModels.ItemKind.entries) {
                            val qty = state.inventory[kind.id] ?: 0
                            if (qty > 0) {
                                OutlinedButton(
                                    onClick = { onUseOrEquipItem(selectedPet.id, kind) },
                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                                ) {
                                    Text("${kind.emoji} ${kind.label} ($qty)", fontSize = 11.sp, color = Color.White)
                                }
                            }
                        }
                    }
                    if (evoTarget != null) {
                        Button(
                            onClick = { onEvolvePet(selectedPet.id) },
                            enabled = selectedPet.canEvolve(),
                            modifier = Modifier.fillMaxWidth(),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF9333EA)),
                        ) {
                            Text(
                                if (selectedPet.canEvolve()) "✨ Evolve to ${evoTarget.first}!"
                                else "✨ Evolves to ${evoTarget.first} at Lv.${evoTarget.second}",
                            )
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    if (renameText.isNotBlank() && renameText != selectedPet.name) {
                        onRenamePet(selectedPet.id, renameText.trim())
                    }
                    selectedPetId = null
                }) {
                    Text("Save & Close", color = Color(0xFF38BDF8))
                }
            },
        )
    }

    // Build / Plant Picker Dialog
    if (showBuildSheet) {
        AlertDialog(
            onDismissRequest = { showBuildSheet = false },
            containerColor = Color(0xFF1E293B),
            titleContentColor = Color.White,
            title = { Text("🏗 Build & Plant on Farm") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    for (kind in GameModels.DecorationKind.entries) {
                        val affordable = state.money >= kind.price
                        Surface(
                            color = Color(0xFF0F172A),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable(enabled = affordable) {
                                    pendingBuildKind = kind
                                    showBuildSheet = false
                                },
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column {
                                    Text("${kind.emoji} ${kind.label}", color = Color.White, fontWeight = FontWeight.Bold)
                                    if (kind.isPlant) {
                                        Text("Harvests +${kind.harvestCoins}$ when mature", color = Color(0xFF86EFAC), fontSize = 11.sp)
                                    }
                                }
                                Text(
                                    "${kind.price}$",
                                    color = if (affordable) Color(0xFFFACC15) else Color(0xFF64748B),
                                    fontWeight = FontWeight.Bold,
                                )
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showBuildSheet = false }) { Text("Close", color = Color(0xFF94A3B8)) }
            },
        )
    }
}
