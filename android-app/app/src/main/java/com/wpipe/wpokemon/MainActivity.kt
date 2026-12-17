package com.wpipe.wpokemon

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import com.wpipe.wpokemon.data.PrefsStore
import com.wpipe.wpokemon.data.SyncSnapshot
import com.wpipe.wpokemon.data.WorkerApi
import com.wpipe.wpokemon.domain.ElementalCombat
import com.wpipe.wpokemon.domain.GameModels
import com.wpipe.wpokemon.ui.ArenaScreen
import com.wpipe.wpokemon.ui.FarmScreen
import com.wpipe.wpokemon.ui.SetupScreen
import com.wpipe.wpokemon.ui.ShopGymsScreen
import com.wpipe.wpokemon.ui.TeamScreen
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Entry point for the wPokemon Android Companion app.
 * Mirrors the VS Code wPokemon extension with an interactive Farm, Battle Arena,
 * Pokédex/Shop & Local Gyms, Cloudflare Team Raids, and full Settings.
 */
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val prefs = PrefsStore(applicationContext)
        val api = WorkerApi()

        setContent {
            MaterialTheme {
                var tab by remember { mutableIntStateOf(0) }
                var gameState by remember { mutableStateOf(GameModels.GameState.fromJsonString(prefs.gameStateJson)) }
                var snapshot by remember { mutableStateOf<SyncSnapshot?>(null) }
                var syncing by remember { mutableStateOf(false) }
                var statusText by remember { mutableStateOf<String?>(null) }

                var oppIndex by remember { mutableIntStateOf(0) }
                var oppOwnerOverride by remember { mutableStateOf<String?>(null) }
                var oppPetOverride by remember { mutableStateOf<String?>(null) }
                var oppSpecieOverride by remember { mutableStateOf<String?>(null) }
                var oppPowerOverride by remember { mutableIntStateOf(48) }
                var oppLevelOverride by remember { mutableIntStateOf(6) }
                var activeGymId by remember { mutableStateOf<String?>(null) }
                var activeGymReward by remember { mutableIntStateOf(0) }

                var activeResult by remember { mutableStateOf<ElementalCombat.CombatResult?>(null) }
                var raiderAwayInArena by remember { mutableStateOf(false) }
                var lanPeers by remember { mutableStateOf<List<com.wpipe.wpokemon.data.TeamMember>>(emptyList()) }
                val lanHubCandidates = listOf("http://127.0.0.1:47835", "http://172.17.0.1:47835", "http://10.0.2.2:47835")
                var activeLanHubUrl by remember { mutableStateOf(lanHubCandidates.first()) }
                val androidInstanceId = "android_emu_1"
                val snackbarHostState = remember { SnackbarHostState() }
                val scope = rememberCoroutineScope()

                fun persist(next: GameModels.GameState) {
                    gameState = next
                    prefs.gameStateJson = next.toJsonString()
                    prefs.money = next.money
                    prefs.raidStars = next.raidStars
                    val raider = next.activeRaider()
                    prefs.raiderName = raider.name
                    prefs.raiderSpecie = raider.specie
                }

                fun toast(msg: String) {
                    scope.launch {
                        snackbarHostState.currentSnackbarData?.dismiss()
                        snackbarHostState.showSnackbar(msg, duration = SnackbarDuration.Short)
                    }
                }

                // Auto-harvest mature crops every 10s when enabled
                LaunchedEffect(gameState.autoHarvestEnabled) {
                    while (gameState.autoHarvestEnabled) {
                        delay(10_000)
                        val now = System.currentTimeMillis()
                        val ready = gameState.decorations.filter { it.isReadyToHarvest(now) }
                        if (ready.isNotEmpty()) {
                            val earned = ready.sumOf { it.kind.harvestCoins }
                            val updatedDecs = gameState.decorations.map { dec ->
                                if (dec.isReadyToHarvest(now)) dec.copy(plantedAtMs = now) else dec
                            }
                            persist(gameState.copy(money = gameState.money + earned, decorations = updatedDecs))
                        }
                    }
                }

                val currentEpochDay = System.currentTimeMillis() / 86_400_000L
                val canClaimDaily = gameState.lastDailyClaimEpochDay < currentEpochDay
                val activeRaider = gameState.activeRaider()

                // Resolve current Arena opponent from LAN Hub peers, Worker roster, or Gym/Catalog pool
                val rosterOpponents = (lanPeers + snapshot?.roster.orEmpty()).filter { it.id != prefs.trainerId && it.id != androidInstanceId }
                val fallbackOpponents = GameModels.gyms
                val oppOwner = oppOwnerOverride ?: if (rosterOpponents.isNotEmpty()) {
                    rosterOpponents[oppIndex % rosterOpponents.size].displayName
                } else {
                    fallbackOpponents[oppIndex % fallbackOpponents.size].name
                }
                val oppPet = oppPetOverride ?: if (rosterOpponents.isNotEmpty()) {
                    rosterOpponents[oppIndex % rosterOpponents.size].raiderName
                } else {
                    fallbackOpponents[oppIndex % fallbackOpponents.size].specie
                }
                val oppSpecie = oppSpecieOverride ?: oppPet
                val oppPower = if (oppOwnerOverride != null) oppPowerOverride else if (rosterOpponents.isNotEmpty()) {
                    rosterOpponents[oppIndex % rosterOpponents.size].raiderPower
                } else {
                    fallbackOpponents[oppIndex % fallbackOpponents.size].power
                }
                val oppLevel = if (oppOwnerOverride != null) oppLevelOverride else if (rosterOpponents.isNotEmpty()) {
                    (oppPower / 8).coerceAtLeast(3)
                } else {
                    fallbackOpponents[oppIndex % fallbackOpponents.size].level
                }

                fun launchDuel(
                    owner: String,
                    petName: String,
                    specie: String,
                    power: Int,
                    gymId: String? = null,
                    gymReward: Int = 0,
                ) {
                    val res = ElementalCombat.resolveCombat(
                        attacker = ElementalCombat.Combatant(prefs.displayName, activeRaider.name, activeRaider.specie, activeRaider.effectivePower()),
                        defender = ElementalCombat.Combatant(owner, petName, specie, power),
                    )
                    activeGymId = gymId
                    activeGymReward = gymReward
                    activeResult = res
                    raiderAwayInArena = true

                    val won = !res.defenderWon
                    val xpGain = if (won) res.attackerXpGain else res.defenderXpGain
                    val (updatedRaider, leveledUp) = activeRaider.withAddedXp(xpGain)
                    val finalRaider = updatedRaider.copy(wins = updatedRaider.wins + if (won) 1 else 0)
                    val updatedPets = gameState.pets.map { if (it.id == activeRaider.id) finalRaider else it }

                    val bonusGymCoins = if (won && gymId != null) gymReward else 0
                    val nextMoney = ElementalCombat.applyCoinWager(gameState.money, res.coinsDeltaAttacker + bonusGymCoins)
                    val nextGyms = if (won && gymId != null) gameState.defeatedGyms + gymId else gameState.defeatedGyms
                    val nextStreak = if (won) gameState.arenaWinStreak + 1 else 0
                    val nextStars = if (won) gameState.raidStars + 1 else gameState.raidStars

                    persist(
                        gameState.copy(
                            money = nextMoney,
                            pets = updatedPets,
                            defeatedGyms = nextGyms,
                            arenaWinStreak = nextStreak,
                            raidStars = nextStars,
                        ),
                    )
                    if (leveledUp) {
                        toast("⬆ ${finalRaider.name} reached Lv.${finalRaider.level}!")
                    }
                    tab = 1
                }

                // Poll host LAN Hub for real-time VS Code <-> Android battles
                LaunchedEffect(prefs.teamCode, prefs.displayName, activeRaider.id, activeRaider.specie, activeRaider.power) {
                    while (true) {
                        var res: com.wpipe.wpokemon.data.WorkerApi.LanSyncResult? = null
                        for (candidate in lanHubCandidates) {
                            res = api.syncLanHub(
                                hubUrl = candidate,
                                instanceId = androidInstanceId,
                                teamCode = prefs.teamCode,
                                trainerId = prefs.trainerId,
                                displayName = prefs.displayName,
                                raiderSpecie = activeRaider.specie,
                                raiderName = activeRaider.name,
                                raiderPower = activeRaider.power,
                            )
                            if (res != null) {
                                activeLanHubUrl = candidate
                                break
                            }
                        }
                        if (res != null) {
                            lanPeers = res.peers
                            for (incoming in res.incomingRaids) {
                                oppOwnerOverride = incoming.attackerName
                                oppPetOverride = incoming.raiderName
                                oppSpecieOverride = incoming.raiderSpecie
                                oppPowerOverride = incoming.raiderPower
                                oppLevelOverride = (incoming.raiderPower / 8).coerceAtLeast(3)
                                launchDuel(incoming.attackerName, incoming.raiderName, incoming.raiderSpecie, incoming.raiderPower)
                                val wonVsIncoming = activeResult?.defenderWon == false
                                if (incoming.attackerInstanceId.isNotBlank()) {
                                    api.sendLanOutcome(
                                        hubUrl = activeLanHubUrl,
                                        targetInstanceId = incoming.attackerInstanceId,
                                        raidId = incoming.raidId,
                                        defenderWon = wonVsIncoming,
                                        defenderName = activeRaider.name,
                                        defenderSpecie = activeRaider.specie,
                                        summary = "${incoming.attackerName}'s ${incoming.raiderName} vs ${activeRaider.name}",
                                    )
                                }
                            }
                        }
                        delay(3_000)
                    }
                }

                Scaffold(
                    containerColor = Color(0xFF0F172A),
                    snackbarHost = { SnackbarHost(snackbarHostState) },
                    bottomBar = {
                        NavigationBar(containerColor = Color(0xFF1E293B)) {
                            val navColors = NavigationBarItemDefaults.colors(
                                selectedIconColor = Color.White,
                                selectedTextColor = Color(0xFF38BDF8),
                                unselectedIconColor = Color(0xFF94A3B8),
                                unselectedTextColor = Color(0xFF94A3B8),
                                indicatorColor = Color(0xFF334155),
                            )
                            NavigationBarItem(selected = tab == 0, onClick = { tab = 0 }, icon = { Text("🌿") }, label = { Text("Farm") }, colors = navColors)
                            NavigationBarItem(selected = tab == 1, onClick = { tab = 1 }, icon = { Text("⚔") }, label = { Text("Arena") }, colors = navColors)
                            NavigationBarItem(selected = tab == 2, onClick = { tab = 2 }, icon = { Text("🛒") }, label = { Text("Shop") }, colors = navColors)
                            NavigationBarItem(selected = tab == 3, onClick = { tab = 3 }, icon = { Text("🌐") }, label = { Text("Team") }, colors = navColors)
                            NavigationBarItem(selected = tab == 4, onClick = { tab = 4 }, icon = { Text("⚙") }, label = { Text("Setup") }, colors = navColors)
                        }
                    },
                ) { padding ->
                    Box(modifier = Modifier.padding(padding)) {
                        when (tab) {
                            0 -> FarmScreen(
                                state = gameState,
                                raiderAwayInArena = raiderAwayInArena,
                                canClaimDaily = canClaimDaily,
                                onClaimDaily = {
                                    val reward = 150 + (gameState.dailyStreak * 25).coerceAtMost(350)
                                    persist(
                                        gameState.copy(
                                            money = gameState.money + reward,
                                            dailyStreak = gameState.dailyStreak + 1,
                                            lastDailyClaimEpochDay = currentEpochDay,
                                        ),
                                    )
                                    toast("📅 Daily streak claimed: +$reward$!")
                                },
                                onSelectRaider = { petId ->
                                    val updated = gameState.pets.map { it.copy(isRaider = it.id == petId) }
                                    persist(gameState.copy(pets = updated))
                                    toast("⚔ Raider updated!")
                                },
                                onRenamePet = { petId, newName ->
                                    val updated = gameState.pets.map { if (it.id == petId) it.copy(name = newName) else it }
                                    persist(gameState.copy(pets = updated))
                                },
                                onFeedPet = { petId ->
                                    if (gameState.money < 100) {
                                        toast("Need 100$ to train!")
                                    } else {
                                        val updated = gameState.pets.map {
                                            if (it.id == petId) it.withAddedXp(25).first else it
                                        }
                                        persist(gameState.copy(money = gameState.money - 100, pets = updated))
                                        toast("🍖 +25 XP trained!")
                                    }
                                },
                                onEvolvePet = { petId ->
                                    val target = gameState.pets.firstOrNull { it.id == petId }
                                    if (target != null && target.canEvolve()) {
                                        val evo = target.evolved()
                                        val updated = gameState.pets.map { if (it.id == petId) evo else it }
                                        persist(gameState.copy(pets = updated))
                                        toast("✨ ${target.specie} evolved into ${evo.specie}!")
                                    }
                                },
                                onSendPetToBattle = { petId ->
                                    val updated = gameState.pets.map { it.copy(isRaider = it.id == petId) }
                                    val chosen = updated.firstOrNull { it.id == petId } ?: activeRaider
                                    persist(gameState.copy(pets = updated))
                                    val targetPeer = lanPeers.firstOrNull { it.displayName == oppOwner }
                                    if (targetPeer != null) {
                                        scope.launch {
                                            api.sendLanRaid(
                                                hubUrl = activeLanHubUrl,
                                                targetInstanceId = targetPeer.id,
                                                raidId = "and_${System.currentTimeMillis()}",
                                                attackerInstanceId = androidInstanceId,
                                                attackerName = prefs.displayName,
                                                raiderSpecie = chosen.specie,
                                                raiderName = chosen.name,
                                                raiderPower = chosen.effectivePower(),
                                            )
                                        }
                                    }
                                    val res = ElementalCombat.resolveCombat(
                                        attacker = ElementalCombat.Combatant(prefs.displayName, chosen.name, chosen.specie, chosen.effectivePower()),
                                        defender = ElementalCombat.Combatant(oppOwner, oppPet, oppSpecie, oppPower),
                                    )
                                    activeResult = res
                                    raiderAwayInArena = true
                                    val won = !res.defenderWon
                                    val (xpPet, _) = chosen.withAddedXp(if (won) res.attackerXpGain else res.defenderXpGain)
                                    val finalPet = xpPet.copy(wins = xpPet.wins + if (won) 1 else 0)
                                    persist(
                                        gameState.copy(
                                            money = ElementalCombat.applyCoinWager(gameState.money, res.coinsDeltaAttacker),
                                            pets = updated.map { if (it.id == chosen.id) finalPet else it },
                                            arenaWinStreak = if (won) gameState.arenaWinStreak + 1 else 0,
                                            raidStars = if (won) gameState.raidStars + 1 else gameState.raidStars,
                                        ),
                                    )
                                    tab = 1
                                },
                                onUseOrEquipItem = { petId, itemKind ->
                                    val qty = gameState.inventory[itemKind.id] ?: 0
                                    if (qty > 0) {
                                        val nextInv = gameState.inventory.toMutableMap()
                                        nextInv[itemKind.id] = qty - 1
                                        val updatedPets = gameState.pets.map { pet ->
                                            if (pet.id != petId) {
                                                pet
                                            } else if (itemKind == GameModels.ItemKind.RARE_CANDY) {
                                                pet.withAddedXp(pet.xpToNext() - pet.xp).first
                                            } else {
                                                pet.heldItem?.let { prev -> nextInv[prev] = (nextInv[prev] ?: 0) + 1 }
                                                pet.copy(heldItem = itemKind.id)
                                            }
                                        }
                                        persist(gameState.copy(pets = updatedPets, inventory = nextInv.filterValues { it > 0 }))
                                        toast("${itemKind.emoji} Applied ${itemKind.label}!")
                                    }
                                },
                                onUnequipItem = { petId ->
                                    val target = gameState.pets.firstOrNull { it.id == petId }
                                    val held = target?.heldItem
                                    if (held != null) {
                                        val nextInv = gameState.inventory.toMutableMap()
                                        nextInv[held] = (nextInv[held] ?: 0) + 1
                                        val updatedPets = gameState.pets.map { if (it.id == petId) it.copy(heldItem = null) else it }
                                        persist(gameState.copy(pets = updatedPets, inventory = nextInv))
                                        toast("Unequipped item!")
                                    }
                                },
                                onPlaceDecoration = { kind, xNorm, yNorm ->
                                    if (gameState.money < kind.price) {
                                        toast("Not enough coins for ${kind.label}!")
                                    } else {
                                        val dec = GameModels.FarmDecoration(kind = kind, xNorm = xNorm, yNorm = yNorm)
                                        persist(
                                            gameState.copy(
                                                money = gameState.money - kind.price,
                                                decorations = gameState.decorations + dec,
                                            ),
                                        )
                                        toast("🏗 Placed ${kind.emoji} ${kind.label}!")
                                    }
                                },
                                onHarvestDecoration = { decId ->
                                    val now = System.currentTimeMillis()
                                    val target = gameState.decorations.firstOrNull { it.id == decId }
                                    if (target != null && target.isReadyToHarvest(now)) {
                                        val updated = gameState.decorations.map {
                                            if (it.id == decId) it.copy(plantedAtMs = now) else it
                                        }
                                        persist(gameState.copy(money = gameState.money + target.kind.harvestCoins, decorations = updated))
                                        toast("🌾 Harvested +${target.kind.harvestCoins}$!")
                                    }
                                },
                                onGoToArena = { tab = 1 },
                            )
                            1 -> ArenaScreen(
                                myOwner = prefs.displayName,
                                myPetName = activeRaider.name,
                                mySpecie = activeRaider.specie,
                                myLevel = activeRaider.level,
                                myStreak = gameState.arenaWinStreak,
                                opponentOwner = oppOwner,
                                opponentPetName = oppPet,
                                opponentSpecie = oppSpecie,
                                opponentLevel = oppLevel,
                                money = gameState.money,
                                speed2x = gameState.arenaSpeed2x,
                                activeResult = activeResult,
                                onStartDuel = {
                                    val targetPeer = lanPeers.firstOrNull { it.displayName == oppOwner }
                                    if (targetPeer != null) {
                                        scope.launch {
                                            api.sendLanRaid(
                                                hubUrl = activeLanHubUrl,
                                                targetInstanceId = targetPeer.id,
                                                raidId = "and_${System.currentTimeMillis()}",
                                                attackerInstanceId = androidInstanceId,
                                                attackerName = prefs.displayName,
                                                raiderSpecie = activeRaider.specie,
                                                raiderName = activeRaider.name,
                                                raiderPower = activeRaider.power,
                                            )
                                        }
                                    }
                                    launchDuel(oppOwner, oppPet, oppSpecie, oppPower)
                                },
                                onCycleOpponent = {
                                    oppOwnerOverride = null
                                    oppPetOverride = null
                                    oppSpecieOverride = null
                                    oppIndex++
                                },
                                onDuelFinished = {
                                    raiderAwayInArena = false
                                    if (activeGymId != null && activeResult?.defenderWon == false) {
                                        toast("🏅 Gym Badge earned (+${activeGymReward}$ bonus)!")
                                        activeGymId = null
                                    }
                                },
                            )
                            2 -> ShopGymsScreen(
                                state = gameState,
                                onAdoptSpecies = { item ->
                                    if (gameState.money < item.price) {
                                        toast("Not enough coins!")
                                    } else {
                                        val newPet = GameModels.OwnedPet(
                                            name = item.specie,
                                            specie = item.specie,
                                            level = 5,
                                            power = item.basePower,
                                            isRaider = false,
                                        )
                                        persist(gameState.copy(money = gameState.money - item.price, pets = gameState.pets + newPet))
                                        toast("⚾ ${item.specie} joined your farm!")
                                    }
                                },
                                onBuyItem = { itemKind ->
                                    if (gameState.money < itemKind.price) {
                                        toast("Not enough coins!")
                                    } else {
                                        val nextInv = gameState.inventory.toMutableMap()
                                        nextInv[itemKind.id] = (nextInv[itemKind.id] ?: 0) + 1
                                        persist(gameState.copy(money = gameState.money - itemKind.price, inventory = nextInv))
                                        toast("${itemKind.emoji} Bought ${itemKind.label}!")
                                    }
                                },
                                onChallengeGym = { gym ->
                                    oppOwnerOverride = gym.name
                                    oppPetOverride = gym.specie
                                    oppSpecieOverride = gym.specie
                                    oppPowerOverride = gym.power
                                    oppLevelOverride = gym.level
                                    launchDuel(gym.name, gym.specie, gym.specie, gym.power, gym.id, gym.rewardCoins)
                                },
                                onHarvestAll = {
                                    val now = System.currentTimeMillis()
                                    val ready = gameState.decorations.filter { it.isReadyToHarvest(now) }
                                    if (ready.isNotEmpty()) {
                                        val earned = ready.sumOf { it.kind.harvestCoins }
                                        val updated = gameState.decorations.map {
                                            if (it.isReadyToHarvest(now)) it.copy(plantedAtMs = now) else it
                                        }
                                        persist(gameState.copy(money = gameState.money + earned, decorations = updated))
                                        toast("🌾 Harvested ${ready.size} crops (+$earned$)!")
                                    }
                                },
                            )
                            3 -> TeamScreen(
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
                                        api.dispatchRaid(
                                            teamCode = prefs.teamCode,
                                            trainerId = prefs.trainerId,
                                            displayName = prefs.displayName,
                                            token = prefs.token,
                                            raiderSpecie = activeRaider.specie,
                                            raiderName = activeRaider.name,
                                            raiderPower = activeRaider.power,
                                            targetId = member.id,
                                        )
                                        oppOwnerOverride = member.displayName
                                        oppPetOverride = member.raiderName
                                        oppSpecieOverride = member.raiderSpecie
                                        oppPowerOverride = member.raiderPower
                                        oppLevelOverride = (member.raiderPower / 8).coerceAtLeast(3)
                                        launchDuel(member.displayName, member.raiderName, member.raiderSpecie, member.raiderPower)
                                    }
                                },
                            )
                            4 -> SetupScreen(
                                initialTeamCode = prefs.teamCode,
                                initialTrainerId = prefs.trainerId,
                                initialDisplayName = prefs.displayName,
                                initialToken = prefs.token,
                                gameState = gameState,
                                onToggleDayNight = { persist(gameState.copy(dayNightEnabled = it)) },
                                onToggleAutoHarvest = { persist(gameState.copy(autoHarvestEnabled = it)) },
                                onToggleSpeed2x = { persist(gameState.copy(arenaSpeed2x = it)) },
                                onSaveAndJoin = { tc, tid, dn, tok ->
                                    prefs.teamCode = tc
                                    prefs.trainerId = tid
                                    prefs.displayName = dn
                                    prefs.token = tok
                                    scope.launch {
                                        val res = api.joinTeam(prefs.teamCode, prefs.trainerId, prefs.displayName, prefs.token)
                                        statusText = res.fold(
                                            onSuccess = { "Joined ${prefs.teamCode}!" },
                                            onFailure = { "Join notice: ${it.message}" },
                                        )
                                        toast(statusText!!)
                                        tab = 3
                                    }
                                },
                                onResetSave = {
                                    persist(GameModels.GameState())
                                    toast("🗑 Farm save reset to starter state.")
                                },
                            )
                        }
                    }
                }
            }
        }
    }
}
