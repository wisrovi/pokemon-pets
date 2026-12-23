export type ElementType =
    | 'normal'
    | 'fire'
    | 'water'
    | 'grass'
    | 'electric'
    | 'ice'
    | 'fighting'
    | 'poison'
    | 'ground'
    | 'flying'
    | 'psychic'
    | 'bug'
    | 'rock'
    | 'ghost'
    | 'dragon'
    | 'dark'
    | 'steel'
    | 'fairy';

const SPECIES_TYPES: Record<string, ElementType[]> = {
    bulbasaur: ['grass', 'poison'], ivysaur: ['grass', 'poison'], venusaur: ['grass', 'poison'],
    charmander: ['fire'], charmeleon: ['fire'], charizard: ['fire', 'flying'],
    squirtle: ['water'], wartortle: ['water'], blastoise: ['water'],
    caterpie: ['bug'], metapod: ['bug'], butterfree: ['bug', 'flying'],
    weedle: ['bug', 'poison'], kakuna: ['bug', 'poison'], beedrill: ['bug', 'poison'],
    pidgey: ['normal', 'flying'], pidgeotto: ['normal', 'flying'], pidgeot: ['normal', 'flying'],
    rattata: ['normal'], raticate: ['normal'],
    pikachu: ['electric'], raichu: ['electric'], pichu: ['electric'],
    sandshrew: ['ground'], sandslash: ['ground'],
    vulpix: ['fire'], ninetales: ['fire'],
    jigglypuff: ['normal', 'fairy'], wigglytuff: ['normal', 'fairy'],
    zubat: ['poison', 'flying'], golbat: ['poison', 'flying'], crobat: ['poison', 'flying'],
    oddish: ['grass', 'poison'], gloom: ['grass', 'poison'], vileplume: ['grass', 'poison'],
    meowth: ['normal'], persian: ['normal'],
    psyduck: ['water'], golduck: ['water'],
    growlithe: ['fire'], arcanine: ['fire'],
    poliwag: ['water'], poliwhirl: ['water'], poliwrath: ['water', 'fighting'],
    abra: ['psychic'], kadabra: ['psychic'], alakazam: ['psychic'],
    machop: ['fighting'], machoke: ['fighting'], machamp: ['fighting'],
    geodude: ['rock', 'ground'], graveler: ['rock', 'ground'], golem: ['rock', 'ground'],
    ponyta: ['fire'], rapidash: ['fire'],
    slowpoke: ['water', 'psychic'], slowbro: ['water', 'psychic'],
    magnemite: ['electric', 'steel'], magneton: ['electric', 'steel'],
    gastly: ['ghost', 'poison'], haunter: ['ghost', 'poison'], gengar: ['ghost', 'poison'],
    onix: ['rock', 'ground'], steelix: ['steel', 'ground'],
    cubone: ['ground'], marowak: ['ground'],
    magikarp: ['water'], gyarados: ['water', 'flying'],
    lapras: ['water', 'ice'],
    eevee: ['normal'], vaporeon: ['water'], jolteon: ['electric'], flareon: ['fire'],
    espeon: ['psychic'], umbreon: ['dark'], leafeon: ['grass'], glaceon: ['ice'], sylveon: ['fairy'],
    snorlax: ['normal'],
    dratini: ['dragon'], dragonair: ['dragon'], dragonite: ['dragon', 'flying'],
    mewtwo: ['psychic'], mew: ['psychic'],
    chikorita: ['grass'], bayleef: ['grass'], meganium: ['grass'],
    cyndaquil: ['fire'], quilava: ['fire'], typhlosion: ['fire'],
    totodile: ['water'], croconaw: ['water'], feraligatr: ['water'],
    togepi: ['fairy'], togetic: ['fairy', 'flying'],
    mareep: ['electric'], flaaffy: ['electric'], ampharos: ['electric'],
    marill: ['water', 'fairy'], azumarill: ['water', 'fairy'],
    treecko: ['grass'], grovyle: ['grass'], sceptile: ['grass'],
    torchic: ['fire'], combusken: ['fire', 'fighting'], blaziken: ['fire', 'fighting'],
    mudkip: ['water'], marshtomp: ['water', 'ground'], swampert: ['water', 'ground'],
    ralts: ['psychic', 'fairy'], kirlia: ['psychic', 'fairy'], gardevoir: ['psychic', 'fairy'],
    riolu: ['fighting'], lucario: ['fighting', 'steel'],
    gible: ['dragon', 'ground'], gabite: ['dragon', 'ground'], garchomp: ['dragon', 'ground'],
    rayquaza: ['dragon', 'flying'],
    froakie: ['water'], frogadier: ['water'], greninja: ['water', 'dark'],
    chespin: ['grass'], quilladin: ['grass'], chesnaught: ['grass', 'fighting'],
    fennekin: ['fire'], braixen: ['fire'], delphox: ['fire', 'psychic'],
    rowlet: ['grass', 'flying'], dartrix: ['grass', 'flying'], decidueye: ['grass', 'ghost'],
    litten: ['fire'], torracat: ['fire'], incineroar: ['fire', 'dark'],
    popplio: ['water'], brionne: ['water'], primarina: ['water', 'fairy'],
    grookey: ['grass'], thwackey: ['grass'], rillaboom: ['grass'],
    scorbunny: ['fire'], raboot: ['fire'], cinderace: ['fire'],
    sobble: ['water'], drizzile: ['water'], inteleon: ['water'],
    zorua: ['dark'], zoroark: ['dark'],
};

const VALID_TYPES = new Set<ElementType>([
    'normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison',
    'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy',
]);

/** Registers elemental types for extended Pokédex species and their evolved forms. */
export function registerExtendedTypes(entries: Array<{ name: string; types: string[]; forms?: Array<{ name: string }> }>): void {
    for (const entry of entries) {
        const cleanTypes = entry.types.filter((t): t is ElementType => VALID_TYPES.has(t as ElementType));
        if (cleanTypes.length === 0) { continue; }
        SPECIES_TYPES[entry.name.toLowerCase()] = cleanTypes;
        for (const f of entry.forms ?? []) {
            SPECIES_TYPES[f.name.toLowerCase()] = cleanTypes;
        }
    }
}

const SUPER_EFFECTIVE: Partial<Record<ElementType, ElementType[]>> = {
    fire: ['grass', 'ice', 'bug', 'steel'],
    water: ['fire', 'ground', 'rock'],
    grass: ['water', 'ground', 'rock'],
    electric: ['water', 'flying'],
    ice: ['grass', 'ground', 'flying', 'dragon'],
    fighting: ['normal', 'ice', 'rock', 'dark', 'steel'],
    poison: ['grass', 'fairy'],
    ground: ['fire', 'electric', 'poison', 'rock', 'steel'],
    flying: ['grass', 'fighting', 'bug'],
    psychic: ['fighting', 'poison'],
    bug: ['grass', 'psychic', 'dark'],
    rock: ['fire', 'ice', 'flying', 'bug'],
    ghost: ['psychic', 'ghost'],
    dragon: ['dragon'],
    dark: ['psychic', 'ghost'],
    steel: ['ice', 'rock', 'fairy'],
    fairy: ['fighting', 'dragon', 'dark'],
};

const NOT_VERY_EFFECTIVE: Partial<Record<ElementType, ElementType[]>> = {
    normal: ['rock', 'steel'],
    fire: ['fire', 'water', 'rock', 'dragon'],
    water: ['water', 'grass', 'dragon'],
    grass: ['fire', 'grass', 'poison', 'flying', 'bug', 'dragon', 'steel'],
    electric: ['grass', 'electric', 'dragon'],
    ice: ['fire', 'water', 'ice', 'steel'],
    fighting: ['poison', 'flying', 'psychic', 'bug', 'fairy'],
    poison: ['poison', 'ground', 'rock', 'ghost'],
    ground: ['grass', 'bug'],
    flying: ['electric', 'rock', 'steel'],
    psychic: ['psychic', 'steel'],
    bug: ['fire', 'fighting', 'poison', 'flying', 'ghost', 'steel', 'fairy'],
    rock: ['fighting', 'ground', 'steel'],
    ghost: ['dark'],
    dragon: ['steel'],
    dark: ['fighting', 'dark', 'fairy'],
    steel: ['fire', 'water', 'electric', 'steel'],
    fairy: ['fire', 'poison', 'steel'],
};

/** Official type immunities scaled to 0.35x so duels always progress cleanly. */
const IMMUNE_EFFECTIVE: Partial<Record<ElementType, ElementType[]>> = {
    normal: ['ghost'],
    electric: ['ground'],
    fighting: ['ghost'],
    poison: ['steel'],
    ground: ['flying'],
    psychic: ['dark'],
    ghost: ['normal'],
    dragon: ['fairy'],
};

const SPECIES_SIGNATURE_MOVES: Record<string, string> = {
    pikachu: 'Volt Tackle', raichu: 'Thunder', pichu: 'Thunder Shock',
    charizard: 'Blast Burn', charmeleon: 'Flamethrower', charmander: 'Ember',
    blastoise: 'Hydro Cannon', wartortle: 'Water Pulse', squirtle: 'Water Gun',
    venusaur: 'Frenzy Plant', ivysaur: 'Razor Leaf', bulbasaur: 'Vine Whip',
    gengar: 'Shadow Ball', haunter: 'Shadow Claw', gastly: 'Night Shade',
    lucario: 'Aura Sphere', riolu: 'Force Palm',
    eevee: 'Last Resort', vaporeon: 'Hydro Pump', jolteon: 'Discharge', flareon: 'Flare Blitz',
    espeon: 'Psychic', umbreon: 'Dark Pulse', leafeon: 'Leaf Blade', glaceon: 'Ice Beam', sylveon: 'Moonblast',
    gardevoir: 'Moonblast', dragonite: 'Outrage', garchomp: 'Dragon Rush', rayquaza: 'Dragon Ascent',
    mewtwo: 'Psystrike', greninja: 'Water Shuriken', zoroark: 'Night Daze',
    blaziken: 'Blaze Kick', sceptile: 'Leaf Storm', swampert: 'Muddy Water',
    typhlosion: 'Eruption', feraligatr: 'Crunch', meganium: 'Petal Dance',
};

export function getSignatureMove(specie: string, fallbackElement: ElementType): string {
    const key = (specie ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    return SPECIES_SIGNATURE_MOVES[key] ?? ULTIMATE_NAMES[fallbackElement] ?? 'Hyper Beam';
}

export function getPokemonElementTypes(specie: string): ElementType[] {
    const key = (specie ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    return SPECIES_TYPES[key] ? [...SPECIES_TYPES[key]] : ['normal'];
}

export function isFlyingSpecies(specie: string): boolean {
    return getPokemonElementTypes(specie).includes('flying');
}

export function getTypeEffectiveness(attackerType: ElementType, defenderTypes: ElementType[]): number {
    let mult = 1;
    const superList = SUPER_EFFECTIVE[attackerType] ?? [];
    const weakList = NOT_VERY_EFFECTIVE[attackerType] ?? [];
    const immuneList = IMMUNE_EFFECTIVE[attackerType] ?? [];
    for (const defType of defenderTypes) {
        if (immuneList.includes(defType)) {
            mult *= 0.35;
        } else if (superList.includes(defType)) {
            mult *= 1.5;
        } else if (weakList.includes(defType)) {
            mult *= 0.75;
        }
    }
    return Math.max(0.35, Math.min(2.25, Number(mult.toFixed(2))));
}

export type ArenaWeather = 'clear' | 'rain' | 'sun' | 'storm';

const ULTIMATE_NAMES: Record<string, string> = {
    fire: 'Inferno',
    water: 'Hydro Pump',
    grass: 'Solar Beam',
    electric: 'Thunderbolt',
    ice: 'Blizzard',
    psychic: 'Psychic',
    dragon: 'Dragon Pulse',
    dark: 'Night Slash',
    fighting: 'Aura Sphere',
    normal: 'Hyper Beam',
};

function getWeatherMultiplier(weather: ArenaWeather, element: ElementType): number {
    if (weather === 'rain' && (element === 'water' || element === 'electric')) { return 1.1; }
    if (weather === 'sun' && (element === 'fire' || element === 'grass')) { return 1.1; }
    if (weather === 'storm' && (element === 'electric' || element === 'dragon' || element === 'flying')) { return 1.1; }
    return 1.0;
}

export type CombatRound = {
    actor: 'attacker' | 'defender';
    element: ElementType;
    damage: number;
    effectiveness: number;
    attackerHpPct: number;
    defenderHpPct: number;
    isCrit?: boolean;
    isDodged?: boolean;
    isUltimate?: boolean;
    ultimateName?: string;
};

export type ElementalCombatResult = {
    defenderWon: boolean;
    attackerElement: ElementType;
    defenderElement: ElementType;
    attackerEffectiveness: number;
    defenderEffectiveness: number;
    rounds: CombatRound[];
    attackerXpGain: number;
    defenderXpGain: number;
    weather: ArenaWeather;
    underdogBonus: number;
};

/**
 * Creates a deterministic pseudo-random generator (FNV-1a + Mulberry32) from a string seed
 * so both LAN peers can resolve the exact same combat sequence from a shared raidId.
 */
export function createSeededRng(seed: string): () => number {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < seed.length; i++) {
        h ^= seed.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    let state = h || 1;
    return () => {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function resolveElementalCombat(
    attacker: { specie: string; power: number; codingBuff?: boolean; critBonus?: number },
    defender: { specie: string; power: number; restedBuff?: boolean; codingBuff?: boolean; critBonus?: number },
    rng: () => number = Math.random,
): ElementalCombatResult {
    const atkTypes = getPokemonElementTypes(attacker.specie);
    const defTypes = getPokemonElementTypes(defender.specie);
    const attackerElement = atkTypes[0] ?? 'normal';
    const defenderElement = defTypes[0] ?? 'normal';

    const weathers: ArenaWeather[] = ['clear', 'rain', 'sun', 'storm'];
    const weather = weathers[Math.floor(rng() * weathers.length) % weathers.length];

    const attackerEffectiveness = getTypeEffectiveness(attackerElement, defTypes);
    const defenderEffectiveness = getTypeEffectiveness(defenderElement, atkTypes);
    const atkWeatherMult = getWeatherMultiplier(weather, attackerElement);
    const defWeatherMult = getWeatherMultiplier(weather, defenderElement);

    const defEffectivePower = Math.round(defender.power * (defender.restedBuff ? 1.15 : 1));
    const maxAtkHp = Math.max(60, Math.round(attacker.power * 2.2 * (attacker.codingBuff ? 1.1 : 1)));
    const maxDefHp = Math.max(60, Math.round(defEffectivePower * 2.2 * (defender.codingBuff ? 1.1 : 1)));

    let atkHp = maxAtkHp;
    let defHp = maxDefHp;
    let atkUsedUlt = false;
    let defUsedUlt = false;
    const rounds: CombatRound[] = [];

    for (let turn = 0; turn < 12 && atkHp > 0 && defHp > 0; turn++) {
        const atkDodged = rng() < 0.08;
        const atkIsUlt = !atkDodged && !atkUsedUlt && (atkHp / maxAtkHp) <= 0.35;
        if (atkIsUlt) { atkUsedUlt = true; }
        const atkCritChance = Math.min(0.45, 0.12 + Math.max(0, attacker.critBonus ?? 0));
        const atkCrit = !atkDodged && !atkIsUlt && rng() < atkCritChance;
        const atkRoll = 0.85 + rng() * 0.3;
        const atkMult = (atkIsUlt ? 1.5 : (atkCrit ? 1.4 : 1.0)) * atkWeatherMult;
        const atkDmg = atkDodged ? 0 : Math.max(6, Math.round((attacker.power * 0.21) * attackerEffectiveness * atkRoll * atkMult));
        defHp = Math.max(0, defHp - atkDmg);
        rounds.push({
            actor: 'attacker',
            element: attackerElement,
            damage: atkDmg,
            effectiveness: attackerEffectiveness,
            attackerHpPct: Math.round((atkHp / maxAtkHp) * 100),
            defenderHpPct: Math.round((defHp / maxDefHp) * 100),
            isCrit: atkCrit,
            isDodged: atkDodged,
            isUltimate: atkIsUlt,
            ultimateName: atkIsUlt ? getSignatureMove(attacker.specie, attackerElement) : undefined,
        });
        if (defHp <= 0) { break; }

        const defDodged = rng() < 0.08;
        const defIsUlt = !defDodged && !defUsedUlt && (defHp / maxDefHp) <= 0.35;
        if (defIsUlt) { defUsedUlt = true; }
        const defCritChance = Math.min(0.45, 0.12 + Math.max(0, defender.critBonus ?? 0));
        const defCrit = !defDodged && !defIsUlt && rng() < defCritChance;
        const defRoll = 0.85 + rng() * 0.3;
        const defMult = (defIsUlt ? 1.5 : (defCrit ? 1.4 : 1.0)) * defWeatherMult;
        const defDmg = defDodged ? 0 : Math.max(6, Math.round((defEffectivePower * 0.21) * defenderEffectiveness * defRoll * defMult));
        atkHp = Math.max(0, atkHp - defDmg);
        rounds.push({
            actor: 'defender',
            element: defenderElement,
            damage: defDmg,
            effectiveness: defenderEffectiveness,
            attackerHpPct: Math.round((atkHp / maxAtkHp) * 100),
            defenderHpPct: Math.round((defHp / maxDefHp) * 100),
            isCrit: defCrit,
            isDodged: defDodged,
            isUltimate: defIsUlt,
            ultimateName: defIsUlt ? getSignatureMove(defender.specie, defenderElement) : undefined,
        });
    }

    const defenderWon = atkHp <= 0 || (defHp / maxDefHp) >= (atkHp / maxAtkHp);
    const winnerPower = defenderWon ? defender.power : attacker.power;
    const loserPower = defenderWon ? attacker.power : defender.power;
    let underdogBonus = 0;
    if (loserPower > 0 && winnerPower < loserPower * 0.85) {
        underdogBonus = 250;
    } else if (loserPower > 0 && winnerPower < loserPower * 0.95) {
        underdogBonus = 150;
    }
    return {
        defenderWon,
        attackerElement,
        defenderElement,
        attackerEffectiveness,
        defenderEffectiveness,
        rounds,
        attackerXpGain: defenderWon ? 8 : 22,
        defenderXpGain: defenderWon ? 20 : 7,
        weather,
        underdogBonus,
    };
}
