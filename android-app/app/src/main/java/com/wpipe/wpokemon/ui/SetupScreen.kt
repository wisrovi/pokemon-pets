package com.wpipe.wpokemon.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wpipe.wpokemon.domain.GameModels

/**
 * Full Settings, Gameplay Options, Trainer Statistics, and Cloudflare Team Setup screen.
 */
@Composable
fun SetupScreen(
    initialTeamCode: String,
    initialTrainerId: String,
    initialDisplayName: String,
    initialToken: String,
    gameState: GameModels.GameState,
    onToggleDayNight: (Boolean) -> Unit,
    onToggleAutoHarvest: (Boolean) -> Unit,
    onToggleSpeed2x: (Boolean) -> Unit,
    onSaveAndJoin: (teamCode: String, trainerId: String, displayName: String, token: String) -> Unit,
    onResetSave: () -> Unit,
) {
    var teamCode by remember { mutableStateOf(initialTeamCode) }
    var trainerId by remember { mutableStateOf(initialTrainerId) }
    var displayName by remember { mutableStateOf(initialDisplayName) }
    var token by remember { mutableStateOf(initialToken) }
    var confirmReset by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF0F172A))
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("⚙ Settings & Trainer Profile", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)

        // Stats Card
        Surface(color = Color(0xFF1E293B), shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("📊 Trainer Statistics", color = Color(0xFF38BDF8), fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Text(
                    "Pokémon: ${gameState.pets.size} · Raider: ${gameState.activeRaider().name} (Lv.${gameState.activeRaider().level})",
                    color = Color.White,
                    fontSize = 13.sp,
                )
                Text(
                    "💰 ${gameState.money}$ · ⭐ ${gameState.raidStars} Raid Stars · 🏅 ${gameState.defeatedGyms.size}/${GameModels.gyms.size} Badges · 🔥 ${gameState.arenaWinStreak} Win Streak",
                    color = Color(0xFFCBD5E1),
                    fontSize = 12.sp,
                )
            }
        }

        // Gameplay Preferences
        Surface(color = Color(0xFF1E293B), shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("🎮 Farm & Arena Options", color = Color(0xFF38BDF8), fontWeight = FontWeight.Bold, fontSize = 13.sp)
                SettingToggleRow("🌙 Day / Night Cycle", gameState.dayNightEnabled, onToggleDayNight)
                SettingToggleRow("🌾 Auto-Harvest Mature Crops", gameState.autoHarvestEnabled, onToggleAutoHarvest)
                SettingToggleRow("⚡ 2x Arena Combat Speed", gameState.arenaSpeed2x, onToggleSpeed2x)
            }
        }

        // Cloudflare Team Sync
        Text("🌐 Cloudflare Team Sync", color = Color(0xFF93C5FD), fontWeight = FontWeight.Bold, fontSize = 14.sp)
        val fieldColors = OutlinedTextFieldDefaults.colors(
            focusedTextColor = Color.White,
            unfocusedTextColor = Color.White,
            focusedBorderColor = Color(0xFF38BDF8),
            unfocusedBorderColor = Color(0xFF475569),
            focusedLabelColor = Color(0xFF38BDF8),
            unfocusedLabelColor = Color(0xFF94A3B8),
            cursorColor = Color(0xFF38BDF8),
        )

        OutlinedTextField(
            value = teamCode,
            onValueChange = { teamCode = it },
            label = { Text("Group Name (e.g. TEAM1)") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true,
            colors = fieldColors,
        )
        OutlinedTextField(
            value = trainerId,
            onValueChange = { trainerId = it },
            label = { Text("Trainer ID") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true,
            colors = fieldColors,
        )
        OutlinedTextField(
            value = displayName,
            onValueChange = { displayName = it },
            label = { Text("Display Name") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true,
            colors = fieldColors,
        )
        OutlinedTextField(
            value = token,
            onValueChange = { token = it },
            label = { Text("Personal Secret Token") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true,
            colors = fieldColors,
        )

        Button(
            onClick = { onSaveAndJoin(teamCode, trainerId, displayName, token) },
            modifier = Modifier.fillMaxWidth(),
            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF2563EB)),
        ) {
            Text("💾 Save & Join Team", fontWeight = FontWeight.Bold)
        }

        OutlinedButton(
            onClick = { confirmReset = true },
            modifier = Modifier.fillMaxWidth(),
            colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFFF87171)),
        ) {
            Text("🗑 Reset Local Farm Save")
        }
    }

    if (confirmReset) {
        AlertDialog(
            onDismissRequest = { confirmReset = false },
            containerColor = Color(0xFF1E293B),
            titleContentColor = Color.White,
            textContentColor = Color(0xFFCBD5E1),
            title = { Text("Reset Farm Save?") },
            text = { Text("This restores your starter Pokémon, 5000$, and default garden decorations.") },
            confirmButton = {
                TextButton(onClick = {
                    confirmReset = false
                    onResetSave()
                }) {
                    Text("Reset", color = Color(0xFFEF4444))
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmReset = false }) { Text("Cancel") }
            },
        )
    }
}

@Composable
private fun SettingToggleRow(label: String, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, color = Color.White, fontSize = 13.sp)
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}
