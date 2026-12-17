package com.wpipe.wpokemon.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wpipe.wpokemon.domain.ElementalCombat
import com.wpipe.wpokemon.domain.GameModels

/**
 * Shop, Pokédex Adoption, Local Pokémon Gyms, and Garden Harvest screen.
 */
@Composable
fun ShopGymsScreen(
    state: GameModels.GameState,
    onAdoptSpecies: (GameModels.CatalogSpecies) -> Unit,
    onBuyItem: (GameModels.ItemKind) -> Unit,
    onChallengeGym: (GameModels.GymLeader) -> Unit,
    onHarvestAll: () -> Unit,
) {
    var subTab by remember { mutableIntStateOf(0) }
    var search by remember { mutableStateOf("") }
    val nowMs = System.currentTimeMillis()
    val readyPlants = state.decorations.count { it.isReadyToHarvest(nowMs) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF0F172A))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("🛒 Shop & Gyms", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
            Surface(color = Color(0xFF1E293B), shape = RoundedCornerShape(10.dp)) {
                Text(
                    "🏅 ${state.defeatedGyms.size}/${GameModels.gyms.size}  💰 ${state.money}$",
                    color = Color(0xFFFACC15),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                )
            }
        }

        TabRow(
            selectedTabIndex = subTab,
            containerColor = Color(0xFF1E293B),
            contentColor = Color(0xFF38BDF8),
        ) {
            Tab(selected = subTab == 0, onClick = { subTab = 0 }, text = { Text("⚾ Adopt", maxLines = 1) })
            Tab(selected = subTab == 1, onClick = { subTab = 1 }, text = { Text("🏆 Gyms", maxLines = 1) })
            Tab(selected = subTab == 2, onClick = { subTab = 2 }, text = { Text("🌾 Crops ($readyPlants)", maxLines = 1) })
            Tab(selected = subTab == 3, onClick = { subTab = 3 }, text = { Text("🎒 Items", maxLines = 1) })
        }

        when (subTab) {
            0 -> {
                OutlinedTextField(
                    value = search,
                    onValueChange = { search = it },
                    label = { Text("Search Pokémon species...") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedTextColor = Color.White,
                        unfocusedTextColor = Color.White,
                        focusedLabelColor = Color(0xFF38BDF8),
                        unfocusedLabelColor = Color(0xFF94A3B8),
                    ),
                )
                val filtered = GameModels.catalog.filter {
                    search.isBlank() || it.specie.contains(search.trim(), ignoreCase = true)
                }
                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.weight(1f)) {
                    items(filtered, key = { it.specie }) { item ->
                        val portrait = rememberPokemonPortrait(item.specie)
                        val el = ElementalCombat.elementForSpecies(item.specie)
                        val ownedCount = state.pets.count { it.specie.equals(item.specie, ignoreCase = true) }
                        Surface(color = Color(0xFF1E293B), shape = RoundedCornerShape(12.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    if (portrait != null) {
                                        Image(bitmap = portrait, contentDescription = item.specie, modifier = Modifier.size(42.dp), filterQuality = FilterQuality.None)
                                    }
                                    Column {
                                        Text(
                                            "${item.specie} ${if (ownedCount > 0) "· Owned ($ownedCount)" else ""}",
                                            color = Color.White,
                                            fontWeight = FontWeight.Bold,
                                        )
                                        Text("${el.icon} ${el.id.uppercase()} · Pwr ${item.basePower} · ${item.generation}", color = Color(0xFF94A3B8), fontSize = 11.sp)
                                    }
                                }
                                Button(
                                    onClick = { onAdoptSpecies(item) },
                                    enabled = state.money >= item.price,
                                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB)),
                                ) {
                                    Text("${item.price}$", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
            }
            1 -> {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.weight(1f)) {
                    items(GameModels.gyms, key = { it.id }) { gym ->
                        val portrait = rememberPokemonPortrait(gym.specie)
                        val cleared = gym.id in state.defeatedGyms
                        Surface(color = Color(0xFF1E293B), shape = RoundedCornerShape(12.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    if (portrait != null) {
                                        Image(bitmap = portrait, contentDescription = gym.specie, modifier = Modifier.size(44.dp), filterQuality = FilterQuality.None)
                                    }
                                    Column {
                                        Text(
                                            "${if (cleared) "🏅 " else ""}${gym.name} · ${gym.gymCity}",
                                            color = Color.White,
                                            fontWeight = FontWeight.Bold,
                                        )
                                        Text("${gym.specie} Lv.${gym.level} · ${gym.badgeName}", color = Color(0xFF93C5FD), fontSize = 11.sp)
                                        Text("Reward: +${gym.rewardCoins}$", color = Color(0xFFFACC15), fontSize = 11.sp)
                                    }
                                }
                                Button(
                                    onClick = { onChallengeGym(gym) },
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = if (cleared) Color(0xFF059669) else Color(0xFFEF4444),
                                    ),
                                ) {
                                    Text(if (cleared) "Rematch" else "⚔ Fight", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
            }
            2 -> {
                Button(
                    onClick = onHarvestAll,
                    enabled = readyPlants > 0,
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF16A34A)),
                ) {
                    Text(if (readyPlants > 0) "🌾 Harvest $readyPlants Ready Crops!" else "No mature crops yet (20s growth)", fontWeight = FontWeight.Bold)
                }
                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.weight(1f)) {
                    items(state.decorations, key = { it.id }) { dec ->
                        val stage = dec.growthStage(nowMs)
                        Surface(color = Color(0xFF1E293B), shape = RoundedCornerShape(10.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text("${dec.kind.emoji} ${dec.kind.label}", color = Color.White, fontWeight = FontWeight.SemiBold)
                                val status = when {
                                    !dec.kind.isPlant -> "Placed"
                                    stage == 2 -> "✅ Ready (+${dec.kind.harvestCoins}$)"
                                    stage == 1 -> "🌿 Growing..."
                                    else -> "🌱 Sprout..."
                                }
                                Text(status, color = if (stage == 2 && dec.kind.isPlant) Color(0xFF86EFAC) else Color(0xFF94A3B8), fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
            3 -> {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.weight(1f)) {
                    items(GameModels.ItemKind.entries, key = { it.id }) { item ->
                        val owned = state.inventory[item.id] ?: 0
                        Surface(color = Color(0xFF1E293B), shape = RoundedCornerShape(12.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text("${item.emoji} ${item.label} · Bag: $owned", color = Color.White, fontWeight = FontWeight.Bold)
                                    Text(item.description, color = Color(0xFF94A3B8), fontSize = 11.sp)
                                }
                                Button(
                                    onClick = { onBuyItem(item) },
                                    enabled = state.money >= item.price,
                                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF7C3AED)),
                                ) {
                                    Text("${item.price}$", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
