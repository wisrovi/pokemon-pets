package com.wpipe.wpokemon

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import com.wpipe.wpokemon.data.PrefsStore
import com.wpipe.wpokemon.data.SyncSnapshot
import com.wpipe.wpokemon.data.WorkerApi
import com.wpipe.wpokemon.domain.ElementalCombat
import com.wpipe.wpokemon.ui.ArenaScreen
import com.wpipe.wpokemon.ui.SetupScreen
import com.wpipe.wpokemon.ui.TeamScreen
import kotlinx.coroutines.launch

/**
 * Entry point for the wPokemon Android Companion app.
 * Provides bottom-tab navigation across Battle Arena, Team Roster (Cloudflare D1), and Squad Setup.
 */
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val prefs = PrefsStore(applicationContext)
        val api = WorkerApi()

        setContent {
            MaterialTheme {
                var tab by remember { mutableIntStateOf(0) }
                var money by remember { mutableIntStateOf(prefs.money) }
                var snapshot by remember { mutableStateOf<SyncSnapshot?>(null) }
                var syncing by remember { mutableStateOf(false) }
                var statusText by remember { mutableStateOf<String?>(null) }
                var oppOwner by remember { mutableStateOf("Raul") }
                var oppPet by remember { mutableStateOf("Charmander") }
                var oppSpecie by remember { mutableStateOf("Charmander") }
                var activeResult by remember { mutableStateOf<ElementalCombat.CombatResult?>(null) }
                val scope = rememberCoroutineScope()

                Scaffold(
                    containerColor = androidx.compose.ui.graphics.Color(0xFF0F172A),
                    bottomBar = {
                        NavigationBar(containerColor = androidx.compose.ui.graphics.Color(0xFF1E293B)) {
                            val navColors = NavigationBarItemDefaults.colors(
                                selectedIconColor = androidx.compose.ui.graphics.Color.White,
                                selectedTextColor = androidx.compose.ui.graphics.Color(0xFF38BDF8),
                                unselectedIconColor = androidx.compose.ui.graphics.Color(0xFF94A3B8),
                                unselectedTextColor = androidx.compose.ui.graphics.Color(0xFF94A3B8),
                                indicatorColor = androidx.compose.ui.graphics.Color(0xFF334155),
                            )
                            NavigationBarItem(selected = tab == 0, onClick = { tab = 0 }, icon = { Text("⚔") }, label = { Text("Arena") }, colors = navColors)
                            NavigationBarItem(selected = tab == 1, onClick = { tab = 1 }, icon = { Text("🌐") }, label = { Text("Team") }, colors = navColors)
                            NavigationBarItem(selected = tab == 2, onClick = { tab = 2 }, icon = { Text("⚙") }, label = { Text("Setup") }, colors = navColors)
                        }
                    },
                ) { padding ->
                    Box(modifier = Modifier.padding(padding)) {
                        when (tab) {
                            0 -> ArenaScreen(
                                myOwner = prefs.displayName,
                                myPetName = prefs.raiderName,
                                mySpecie = prefs.raiderSpecie,
                                opponentOwner = oppOwner,
                                opponentPetName = oppPet,
                                opponentSpecie = oppSpecie,
                                money = money,
                                activeResult = activeResult,
                                onStartPracticeDuel = {
                                    val res = ElementalCombat.resolveCombat(
                                        attacker = ElementalCombat.Combatant(prefs.displayName, prefs.raiderName, prefs.raiderSpecie, 45),
                                        defender = ElementalCombat.Combatant(oppOwner, oppPet, oppSpecie, 42),
                                    )
                                    activeResult = res
                                    money = ElementalCombat.applyCoinWager(money, res.coinsDeltaAttacker)
                                    prefs.money = money
                                },
                            )
                            1 -> TeamScreen(
                                teamCode = prefs.teamCode,
                                snapshot = snapshot,
                                syncing = syncing,
                                statusText = statusText,
                                onSyncNow = {
                                    scope.launch {
                                        syncing = true
                                        val res = api.syncTeam(prefs.teamCode, prefs.trainerId, prefs.displayName, prefs.token, prefs.lastEtag)
                                        syncing = false
                                        if (res.error != null) {
                                            statusText = "Sync notice: ${res.error}"
                                        } else if (res.notModified) {
                                            statusText = "Up to date (ETag 304 · 0 D1 reads)"
                                        } else {
                                            snapshot = res
                                            res.etag?.let { prefs.lastEtag = it }
                                            statusText = "Synced ${res.roster.size} teammates"
                                        }
                                    }
                                },
                                onRaidMember = { member ->
                                    scope.launch {
                                        val raid = api.dispatchRaid(
                                            teamCode = prefs.teamCode,
                                            trainerId = prefs.trainerId,
                                            displayName = prefs.displayName,
                                            token = prefs.token,
                                            raiderSpecie = prefs.raiderSpecie,
                                            raiderName = prefs.raiderName,
                                            raiderPower = 45,
                                            targetId = member.id,
                                        )
                                        oppOwner = member.displayName
                                        oppPet = member.raiderName
                                        oppSpecie = member.raiderSpecie
                                        val res = ElementalCombat.resolveCombat(
                                            attacker = ElementalCombat.Combatant(prefs.displayName, prefs.raiderName, prefs.raiderSpecie, 45),
                                            defender = ElementalCombat.Combatant(member.displayName, member.raiderName, member.raiderSpecie, member.raiderPower),
                                        )
                                        activeResult = res
                                        money = ElementalCombat.applyCoinWager(money, res.coinsDeltaAttacker)
                                        prefs.money = money
                                        statusText = if (raid.ok) "Raid dispatched to ${member.displayName}!" else "Local Arena simulation (${raid.error})"
                                        tab = 0
                                    }
                                },
                            )
                            2 -> SetupScreen(
                                initialTeamCode = prefs.teamCode,
                                initialTrainerId = prefs.trainerId,
                                initialDisplayName = prefs.displayName,
                                initialToken = prefs.token,
                                initialRaiderSpecie = prefs.raiderSpecie,
                                onSaveAndJoin = { code, tid, name, tok, specie ->
                                    prefs.teamCode = code
                                    prefs.trainerId = tid
                                    prefs.displayName = name
                                    prefs.token = tok
                                    prefs.raiderSpecie = specie
                                    prefs.raiderName = specie
                                    scope.launch {
                                        val joined = api.joinTeam(code, tid, name, tok)
                                        statusText = joined.fold({ it }, { "Saved locally (${it.message})" })
                                        tab = 1
                                    }
                                },
                            )
                        }
                    }
                }
            }
        }
    }
}
