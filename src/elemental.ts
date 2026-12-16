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
    zorua: ['dark'], zoroark: ['dark'],
};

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
    for (const defType of defenderTypes) {
        if (superList.includes(defType)) {
            mult *= 1.5;
        } else if (weakList.includes(defType)) {
            mult *= 0.75;
        }
    }
    return Math.max(0.5, Math.min(2.0, Number(mult.toFixed(2))));
}

export type CombatRound = {
    actor: 'attacker' | 'defender';
    element: ElementType;
    damage: number;
    effectiveness: number;
    attackerHpPct: number;
    defenderHpPct: number;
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
};

export function resolveElementalCombat(
    attacker: { specie: string; power: number },
    defender: { specie: string; power: number; restedBuff?: boolean },
    rng: () => number = Math.random,
): ElementalCombatResult {
    const atkTypes = getPokemonElementTypes(attacker.specie);
    const defTypes = getPokemonElementTypes(defender.specie);
    const attackerElement = atkTypes[0] ?? 'normal';
    const defenderElement = defTypes[0] ?? 'normal';

    const attackerEffectiveness = getTypeEffectiveness(attackerElement, defTypes);
    const defenderEffectiveness = getTypeEffectiveness(defenderElement, atkTypes);

    const defEffectivePower = Math.round(defender.power * (defender.restedBuff ? 1.15 : 1));
    const maxAtkHp = Math.max(60, Math.round(attacker.power * 2.2));
    const maxDefHp = Math.max(60, Math.round(defEffectivePower * 2.2));

    let atkHp = maxAtkHp;
    let defHp = maxDefHp;
    const rounds: CombatRound[] = [];

    for (let turn = 0; turn < 12 && atkHp > 0 && defHp > 0; turn++) {
        const atkRoll = 0.85 + rng() * 0.3;
        const atkDmg = Math.max(6, Math.round((attacker.power * 0.21) * attackerEffectiveness * atkRoll));
        defHp = Math.max(0, defHp - atkDmg);
        rounds.push({
            actor: 'attacker',
            element: attackerElement,
            damage: atkDmg,
            effectiveness: attackerEffectiveness,
            attackerHpPct: Math.round((atkHp / maxAtkHp) * 100),
            defenderHpPct: Math.round((defHp / maxDefHp) * 100),
        });
        if (defHp <= 0) { break; }

        const defRoll = 0.85 + rng() * 0.3;
        const defDmg = Math.max(6, Math.round((defEffectivePower * 0.21) * defenderEffectiveness * defRoll));
        atkHp = Math.max(0, atkHp - defDmg);
        rounds.push({
            actor: 'defender',
            element: defenderElement,
            damage: defDmg,
            effectiveness: defenderEffectiveness,
            attackerHpPct: Math.round((atkHp / maxAtkHp) * 100),
            defenderHpPct: Math.round((defHp / maxDefHp) * 100),
        });
    }

    const defenderWon = atkHp <= 0 || (defHp / maxDefHp) >= (atkHp / maxAtkHp);
    return {
        defenderWon,
        attackerElement,
        defenderElement,
        attackerEffectiveness,
        defenderEffectiveness,
        rounds,
        attackerXpGain: defenderWon ? 8 : 22,
        defenderXpGain: defenderWon ? 20 : 7,
    };
}
