package com.wpipe.wpokemon

import com.wpipe.wpokemon.domain.GameModels
import org.junit.Assert.*
import org.junit.Test

/**
 * Unit tests for persistent farm state, pet leveling & evolution, crop growth stages,
 * Pokédex catalog, and Gym leader definitions.
 */
class GameModelsTest {

    /**
     * Verifies that granting XP levels up a Pokémon, boosts power, and unlocks evolution
     * once the species' required level threshold is reached.
     */
    @Test
    fun petLevelsUpAndEvolvesCorrectly() {
        val charmander = GameModels.OwnedPet(name = "Char", specie = "Charmander", level = 7, xp = 160, power = 48)
        val (leveled, didLevelUp) = charmander.withAddedXp(30)
        assertTrue(didLevelUp)
        assertEquals(8, leveled.level)
        assertTrue(leveled.canEvolve())
        val evolved = leveled.evolved()
        assertEquals("Charmeleon", evolved.specie)
        assertEquals("Char", evolved.name)
        assertTrue(evolved.power > leveled.power)
    }

    /**
     * Verifies that crop decorations progress from sprout (0) to growing (1) to mature (2)
     * and report readiness to harvest.
     */
    @Test
    fun cropDecorationGrowthStagesProgressOverTime() {
        val now = 1_000_000L
        val berry = GameModels.FarmDecoration(kind = GameModels.DecorationKind.BERRY, xNorm = 0.5f, yNorm = 0.5f, plantedAtMs = now)
        assertEquals(0, berry.growthStage(now + 1_000L))
        assertFalse(berry.isReadyToHarvest(now + 1_000L))
        assertEquals(1, berry.growthStage(now + 10_000L))
        assertEquals(2, berry.growthStage(now + 25_000L))
        assertTrue(berry.isReadyToHarvest(now + 25_000L))
    }

    /**
     * Verifies that GameState serializes to JSON and deserializes without losing pets,
     * decorations, coins, gym badges, or user settings.
     */
    @Test
    fun gameStateJsonRoundTripPreservesAllData() {
        val original = GameModels.GameState(
            money = 7250,
            raidStars = 4,
            arenaWinStreak = 3,
            dayNightEnabled = false,
            autoHarvestEnabled = true,
            arenaSpeed2x = true,
            defeatedGyms = setOf("gym_pewter", "gym_cerulean"),
        )
        val restored = GameModels.GameState.fromJsonString(original.toJsonString())
        assertEquals(7250, restored.money)
        assertEquals(4, restored.raidStars)
        assertEquals(3, restored.arenaWinStreak)
        assertFalse(restored.dayNightEnabled)
        assertTrue(restored.arenaSpeed2x)
        assertEquals(setOf("gym_pewter", "gym_cerulean"), restored.defeatedGyms)
        assertEquals(original.pets.size, restored.pets.size)
        assertEquals(original.decorations.size, restored.decorations.size)
    }

    /**
     * Verifies that catalog and gym pools are populated and non-empty.
     */
    @Test
    fun catalogAndGymsArePopulated() {
        assertTrue(GameModels.catalog.size >= 25)
        assertEquals(6, GameModels.gyms.size)
    }

    /**
     * Verifies held items: Everstone blocks evolution, Power Bracer adds +12 power,
     * and Lucky Egg boosts XP gain by 50%.
     */
    @Test
    fun heldItemsApplyCombatAndEvolutionRules() {
        val blocked = GameModels.OwnedPet(
            name = "Pika",
            specie = "Pikachu",
            level = 15,
            power = 50,
            heldItem = GameModels.ItemKind.EVERSTONE.id,
        )
        assertFalse(blocked.canEvolve())
        assertEquals("Pikachu", blocked.evolved().specie)

        val braced = blocked.copy(heldItem = GameModels.ItemKind.POWER_BRACER.id)
        assertEquals(62, braced.effectivePower())

        val lucky = blocked.copy(level = 5, xp = 0, heldItem = GameModels.ItemKind.LUCKY_EGG.id)
        val (gained, _) = lucky.withAddedXp(20)
        assertEquals(30, gained.xp)
    }
}
