import type { RarityTier } from './arena-charge';
import { getMaxHp, getMaxStamina, type GoldExchangeState, type Pet } from './models';

export interface ExtendedFormEntry {
    id: number;
    pmdId: string;
    name: string;
    sprite: string;
    spriteSize: 32 | 48;
    candyCost: number;
}

export interface ExtendedSpeciesEntry {
    id: number;
    name: string;
    generation: number;
    rarityTier: RarityTier;
    spriteCoinCost: number;
    types: string[];
    forms: ExtendedFormEntry[];
}

export interface UnlockExtendedResult {
    ok: boolean;
    reason?: 'not_found' | 'garden_full' | 'insufficient_coins';
    spentCoins: number;
    newlyUnlocked: boolean;
    newSpriteCoins: number;
    species?: ExtendedSpeciesEntry;
    baseForm?: ExtendedFormEntry;
    pet?: Pet;
}

const RARITY_ORDER: Record<RarityTier, number> = {
    base: 0,
    common: 1,
    uncommon: 2,
    rare: 3,
    legendary: 4,
};

/**
 * Sorts extended Pokédex entries by rarity tier (common -> uncommon -> rare -> legendary),
 * then by Pokédex ID ascending.
 */
export function sortExtendedCatalogByRarity(catalog: ExtendedSpeciesEntry[]): ExtendedSpeciesEntry[] {
    return [...catalog].sort((a, b) => {
        const ra = RARITY_ORDER[a.rarityTier] ?? 99;
        const rb = RARITY_ORDER[b.rarityTier] ?? 99;
        if (ra !== rb) { return ra - rb; }
        return (a.id ?? 0) - (b.id ?? 0);
    });
}

/**
 * Returns the catalog entries whose species are already unlocked in the player's save.
 */
export function buildUnlockedExtrasList(
    catalog: ExtendedSpeciesEntry[],
    unlockedNames: string[],
): ExtendedSpeciesEntry[] {
    const unlockedSet = new Set(unlockedNames.map(n => n.toLowerCase()));
    return catalog.filter(sp => unlockedSet.has(sp.name.toLowerCase()));
}

/**
 * Resolves unlocking and/or summoning an extended Pokédex species without double-charging
 * already-unlocked species or exceeding `maxPokemon`.
 */
export function resolveExtendedUnlockOrSummon(params: {
    catalog: ExtendedSpeciesEntry[];
    specieName: string;
    customName?: string;
    currentSpriteCoins: number;
    unlockedSpecies: string[];
    currentPetCount: number;
    maxPokemon: number;
}): UnlockExtendedResult {
    const coins = Math.max(0, Math.floor(params.currentSpriteCoins));
    const species = params.catalog.find(
        s => s.name.toLowerCase() === params.specieName.trim().toLowerCase(),
    );
    if (!species || !Array.isArray(species.forms) || species.forms.length === 0) {
        return {
            ok: false,
            reason: 'not_found',
            spentCoins: 0,
            newlyUnlocked: false,
            newSpriteCoins: coins,
        };
    }
    if (params.currentPetCount >= params.maxPokemon) {
        return {
            ok: false,
            reason: 'garden_full',
            spentCoins: 0,
            newlyUnlocked: false,
            newSpriteCoins: coins,
            species,
        };
    }

    const alreadyUnlocked = params.unlockedSpecies.some(
        n => n.toLowerCase() === species.name.toLowerCase(),
    );
    const cost = Math.max(0, Math.floor(species.spriteCoinCost));
    if (!alreadyUnlocked && coins < cost) {
        return {
            ok: false,
            reason: 'insufficient_coins',
            spentCoins: 0,
            newlyUnlocked: false,
            newSpriteCoins: coins,
            species,
        };
    }

    const spentCoins = alreadyUnlocked ? 0 : cost;
    const newSpriteCoins = coins - spentCoins;
    const baseForm = species.forms[0];
    const cleanCustomName = typeof params.customName === 'string' ? params.customName.trim() : '';
    const generationLabel = `generation ${species.generation}`;
    const resolvedSpriteSize: 32 | 48 = (species.rarityTier === 'legendary' || baseForm.spriteSize === 48) ? 48 : 32;

    const pet: Pet = {
        name: cleanCustomName.length > 0 ? cleanCustomName.slice(0, 20) : baseForm.name,
        specie: species.name,
        color: generationLabel,
        form: baseForm.name,
        sprite: baseForm.sprite,
        spriteSize: resolvedSpriteSize,
        candyFed: 0,
        level: 1,
        xp: 0,
        friendship: 50,
        nature: 'Curious',
        isShiny: false,
    };
    pet.hp = getMaxHp(pet);
    pet.stamina = getMaxStamina(pet);

    return {
        ok: true,
        spentCoins,
        newlyUnlocked: !alreadyUnlocked,
        newSpriteCoins,
        species,
        baseForm,
        pet,
    };
}

export const GOLD_EXCHANGE_PRICES = [10_000, 25_000, 50_000, 100_000, 150_000] as const;
export const GOLD_EXCHANGE_DAILY_LIMIT = GOLD_EXCHANGE_PRICES.length;
export const GOLD_EXCHANGE_NEWCOMER_DISCOUNT_LIMIT = 3;
export const GOLD_EXCHANGE_NEWCOMER_RATE = 0.2; // 80% discount on first 3 lifetime purchases

export interface GoldExchangeQuote {
    dailyCount: number;
    dailyLimit: number;
    lifetimeCount: number;
    discountRemaining: number;
    basePrice: number;
    finalPrice: number;
    limitReached: boolean;
}

/**
 * Computes the next Gold -> 1 Sprite Coin exchange price for today.
 * Applies an 80% newcomer discount on the player's first 3 lifetime purchases.
 */
export function getGoldExchangeQuote(
    state: GoldExchangeState | undefined,
    todayKey: string,
): GoldExchangeQuote {
    const sameDay = state?.date === todayKey;
    const dailyCount = sameDay ? Math.max(0, Math.min(GOLD_EXCHANGE_DAILY_LIMIT, Math.floor(state?.dailyCount ?? 0))) : 0;
    const lifetimeCount = Math.max(0, Math.floor(state?.lifetimeCount ?? 0));
    const limitReached = dailyCount >= GOLD_EXCHANGE_DAILY_LIMIT;
    const basePrice = limitReached ? GOLD_EXCHANGE_PRICES[GOLD_EXCHANGE_DAILY_LIMIT - 1] : GOLD_EXCHANGE_PRICES[dailyCount];
    const discountRemaining = Math.max(0, GOLD_EXCHANGE_NEWCOMER_DISCOUNT_LIMIT - lifetimeCount);
    const finalPrice = discountRemaining > 0
        ? Math.max(1, Math.round(basePrice * GOLD_EXCHANGE_NEWCOMER_RATE))
        : basePrice;

    return {
        dailyCount,
        dailyLimit: GOLD_EXCHANGE_DAILY_LIMIT,
        lifetimeCount,
        discountRemaining,
        basePrice,
        finalPrice,
        limitReached,
    };
}

/**
 * Executes a Gold -> 1 Sprite Coin exchange if under the daily limit and the player
 * has enough Gold, returning the updated state and new balances.
 */
export function executeGoldToSpriteCoinExchange(params: {
    currentGold: number;
    currentSpriteCoins: number;
    state: GoldExchangeState | undefined;
    todayKey: string;
}): {
    ok: boolean;
    reason?: 'daily_limit' | 'insufficient_gold';
    spentGold: number;
    newGold: number;
    newSpriteCoins: number;
    nextState: GoldExchangeState;
    quote: GoldExchangeQuote;
} {
    const quote = getGoldExchangeQuote(params.state, params.todayKey);
    const safeGold = Math.max(0, Math.floor(params.currentGold));
    const safeCoins = Math.max(0, Math.floor(params.currentSpriteCoins));

    if (quote.limitReached) {
        return {
            ok: false,
            reason: 'daily_limit',
            spentGold: 0,
            newGold: safeGold,
            newSpriteCoins: safeCoins,
            nextState: { date: params.todayKey, dailyCount: quote.dailyCount, lifetimeCount: quote.lifetimeCount },
            quote,
        };
    }
    if (safeGold < quote.finalPrice) {
        return {
            ok: false,
            reason: 'insufficient_gold',
            spentGold: 0,
            newGold: safeGold,
            newSpriteCoins: safeCoins,
            nextState: { date: params.todayKey, dailyCount: quote.dailyCount, lifetimeCount: quote.lifetimeCount },
            quote,
        };
    }

    const nextState: GoldExchangeState = {
        date: params.todayKey,
        dailyCount: quote.dailyCount + 1,
        lifetimeCount: quote.lifetimeCount + 1,
    };
    const nextQuote = getGoldExchangeQuote(nextState, params.todayKey);
    return {
        ok: true,
        spentGold: quote.finalPrice,
        newGold: safeGold - quote.finalPrice,
        newSpriteCoins: safeCoins + 1,
        nextState,
        quote: nextQuote,
    };
}
