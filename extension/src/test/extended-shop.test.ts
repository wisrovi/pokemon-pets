import { describe, expect, it } from 'vitest';
import {
    buildUnlockedExtrasList,
    executeGoldToSpriteCoinExchange,
    getGoldExchangeQuote,
    resolveExtendedUnlockOrSummon,
    sortExtendedCatalogByRarity,
    type ExtendedSpeciesEntry,
} from '../extended-shop';

const SAMPLE_CATALOG: ExtendedSpeciesEntry[] = [
    {
        id: 54,
        name: 'Psyduck',
        generation: 1,
        rarityTier: 'uncommon',
        spriteCoinCost: 20,
        types: ['water'],
        forms: [{ id: 54, pmdId: '0054', name: 'Psyduck', sprite: 'psyduck', spriteSize: 32, candyCost: 0 }],
    },
    {
        id: 384,
        name: 'Rayquaza',
        generation: 3,
        rarityTier: 'legendary',
        spriteCoinCost: 80,
        types: ['dragon', 'flying'],
        forms: [{ id: 384, pmdId: '0384', name: 'Rayquaza', sprite: 'rayquaza', spriteSize: 48, candyCost: 0 }],
    },
];

describe('extended-shop', () => {
    /**
     * Validates that unlocking a new extended species deducts the exact Sprite Coin cost,
     * marks newlyUnlocked=true, and returns a normalized Pet ready for loadPet()/spawn_pet.
     */
    it('deducts Sprite Coins and builds a normalized Pet when unlocking a new species', () => {
        const res = resolveExtendedUnlockOrSummon({
            catalog: SAMPLE_CATALOG,
            specieName: 'Psyduck',
            currentSpriteCoins: 501,
            unlockedSpecies: [],
            currentPetCount: 6,
            maxPokemon: 20,
        });

        expect(res.ok).toBe(true);
        expect(res.newlyUnlocked).toBe(true);
        expect(res.spentCoins).toBe(20);
        expect(res.newSpriteCoins).toBe(481);
        expect(res.pet?.specie).toBe('Psyduck');
        expect(res.pet?.sprite).toBe('psyduck');
        expect(res.pet?.spriteSize).toBe(32);
        expect(res.pet?.color).toBe('generation 1');
        expect(res.pet?.hp).toBeGreaterThan(0);
        expect(res.pet?.stamina).toBeGreaterThan(0);

        const legRes = resolveExtendedUnlockOrSummon({
            catalog: SAMPLE_CATALOG,
            specieName: 'Rayquaza',
            currentSpriteCoins: 200,
            unlockedSpecies: [],
            currentPetCount: 6,
            maxPokemon: 20,
        });
        expect(legRes.ok).toBe(true);
        expect(legRes.pet?.spriteSize).toBe(48);
    });

    /**
     * Validates that summoning an already-unlocked species from Extras or Visual Shop
     * costs 0 Sprite Coins, respects custom names, and does not double-charge.
     */
    it('summons an already-unlocked species for free with custom name support', () => {
        const res = resolveExtendedUnlockOrSummon({
            catalog: SAMPLE_CATALOG,
            specieName: 'psyduck',
            customName: 'Quackers',
            currentSpriteCoins: 10,
            unlockedSpecies: ['Psyduck'],
            currentPetCount: 6,
            maxPokemon: 20,
        });

        expect(res.ok).toBe(true);
        expect(res.newlyUnlocked).toBe(false);
        expect(res.spentCoins).toBe(0);
        expect(res.newSpriteCoins).toBe(10);
        expect(res.pet?.name).toBe('Quackers');
        expect(res.pet?.specie).toBe('Psyduck');
    });

    /**
     * Validates that insufficient Sprite Coins and full gardens block unlocking/summoning
     * cleanly without modifying the coin balance.
     */
    it('rejects unlock when Sprite Coins are insufficient or garden is at maxPokemon', () => {
        const poor = resolveExtendedUnlockOrSummon({
            catalog: SAMPLE_CATALOG,
            specieName: 'Rayquaza',
            currentSpriteCoins: 50,
            unlockedSpecies: [],
            currentPetCount: 3,
            maxPokemon: 6,
        });
        expect(poor.ok).toBe(false);
        expect(poor.reason).toBe('insufficient_coins');
        expect(poor.newSpriteCoins).toBe(50);

        const full = resolveExtendedUnlockOrSummon({
            catalog: SAMPLE_CATALOG,
            specieName: 'Psyduck',
            currentSpriteCoins: 500,
            unlockedSpecies: ['Psyduck'],
            currentPetCount: 6,
            maxPokemon: 6,
        });
        expect(full.ok).toBe(false);
        expect(full.reason).toBe('garden_full');
    });

    /**
     * Validates that buildUnlockedExtrasList filters the extended catalog to only
     * species present in save.unlockedExtendedSpecies (case-insensitively).
     */
    it('builds the Extras list from unlockedExtendedSpecies case-insensitively', () => {
        const extras = buildUnlockedExtrasList(SAMPLE_CATALOG, ['psyduck']);
        expect(extras.map(e => e.name)).toEqual(['Psyduck']);
    });

    /**
     * Validates that sortExtendedCatalogByRarity orders entries common -> uncommon -> rare -> legendary.
     */
    it('sorts extended catalog by rarity tier ascending then id', () => {
        const mixed: ExtendedSpeciesEntry[] = [
            { ...SAMPLE_CATALOG[1], id: 384, name: 'Rayquaza', rarityTier: 'legendary', spriteCoinCost: 80 },
            { ...SAMPLE_CATALOG[0], id: 10, name: 'Caterpie', rarityTier: 'rare', spriteCoinCost: 40 },
            { ...SAMPLE_CATALOG[0], id: 19, name: 'Rattata', rarityTier: 'common', spriteCoinCost: 10 },
            { ...SAMPLE_CATALOG[0], id: 21, name: 'Spearow', rarityTier: 'uncommon', spriteCoinCost: 20 },
        ];
        const sorted = sortExtendedCatalogByRarity(mixed);
        expect(sorted.map(s => s.rarityTier)).toEqual(['common', 'uncommon', 'rare', 'legendary']);
    });

    /**
     * Validates the tiered Gold -> Sprite Coin exchange (10K/25K/50K/100K/150K),
     * 80% newcomer discount on the first 3 lifetime purchases, 5/day cap, and daily reset.
     */
    it('enforces tiered Gold -> Sprite Coin prices, 80% newcomer discount (first 3), and 5/day limit', () => {
        const today = '2026-12-29';
        let gold = 500_000;
        let coins = 0;
        let state: { date: string; dailyCount: number; lifetimeCount: number } | undefined;

        // First 3 lifetime purchases get 80% off: 2,000 / 5,000 / 10,000
        const expectedPrices = [2_000, 5_000, 10_000, 100_000, 150_000];
        for (let i = 0; i < 5; i++) {
            const res = executeGoldToSpriteCoinExchange({
                currentGold: gold,
                currentSpriteCoins: coins,
                state,
                todayKey: today,
            });
            expect(res.ok).toBe(true);
            expect(res.spentGold).toBe(expectedPrices[i]);
            gold = res.newGold;
            coins = res.newSpriteCoins;
            state = res.nextState;
        }
        expect(coins).toBe(5);
        expect(state?.lifetimeCount).toBe(5);

        // 6th purchase same day is blocked
        const blocked = executeGoldToSpriteCoinExchange({
            currentGold: gold,
            currentSpriteCoins: coins,
            state,
            todayKey: today,
        });
        expect(blocked.ok).toBe(false);
        expect(blocked.reason).toBe('daily_limit');

        // Next day resets dailyCount to 0, but lifetimeCount >= 3 -> full 10,000G price
        const nextQuote = getGoldExchangeQuote(state, '2026-12-30');
        expect(nextQuote.dailyCount).toBe(0);
        expect(nextQuote.discountRemaining).toBe(0);
        expect(nextQuote.finalPrice).toBe(10_000);
    });
});
