package com.wpipe.wpokemon.domain

import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import kotlin.math.max

/**
 * Core persistent domain models, Pokémon catalog, evolution table,
 * farm decorations/crops, and Gym leaders mirroring the VS Code wPokemon extension.
 */
object GameModels {

    enum class ItemKind(
        val id: String,
        val label: String,
        val emoji: String,
        val description: String,
        val price: Int,
        val consumable: Boolean,
    ) {
        RARE_CANDY("rare_candy", "Rare Candy", "🍬", "Instantly grants +1 Level", 400, true),
        EVERSTONE("everstone", "Everstone", "🪨", "Prevents automatic/manual evolution", 300, false),
        POWER_BRACER("power_bracer", "Power Bracer", "🥊", "+12 Battle Power while held", 500, false),
        LUCKY_EGG("lucky_egg", "Lucky Egg", "🥚", "+50% XP gain in battles", 450, false);

        companion object {
            fun fromId(id: String): ItemKind? = entries.firstOrNull { it.id == id }
        }
    }

    data class OwnedPet(
        val id: String = UUID.randomUUID().toString().take(8),
        val name: String,
        val specie: String,
        val level: Int = 5,
        val xp: Int = 0,
        val power: Int = 45,
        val isRaider: Boolean = false,
        val wins: Int = 0,
        val isShiny: Boolean = false,
        val heldItem: String? = null,
    ) {
        fun xpToNext(): Int = 40 + level * 18

        fun effectivePower(): Int = power + if (heldItem == ItemKind.POWER_BRACER.id) 12 else 0

        fun canEvolve(): Boolean {
            if (heldItem == ItemKind.EVERSTONE.id) return false
            val target = evolutionMap[specie.lowercase()] ?: return false
            return level >= target.second
        }

        fun evolutionTarget(): Pair<String, Int>? = evolutionMap[specie.lowercase()]

        fun withAddedXp(amount: Int): Pair<OwnedPet, Boolean> {
            val bonus = if (heldItem == ItemKind.LUCKY_EGG.id) (amount * 1.5).toInt() else amount
            var newXp = xp + max(1, bonus)
            var newLevel = level
            var newPower = power
            var leveledUp = false
            while (newXp >= (40 + newLevel * 18)) {
                newXp -= (40 + newLevel * 18)
                newLevel++
                newPower += 6
                leveledUp = true
            }
            return copy(level = newLevel, xp = newXp, power = newPower) to leveledUp
        }

        fun evolved(): OwnedPet {
            if (heldItem == ItemKind.EVERSTONE.id) return this
            val next = evolutionMap[specie.lowercase()] ?: return this
            val nextName = if (name.equals(specie, ignoreCase = true)) next.first else name
            return copy(
                specie = next.first,
                name = nextName,
                power = power + 18,
            )
        }

        fun toJson(): JSONObject = JSONObject().apply {
            put("id", id)
            put("name", name)
            put("specie", specie)
            put("level", level)
            put("xp", xp)
            put("power", power)
            put("isRaider", isRaider)
            put("wins", wins)
            put("isShiny", isShiny)
            if (heldItem != null) put("heldItem", heldItem)
        }

        companion object {
            fun fromJson(o: JSONObject): OwnedPet = OwnedPet(
                id = o.optString("id", UUID.randomUUID().toString().take(8)),
                name = o.optString("name", "Pikachu"),
                specie = o.optString("specie", "Pikachu"),
                level = o.optInt("level", 5).coerceAtLeast(1),
                xp = o.optInt("xp", 0).coerceAtLeast(0),
                power = o.optInt("power", 45).coerceAtLeast(15),
                isRaider = o.optBoolean("isRaider", false),
                wins = o.optInt("wins", 0).coerceAtLeast(0),
                isShiny = o.optBoolean("isShiny", false),
                heldItem = o.optString("heldItem", "").takeIf { it.isNotBlank() },
            )
        }
    }

    enum class DecorationKind(
        val id: String,
        val label: String,
        val emoji: String,
        val price: Int,
        val isPlant: Boolean,
        val harvestCoins: Int,
    ) {
        POND("pond", "Water Pond", "💧", 350, false, 0),
        TREE("tree", "Oak Tree", "🌳", 250, false, 0),
        HOUSE("house", "Cozy House", "🏠", 800, false, 0),
        FENCE("fence", "Wood Fence", "🪵", 120, false, 0),
        FLOWER("flower", "Sun Flower", "🌻", 180, true, 90),
        BERRY("berry", "Oran Berry", "🫐", 300, true, 160);

        companion object {
            fun fromId(id: String): DecorationKind =
                entries.firstOrNull { it.id == id } ?: TREE
        }
    }

    data class FarmDecoration(
        val id: String = UUID.randomUUID().toString().take(8),
        val kind: DecorationKind,
        val xNorm: Float,
        val yNorm: Float,
        val plantedAtMs: Long = System.currentTimeMillis(),
    ) {
        /** 0 = sprout, 1 = growing, 2 = mature & ready to harvest (after 20s). */
        fun growthStage(nowMs: Long = System.currentTimeMillis()): Int {
            if (!kind.isPlant) return 2
            val elapsed = (nowMs - plantedAtMs).coerceAtLeast(0L)
            return when {
                elapsed >= 20_000L -> 2
                elapsed >= 8_000L -> 1
                else -> 0
            }
        }

        fun isReadyToHarvest(nowMs: Long = System.currentTimeMillis()): Boolean =
            kind.isPlant && growthStage(nowMs) == 2

        fun toJson(): JSONObject = JSONObject().apply {
            put("id", id)
            put("kind", kind.id)
            put("xNorm", xNorm.toDouble())
            put("yNorm", yNorm.toDouble())
            put("plantedAtMs", plantedAtMs)
        }

        companion object {
            fun fromJson(o: JSONObject): FarmDecoration = FarmDecoration(
                id = o.optString("id", UUID.randomUUID().toString().take(8)),
                kind = DecorationKind.fromId(o.optString("kind", "tree")),
                xNorm = o.optDouble("xNorm", 0.5).toFloat().coerceIn(0.08f, 0.92f),
                yNorm = o.optDouble("yNorm", 0.5).toFloat().coerceIn(0.15f, 0.88f),
                plantedAtMs = o.optLong("plantedAtMs", System.currentTimeMillis()),
            )
        }
    }

    data class CatalogSpecies(
        val specie: String,
        val basePower: Int,
        val price: Int,
        val generation: String,
    )

    data class GymLeader(
        val id: String,
        val name: String,
        val gymCity: String,
        val badgeName: String,
        val specie: String,
        val level: Int,
        val power: Int,
        val rewardCoins: Int,
    )

    data class GameState(
        val money: Int = 5000,
        val raidStars: Int = 0,
        val defenseMedals: Int = 0,
        val arenaWinStreak: Int = 0,
        val dailyStreak: Int = 1,
        val lastDailyClaimEpochDay: Long = -1L,
        val dayNightEnabled: Boolean = true,
        val autoHarvestEnabled: Boolean = true,
        val arenaSpeed2x: Boolean = false,
        val pets: List<OwnedPet> = defaultPets(),
        val decorations: List<FarmDecoration> = defaultDecorations(),
        val defeatedGyms: Set<String> = emptySet(),
        val inventory: Map<String, Int> = defaultInventory(),
    ) {
        fun activeRaider(): OwnedPet =
            pets.firstOrNull { it.isRaider } ?: pets.firstOrNull() ?: OwnedPet(name = "Pikachu", specie = "Pikachu", isRaider = true)

        fun toJsonString(): String = JSONObject().apply {
            put("money", money)
            put("raidStars", raidStars)
            put("defenseMedals", defenseMedals)
            put("arenaWinStreak", arenaWinStreak)
            put("dailyStreak", dailyStreak)
            put("lastDailyClaimEpochDay", lastDailyClaimEpochDay)
            put("dayNightEnabled", dayNightEnabled)
            put("autoHarvestEnabled", autoHarvestEnabled)
            put("arenaSpeed2x", arenaSpeed2x)
            put("pets", JSONArray().apply { pets.forEach { put(it.toJson()) } })
            put("decorations", JSONArray().apply { decorations.forEach { put(it.toJson()) } })
            put("defeatedGyms", JSONArray().apply { defeatedGyms.forEach { put(it) } })
            put("inventory", JSONObject().apply { inventory.forEach { (k, v) -> put(k, v) } })
        }.toString()

        companion object {
            fun defaultInventory(): Map<String, Int> = mapOf(
                ItemKind.RARE_CANDY.id to 1,
                ItemKind.EVERSTONE.id to 1,
                ItemKind.POWER_BRACER.id to 1,
            )
            fun defaultPets(): List<OwnedPet> = listOf(
                OwnedPet(id = "starter_1", name = "Pikachu", specie = "Pikachu", level = 6, xp = 15, power = 52, isRaider = true, wins = 1),
                OwnedPet(id = "starter_2", name = "Bulbasaur", specie = "Bulbasaur", level = 5, xp = 0, power = 45, isRaider = false),
            )

            fun defaultDecorations(): List<FarmDecoration> = listOf(
                // Wooden fence perimeter
                FarmDecoration(id = "fence_n1", kind = DecorationKind.FENCE, xNorm = 0.34f, yNorm = 0.16f),
                FarmDecoration(id = "fence_n2", kind = DecorationKind.FENCE, xNorm = 0.48f, yNorm = 0.16f),
                FarmDecoration(id = "fence_n3", kind = DecorationKind.FENCE, xNorm = 0.62f, yNorm = 0.16f),
                FarmDecoration(id = "fence_s1", kind = DecorationKind.FENCE, xNorm = 0.34f, yNorm = 0.85f),
                FarmDecoration(id = "fence_s2", kind = DecorationKind.FENCE, xNorm = 0.48f, yNorm = 0.85f),
                FarmDecoration(id = "fence_s3", kind = DecorationKind.FENCE, xNorm = 0.62f, yNorm = 0.85f),
                FarmDecoration(id = "fence_w1", kind = DecorationKind.FENCE, xNorm = 0.10f, yNorm = 0.58f),
                FarmDecoration(id = "fence_e1", kind = DecorationKind.FENCE, xNorm = 0.90f, yNorm = 0.58f),
                // Homestead & Pond
                FarmDecoration(id = "dec_house", kind = DecorationKind.HOUSE, xNorm = 0.21f, yNorm = 0.25f),
                FarmDecoration(id = "dec_pond", kind = DecorationKind.POND, xNorm = 0.25f, yNorm = 0.72f),
                // Forest grove
                FarmDecoration(id = "dec_tree1", kind = DecorationKind.TREE, xNorm = 0.76f, yNorm = 0.23f),
                FarmDecoration(id = "dec_tree2", kind = DecorationKind.TREE, xNorm = 0.86f, yNorm = 0.30f),
                FarmDecoration(id = "dec_tree3", kind = DecorationKind.TREE, xNorm = 0.12f, yNorm = 0.36f),
                FarmDecoration(id = "dec_tree4", kind = DecorationKind.TREE, xNorm = 0.84f, yNorm = 0.76f),
                // Flower & Berry garden patch
                FarmDecoration(id = "dec_flower1", kind = DecorationKind.FLOWER, xNorm = 0.56f, yNorm = 0.64f, plantedAtMs = System.currentTimeMillis() - 25_000L),
                FarmDecoration(id = "dec_flower2", kind = DecorationKind.FLOWER, xNorm = 0.64f, yNorm = 0.64f, plantedAtMs = System.currentTimeMillis() - 25_000L),
                FarmDecoration(id = "dec_berry1", kind = DecorationKind.BERRY, xNorm = 0.72f, yNorm = 0.64f, plantedAtMs = System.currentTimeMillis() - 25_000L),
                FarmDecoration(id = "dec_berry2", kind = DecorationKind.BERRY, xNorm = 0.60f, yNorm = 0.74f, plantedAtMs = System.currentTimeMillis() - 25_000L),
                FarmDecoration(id = "dec_berry3", kind = DecorationKind.BERRY, xNorm = 0.70f, yNorm = 0.74f, plantedAtMs = System.currentTimeMillis() - 12_000L),
            )

            fun fromJsonString(raw: String?): GameState {
                if (raw.isNullOrBlank()) return GameState()
                return try {
                    val o = JSONObject(raw)
                    val petsArr = o.optJSONArray("pets")
                    val petsList = mutableListOf<OwnedPet>()
                    if (petsArr != null) {
                        for (i in 0 until petsArr.length()) {
                            petsList += OwnedPet.fromJson(petsArr.getJSONObject(i))
                        }
                    }
                    val decArr = o.optJSONArray("decorations")
                    val decList = mutableListOf<FarmDecoration>()
                    if (decArr != null) {
                        for (i in 0 until decArr.length()) {
                            decList += FarmDecoration.fromJson(decArr.getJSONObject(i))
                        }
                    }
                    val gymArr = o.optJSONArray("defeatedGyms")
                    val gyms = mutableSetOf<String>()
                    if (gymArr != null) {
                        for (i in 0 until gymArr.length()) {
                            gyms += gymArr.getString(i)
                        }
                    }
                    val invObj = o.optJSONObject("inventory")
                    val inv = mutableMapOf<String, Int>()
                    if (invObj != null) {
                        val keys = invObj.keys()
                        while (keys.hasNext()) {
                            val k = keys.next()
                            inv[k] = invObj.optInt(k, 0).coerceAtLeast(0)
                        }
                    } else {
                        inv.putAll(defaultInventory())
                    }
                    GameState(
                        money = o.optInt("money", 5000).coerceAtLeast(0),
                        raidStars = o.optInt("raidStars", 0).coerceAtLeast(0),
                        defenseMedals = o.optInt("defenseMedals", 0).coerceAtLeast(0),
                        arenaWinStreak = o.optInt("arenaWinStreak", 0).coerceAtLeast(0),
                        dailyStreak = o.optInt("dailyStreak", 1).coerceAtLeast(1),
                        lastDailyClaimEpochDay = o.optLong("lastDailyClaimEpochDay", -1L),
                        dayNightEnabled = o.optBoolean("dayNightEnabled", true),
                        autoHarvestEnabled = o.optBoolean("autoHarvestEnabled", true),
                        arenaSpeed2x = o.optBoolean("arenaSpeed2x", false),
                        pets = if (petsList.isEmpty()) defaultPets() else petsList,
                        decorations = decList,
                        defeatedGyms = gyms,
                        inventory = inv,
                    )
                } catch (_: Exception) {
                    GameState()
                }
            }
        }
    }

    val evolutionMap: Map<String, Pair<String, Int>> = mapOf(
        "pichu" to ("Pikachu" to 5),
        "pikachu" to ("Raichu" to 12),
        "bulbasaur" to ("Ivysaur" to 8),
        "ivysaur" to ("Venusaur" to 16),
        "charmander" to ("Charmeleon" to 8),
        "charmeleon" to ("Charizard" to 16),
        "squirtle" to ("Wartortle" to 8),
        "wartortle" to ("Blastoise" to 16),
        "eevee" to ("Sylveon" to 10),
        "chikorita" to ("Bayleef" to 8),
        "bayleef" to ("Meganium" to 16),
        "cyndaquil" to ("Quilava" to 8),
        "quilava" to ("Typhlosion" to 16),
        "totodile" to ("Croconaw" to 8),
        "croconaw" to ("Feraligatr" to 16),
        "treecko" to ("Grovyle" to 8),
        "grovyle" to ("Sceptile" to 16),
        "torchic" to ("Combusken" to 8),
        "combusken" to ("Blaziken" to 16),
        "mudkip" to ("Marshtomp" to 8),
        "marshtomp" to ("Swampert" to 16),
        "turtwig" to ("Grotle" to 8),
        "grotle" to ("Torterra" to 16),
        "chimchar" to ("Monferno" to 8),
        "monferno" to ("Infernape" to 16),
        "piplup" to ("Prinplup" to 8),
        "prinplup" to ("Empoleon" to 16),
        "shinx" to ("Luxio" to 8),
        "luxio" to ("Luxray" to 15),
        "riolu" to ("Lucario" to 12),
        "gastly" to ("Haunter" to 9),
        "haunter" to ("Gengar" to 16),
        "zorua" to ("Zoroark" to 12),
        "togepi" to ("Togetic" to 8),
        "togetic" to ("Togekiss" to 15),
        "snivy" to ("Servine" to 8),
        "servine" to ("Serperior" to 16),
        "tepig" to ("Pignite" to 8),
        "pignite" to ("Emboar" to 16),
        "oshawott" to ("Dewott" to 8),
        "dewott" to ("Samurott" to 16),
        "chespin" to ("Quilladin" to 8),
        "quilladin" to ("Chesnaught" to 16),
    )

    val catalog: List<CatalogSpecies> = listOf(
        CatalogSpecies("Pikachu", 50, 600, "Gen 1"),
        CatalogSpecies("Charmander", 48, 550, "Gen 1"),
        CatalogSpecies("Squirtle", 48, 550, "Gen 1"),
        CatalogSpecies("Bulbasaur", 48, 550, "Gen 1"),
        CatalogSpecies("Eevee", 46, 700, "Gen 1"),
        CatalogSpecies("Gastly", 52, 850, "Gen 1"),
        CatalogSpecies("Cyndaquil", 50, 750, "Gen 2"),
        CatalogSpecies("Totodile", 50, 750, "Gen 2"),
        CatalogSpecies("Chikorita", 48, 700, "Gen 2"),
        CatalogSpecies("Togepi", 44, 650, "Gen 2"),
        CatalogSpecies("Umbreon", 68, 1500, "Gen 2"),
        CatalogSpecies("Espeon", 68, 1500, "Gen 2"),
        CatalogSpecies("Torchic", 52, 800, "Gen 3"),
        CatalogSpecies("Mudkip", 52, 800, "Gen 3"),
        CatalogSpecies("Treecko", 52, 800, "Gen 3"),
        CatalogSpecies("Riolu", 56, 1100, "Gen 4"),
        CatalogSpecies("Lucario", 78, 2200, "Gen 4"),
        CatalogSpecies("Shinx", 50, 800, "Gen 4"),
        CatalogSpecies("Piplup", 50, 800, "Gen 4"),
        CatalogSpecies("Chimchar", 52, 800, "Gen 4"),
        CatalogSpecies("Turtwig", 50, 800, "Gen 4"),
        CatalogSpecies("Glaceon", 70, 1600, "Gen 4"),
        CatalogSpecies("Leafeon", 70, 1600, "Gen 4"),
        CatalogSpecies("Zorua", 58, 1200, "Gen 5"),
        CatalogSpecies("Snivy", 50, 850, "Gen 5"),
        CatalogSpecies("Oshawott", 50, 850, "Gen 5"),
        CatalogSpecies("Tepig", 52, 850, "Gen 5"),
        CatalogSpecies("Sylveon", 74, 1800, "Gen 6"),
        CatalogSpecies("Charizard", 85, 2800, "Gen 1"),
        CatalogSpecies("Blastoise", 84, 2700, "Gen 1"),
        CatalogSpecies("Venusaur", 84, 2700, "Gen 1"),
        CatalogSpecies("Gengar", 82, 2500, "Gen 1"),
    )

    val gyms: List<GymLeader> = listOf(
        GymLeader("gym_pewter", "Brock", "Pewter Gym", "Boulder Badge", "Turtwig", 6, 46, 650),
        GymLeader("gym_cerulean", "Misty", "Cerulean Gym", "Cascade Badge", "Squirtle", 8, 54, 800),
        GymLeader("gym_vermilion", "Lt. Surge", "Vermilion Gym", "Thunder Badge", "Raichu", 11, 66, 1000),
        GymLeader("gym_celadon", "Erika", "Celadon Gym", "Rainbow Badge", "Leafeon", 13, 74, 1250),
        GymLeader("gym_saffron", "Sabrina", "Saffron Gym", "Marsh Badge", "Espeon", 15, 82, 1500),
        GymLeader("gym_indigo", "Lance", "Indigo League", "Champion Badge", "Charizard", 18, 96, 2200),
    )
}
