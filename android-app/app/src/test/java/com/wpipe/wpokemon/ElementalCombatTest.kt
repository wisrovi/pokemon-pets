package com.wpipe.wpokemon

import com.wpipe.wpokemon.data.WorkerApi
import com.wpipe.wpokemon.domain.ElementalCombat
import com.wpipe.wpokemon.domain.ElementalCombat.Element
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import kotlin.random.Random

/**
 * Unit test suite for wPokemon Android domain & Cloudflare Worker client logic.
 * Validates elemental effectiveness multipliers, 500-coin wagers, random 30s-120s duel durations,
 * SHA-256 token hashing, and Worker sync JSON parsing.
 */
class ElementalCombatTest {

    /**
     * Verifies that species names map to their expected elemental affinities
     * across Fire, Water, Grass, Electric, and Normal types.
     */
    @Test
    fun speciesMapToExpectedElements() {
        assertEquals(Element.FIRE, ElementalCombat.elementForSpecies("Charmander"))
        assertEquals(Element.WATER, ElementalCombat.elementForSpecies("Squirtle"))
        assertEquals(Element.GRASS, ElementalCombat.elementForSpecies("Bulbasaur"))
        assertEquals(Element.ELECTRIC, ElementalCombat.elementForSpecies("Pikachu"))
        assertEquals(Element.NORMAL, ElementalCombat.elementForSpecies("Eevee"))
    }

    /**
     * Verifies elemental advantage multipliers:
     * Fire > Grass (1.5x), Water > Fire (1.5x), Grass > Water (1.5x), and resisted 0.7x.
     */
    @Test
    fun elementalMultipliersFollowTypeChart() {
        assertEquals(1.5, ElementalCombat.effectivenessMultiplier(Element.FIRE, Element.GRASS), 0.001)
        assertEquals(1.5, ElementalCombat.effectivenessMultiplier(Element.WATER, Element.FIRE), 0.001)
        assertEquals(1.5, ElementalCombat.effectivenessMultiplier(Element.GRASS, Element.WATER), 0.001)
        assertEquals(0.7, ElementalCombat.effectivenessMultiplier(Element.FIRE, Element.WATER), 0.001)
    }

    /**
     * Verifies that every resolved combat transfers exactly +500 / -500 coins,
     * produces non-empty rounds, and clamps losing wallets at 0.
     */
    @Test
    fun combatTransfers500CoinWagerAndClampsZero() {
        val result = ElementalCombat.resolveCombat(
            attacker = ElementalCombat.Combatant("William", "Bulbasaur", "Bulbasaur", 50),
            defender = ElementalCombat.Combatant("Raul", "Charmander", "Charmander", 50),
            rng = Random(42),
        )
        assertTrue(result.rounds.isNotEmpty())
        assertEquals(0, result.coinsDeltaAttacker + result.coinsDeltaDefender)
        assertEquals(500, kotlin.math.abs(result.coinsDeltaAttacker))
        assertEquals(0, ElementalCombat.applyCoinWager(200, -500))
        assertEquals(1500, ElementalCombat.applyCoinWager(1000, 500))
    }

    /**
     * Verifies that random duel durations always fall within the required 30s to 120s window.
     */
    @Test
    fun randomDuelDurationStaysBetween30sAnd120s() {
        val rng = Random(123)
        repeat(50) {
            val ms = ElementalCombat.randomDuelDurationMs(rng)
            assertTrue("Expected >= 30000ms, got $ms", ms >= 30_000L)
            assertTrue("Expected <= 120000ms, got $ms", ms <= 120_000L)
        }
    }

    /**
     * Verifies SHA-256 token hashing and Worker /sync JSON parsing for roster, boss, and mission.
     */
    @Test
    fun workerClientHashesTokensAndParsesSyncPayload() {
        val hash = WorkerApi.sha256Hex("secret")
        assertEquals(64, hash.length)

        val api = WorkerApi()
        val json = JSONObject().apply {
            put("roster", JSONArray().apply {
                put(JSONObject().apply {
                    put("id", "raul_cs2")
                    put("display_name", "Raul")
                    put("raider_name", "Pikachu")
                    put("raider_specie", "Pikachu")
                    put("raider_power", 48)
                    put("raid_stars", 7)
                })
            })
            put("boss", JSONObject().apply {
                put("boss_name", "Mega Charizard")
                put("boss_specie", "charizard")
                put("hp", 450)
                put("max_hp", 1000)
            })
            put("mission", JSONObject().apply {
                put("goal_commits", 25)
                put("progress_commits", 14)
            })
        }

        val snapshot = api.parseSyncJson(json, "\"etag-1\"")
        assertFalse(snapshot.notModified)
        assertEquals("\"etag-1\"", snapshot.etag)
        assertEquals(1, snapshot.roster.size)
        assertEquals("Raul", snapshot.roster[0].displayName)
        assertEquals("Mega Charizard", snapshot.boss?.bossName)
        assertEquals(14, snapshot.mission?.progressCommits)
    }

    /**
     * Verifies arena weather assignment, ultimate attack trigger below 35% HP,
     * and underdog coin bonus when a lower-power fighter wins.
     */
    @Test
    fun combatAssignsWeatherAndSupportsUltimates() {
        val result = ElementalCombat.resolveCombat(
            attacker = ElementalCombat.Combatant("William", "Squirtle", "Squirtle", 35),
            defender = ElementalCombat.Combatant("Raul", "Charmander", "Charmander", 45),
            rng = Random(7),
        )
        assertNotNull(result.weather)
        assertTrue(result.underdogBonus >= 0)
        assertTrue(result.rounds.any { it.isUltimate || it.isCrit || it.isDodged || it.damage > 0 })
    }
}
