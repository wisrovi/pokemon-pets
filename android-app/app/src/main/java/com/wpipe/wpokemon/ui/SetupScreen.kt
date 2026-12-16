package com.wpipe.wpokemon.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * Squad & Trainer configuration screen for linking the Android app to the same Cloudflare Worker
 * group used by the developer's VS Code extension.
 */
@Composable
fun SetupScreen(
    initialTeamCode: String,
    initialTrainerId: String,
    initialDisplayName: String,
    initialToken: String,
    initialRaiderSpecie: String,
    onSaveAndJoin: (teamCode: String, trainerId: String, displayName: String, token: String, raiderSpecie: String) -> Unit,
) {
    var teamCode by remember { mutableStateOf(initialTeamCode) }
    var trainerId by remember { mutableStateOf(initialTrainerId) }
    var displayName by remember { mutableStateOf(initialDisplayName) }
    var token by remember { mutableStateOf(initialToken) }
    var raiderSpecie by remember { mutableStateOf(initialRaiderSpecie) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF0F172A))
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text("⚙ Team & Trainer Setup", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
        Text(
            "Connect to your VS Code team on Cloudflare Workers + D1.",
            color = Color(0xFF94A3B8),
            fontSize = 12.sp,
        )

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
            value = raiderSpecie,
            onValueChange = { raiderSpecie = it },
            label = { Text("Active Raider Species (e.g. Pikachu)") },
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

        Spacer(modifier = Modifier.height(6.dp))
        Button(
            onClick = { onSaveAndJoin(teamCode, trainerId, displayName, token, raiderSpecie) },
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text("💾 Save & Join Team")
        }
    }
}
