package com.wpipe.wpokemon.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wpipe.wpokemon.data.SyncSnapshot
import com.wpipe.wpokemon.data.TeamMember

/**
 * Team Roster screen showing VS Code + Mobile teammates synced via Cloudflare Worker + D1,
 * Weekly Team Boss, Team Missions, and one-tap ⚔ Raid actions.
 */
@Composable
fun TeamScreen(
    teamCode: String,
    snapshot: SyncSnapshot?,
    syncing: Boolean,
    statusText: String?,
    onSyncNow: () -> Unit,
    onRaidMember: (TeamMember) -> Unit,
) {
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
            Column {
                Text("🌐 Team $teamCode", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                Text("Cloudflare Worker + D1 Sync", color = Color(0xFF94A3B8), fontSize = 12.sp)
            }
            Button(onClick = onSyncNow, enabled = !syncing) {
                Text(if (syncing) "Syncing..." else "🔄 Sync")
            }
        }

        statusText?.let {
            Surface(color = Color(0xFF1E293B), shape = RoundedCornerShape(8.dp), modifier = Modifier.fillMaxWidth()) {
                Text(it, color = Color(0xFF38BDF8), fontSize = 12.sp, modifier = Modifier.padding(10.dp))
            }
        }

        snapshot?.boss?.let { boss ->
            Surface(color = Color(0xFF1E293B), shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("👹 Weekly Boss: ${boss.bossName}", color = Color(0xFFFCA5A5), fontWeight = FontWeight.Bold)
                    LinearProgressIndicator(
                        progress = { (boss.hp.toFloat() / boss.maxHp.coerceAtLeast(1)).coerceIn(0f, 1f) },
                        modifier = Modifier.fillMaxWidth().height(8.dp),
                        color = Color(0xFFEF4444),
                        trackColor = Color(0xFF334155),
                    )
                    Text("${boss.hp} / ${boss.maxHp} HP", color = Color(0xFFCBD5E1), fontSize = 11.sp)
                }
            }
        }

        snapshot?.mission?.let { m ->
            Surface(color = Color(0xFF1E293B), shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("🚀 Team Mission: ${m.progressCommits} / ${m.goalCommits} commits", color = Color(0xFF86EFAC), fontWeight = FontWeight.SemiBold)
                }
            }
        }

        val roster = snapshot?.roster.orEmpty()
        if (roster.isEmpty()) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text(
                    "Tap Sync to load teammates in '$teamCode' from Cloudflare D1.",
                    color = Color(0xFF94A3B8),
                    fontSize = 13.sp,
                )
            }
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(roster, key = { it.id }) { member ->
                    Surface(color = Color(0xFF1E293B), shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth()) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(member.displayName, color = Color.White, fontWeight = FontWeight.Bold)
                                Text(
                                    "${member.raiderName} (${member.raiderSpecie}) · ⚡${member.raiderPower} · ★${member.raidStars}",
                                    color = Color(0xFFCBD5E1),
                                    fontSize = 12.sp,
                                )
                            }
                            Button(
                                onClick = { onRaidMember(member) },
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFEF4444)),
                            ) {
                                Text("⚔ Raid")
                            }
                        }
                    }
                }
            }
        }
    }
}
