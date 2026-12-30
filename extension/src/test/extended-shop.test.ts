import { describe, expect, it } from 'vitest';
import {
    applyPatronCashback,
    buildUnlockedExtrasList,
    buyAutoHarvestPack,
    buyCosmeticAura,
    claimGoldenPrestige,
    executeGoldToSpriteCoinExchange,
    getGoldExchangeQuote,
    openMysteryCapsule,
    resolveExtendedUnlockOrSummon,
    sortExtendedCatalogByRarity,
    type ExtendedSpeciesEntry,
} from '../extended-shop';
import { Save } from '../models';

const SAMPLE_CATALOG: ExtendedSpeciesEntry[] = [
    {
        id: 54,
        name: 'Psyduck',
        generation: 1,
        rarityTier: 'uncommon',
        spriteCoinCost: 50,
        types: ['water'],
        forms: [{ id: 54, pmdId: '0054', name: 'Psyduck', sprite: 'psyduck', spriteSize: 32, candyCost: 0 }],
    },
    {
        id: 384,
        name: 'Rayquaza',
        generation: 3,
        rarityTier: 'legendary',
        spriteCoinCost: 200,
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
        expect(res.spentCoins).toBe(50);
        expect(res.newSpriteCoins).toBe(451);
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
            { ...SAMPLE_CATALOG[1], id: 384, name: 'Rayquaza', rarityTier: 'legendary', spriteCoinCost: 200 },
            { ...SAMPLE_CATALOG[0], id: 10, name: 'Caterpie', rarityTier: 'rare', spriteCoinCost: 100 },
            { ...SAMPLE_CATALOG[0], id: 19, name: 'Rattata', rarityTier: 'common', spriteCoinCost: 25 },
            { ...SAMPLE_CATALOG[0], id: 21, name: 'Spearow', rarityTier: 'uncommon', spriteCoinCost: 50 },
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

    it('awards +1 Sprite Coin per 75,000 G spent via Patron Cashback and supports Mystery Capsules, Prestige, QoL & Auras', () => {
        const save = new Save();
        save.money = 700_000;
        save.pets = [{ name: 'Pikachu', specie: 'pikachu', color: 'yellow' }];

        const cb1 = applyPatronCashback(save, 50_000);
        expect(cb1.coinsAwarded).toBe(0);
        expect(cb1.newCashbackGoldSpent).toBe(50_000);

        const cb2 = applyPatronCashback(save, 30_000);
        expect(cb2.coinsAwarded).toBe(1);
        expect(cb2.newCashbackGoldSpent).toBe(5_000);
        expect(save.spriteCoins).toBe(1);

        const cap = openMysteryCapsule(save, 'normal', 5, () => 0.1);
        expect(cap.ok).toBe(true);
        expect(cap.spentGold).toBe(25_000);
        expect(cap.rewards.length).toBe(5);

        const qol = buyAutoHarvestPack(save);
        expect(qol.ok).toBe(true);
        expect(qol.charges).toBe(100);

        const aura = buyCosmeticAura(save, 0, 'starlight');
        expect(aura.ok).toBe(true);
        expect(save.pets[0].aura).toBe('starlight');

        const prestige = claimGoldenPrestige(save, () => 0.2);
        expect(prestige.ok).toBe(true);
        expect(prestige.prestigeLevel).toBe(1);
        expect(prestige.spriteCoinsAwarded).toBe(15);
        expect(prestige.egg?.isShiny).toBe(true);
    });
});
