package com.wpipe.wpokemon.domain

import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.random.Random

/**
 * Elemental type combat simulator mirroring the VS Code extension's `elemental.ts`.
 * Resolves multi-round elemental battles, 500-coin wagers, XP rewards, and random 30s-120s duel durations.
 */
object ElementalCombat {
    const val RAID_WAGER_COINS = 500

    enum class Element(val id: String, val icon: String, val colorHex: Long) {
        FIRE("fire", "🔥", 0xFFFF6B35),
        WATER("water", "💧", 0xFF3498DB),
        GRASS("grass", "🍃", 0xFF2ECC71),
        ELECTRIC("electric", "⚡", 0xFFF1C40F),
        ICE("ice", "❄", 0xFF74B9FF),
        PSYCHIC("psychic", "🔮", 0xFF9B59B6),
        DRAGON("dragon", "🐉", 0xFF6C5CE7),
        DARK("dark", "🌑", 0xFF34495E),
        FIGHTING("fighting", "🥊", 0xFFD63031),
        NORMAL("normal", "💥", 0xFF95A5A6),
    }

    data class Combatant(
        val owner: String,
        val name: String,
        val specie: String,
        val power: Int,
        val restedBuff: Boolean = false,
    )

    data class CombatRound(
        val actor: String,
        val element: Element,
        val effectiveness: Double,
        val damage: Int,
        val attackerHpPct: Int,
        val defenderHpPct: Int,
    )

    data class CombatResult(
        val defenderWon: Boolean,
        val attackerElement: Element,
        val defenderElement: Element,
        val rounds: List<CombatRound>,
        val attackerXpGain: Int,
        val defenderXpGain: Int,
        val coinsDeltaAttacker: Int,
        val coinsDeltaDefender: Int,
        val durationMs: Long,
        val summary: String,
    )

    /** Resolves primary elemental affinity from a Pokémon species name. */
    fun elementForSpecies(specie: String): Element {
        val s = specie.trim().lowercase()
        return when {
            Regex("(charmander|charmeleon|charizard|vulpix|ninetales|growlithe|arcanine|ponyta|rapidash|cyndaquil|quilava|typhlosion|torchic|combusken|blaziken|chimchar|fennekin|litten)").containsMatchIn(s) -> Element.FIRE
            Regex("(squirtle|wartortle|blastoise|psyduck|poliwag|poliwhirl|magikarp|gyarados|lapras|vaporeon|totodile|croconaw|feraligatr|marill|wooper|mudkip|piplup|froakie)").containsMatchIn(s) -> Element.WATER
            Regex("(bulbasaur|ivysaur|venusaur|oddish|bellsprout|chikorita|bayleef|meganium|treecko|grovyle|sceptile|turtwig|snivy|rowlet|leafeon)").containsMatchIn(s) -> Element.GRASS
            Regex("(pikachu|raichu|pichu|magnemite|voltorb|electabuzz|jolteon|mareep|flaaffy|ampharos|plusle|minun|shinx|luxio|luxray)").containsMatchIn(s) -> Element.ELECTRIC
            Regex("(snorunt|glalie|spheal|sealeo|walrein|glaceon|swinub|piloswine|sneasel|weavile|articuno|dewgong|cloyster)").containsMatchIn(s) -> Element.ICE
            Regex("(abra|kadabra|alakazam|espeon|gardevoir|ralts|kirlia|mewtwo|mew|lugia|celebi|spoink|munna|gothita)").containsMatchIn(s) -> Element.PSYCHIC
            Regex("(dratini|dragonair|dragonite|bagon|shelgon|salamence|gible|gabite|garchomp|axew|deino|goomy)").containsMatchIn(s) -> Element.DRAGON
            Regex("(umbreon|murkrow|honchkrow|houndour|houndoom|absol|sableye|zorua|zoroark|darkrai|poochyena|mightyena|gastly|haunter|gengar)").containsMatchIn(s) -> Element.DARK
            Regex("(machop|machoke|machamp|riolu|lucario|mankey|primeape|hitmonlee|hitmonchan|makuhita|hariyama|meditite)").containsMatchIn(s) -> Element.FIGHTING
            else -> Element.NORMAL
        }
    }

    /** Returns elemental multiplier (1.5x super effective, 0.7x resisted, 1.0x neutral). */
    fun effectivenessMultiplier(atk: Element, def: Element): Double = when (atk) {
        Element.FIRE -> when (def) { Element.GRASS, Element.ICE -> 1.5; Element.WATER, Element.FIRE, Element.DRAGON -> 0.7; else -> 1.0 }
        Element.WATER -> when (def) { Element.FIRE -> 1.5; Element.WATER, Element.GRASS, Element.DRAGON -> 0.7; else -> 1.0 }
        Element.GRASS -> when (def) { Element.WATER -> 1.5; Element.FIRE, Element.GRASS, Element.DRAGON -> 0.7; else -> 1.0 }
        Element.ELECTRIC -> when (def) { Element.WATER -> 1.5; Element.GRASS, Element.ELECTRIC, Element.DRAGON -> 0.7; else -> 1.0 }
        Element.ICE -> when (def) { Element.GRASS, Element.DRAGON -> 1.5; Element.FIRE, Element.WATER, Element.ICE -> 0.7; else -> 1.0 }
        Element.PSYCHIC -> when (def) { Element.FIGHTING -> 1.5; Element.PSYCHIC, Element.DARK -> 0.7; else -> 1.0 }
        Element.DRAGON -> when (def) { Element.DRAGON -> 1.5; else -> 1.0 }
        Element.DARK -> when (def) { Element.PSYCHIC -> 1.5; Element.DARK, Element.FIGHTING -> 0.7; else -> 1.0 }
        Element.FIGHTING -> when (def) { Element.NORMAL, Element.ICE, Element.DARK -> 1.5; Element.PSYCHIC -> 0.7; else -> 1.0 }
        Element.NORMAL -> 1.0
    }

    /** Returns a random duel duration in milliseconds between 30s and 120s. */
    fun randomDuelDurationMs(rng: Random = Random.Default): Long =
        30_000L + rng.nextLong(90_001L)

    /** Resolves an elemental duel with 500-coin wager transfer and XP rewards. */
    fun resolveCombat(
        attacker: Combatant,
        defender: Combatant,
        durationMs: Long = randomDuelDurationMs(),
        rng: Random = Random.Default,
    ): CombatResult {
        val atkEl = elementForSpecies(attacker.specie)
        val defEl = elementForSpecies(defender.specie)
        val atkMult = effectivenessMultiplier(atkEl, defEl)
        val defMult = effectivenessMultiplier(defEl, atkEl)

        val atkEffectivePower = max(10, attacker.power) * atkMult
        val defBasePower = max(10, defender.power) * (if (defender.restedBuff) 1.15 else 1.0)
        val defEffectivePower = defBasePower * defMult

        var atkHp = 100
        var defHp = 100
        val rounds = mutableListOf<CombatRound>()
        var turn = 0

        while (atkHp > 0 && defHp > 0 && turn < 12) {
            val isAtk = turn % 2 == 0
            val variance = 0.85 + rng.nextDouble() * 0.30
            if (isAtk) {
                val dmg = max(8, min(42, ((18.0 * (atkEffectivePower / max(10.0, defBasePower))) * variance).roundToInt()))
                defHp = max(0, defHp - dmg)
                rounds += CombatRound("attacker", atkEl, atkMult, dmg, atkHp, defHp)
            } else {
                val dmg = max(8, min(42, ((18.0 * (defEffectivePower / max(10.0, attacker.power.toDouble()))) * variance).roundToInt()))
                atkHp = max(0, atkHp - dmg)
                rounds += CombatRound("defender", defEl, defMult, dmg, atkHp, defHp)
            }
            turn++
        }

        val defenderWon = atkHp <= 0 || (defHp >= atkHp && defHp > 0)
        val atkCoins = if (defenderWon) -RAID_WAGER_COINS else RAID_WAGER_COINS
        val defCoins = if (defenderWon) RAID_WAGER_COINS else -RAID_WAGER_COINS
        val winnerName = if (defenderWon) defender.name else attacker.name
        val summary = "${attacker.owner}'s ${attacker.name} vs ${defender.owner}'s ${defender.name}: $winnerName won (+${RAID_WAGER_COINS}$)"

        return CombatResult(
            defenderWon = defenderWon,
            attackerElement = atkEl,
            defenderElement = defEl,
            rounds = rounds,
            attackerXpGain = if (defenderWon) 8 else 22,
            defenderXpGain = if (defenderWon) 22 else 10,
            coinsDeltaAttacker = atkCoins,
            coinsDeltaDefender = defCoins,
            durationMs = durationMs,
            summary = summary,
        )
    }

    /** Applies a coin delta while clamping total gold at zero or above. */
    fun applyCoinWager(currentCoins: Int, delta: Int): Int = max(0, currentCoins + delta)
}
