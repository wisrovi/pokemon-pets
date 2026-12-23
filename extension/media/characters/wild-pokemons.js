class WildPokemonAnimations {

    //Same sprite-sheet layout as pets, just a slower walk and a looping idle
    static get DEFAULT() {
        return PokemonAnimations.build(4, [PokemonAnimations.frames(8), 4, { loop: true }]);
    }
}
//AI
class WildPokemonAI extends AI {

    //State
    constructor(config) { 
        //Fix config
        if (typeof config !== 'object') { config = {}; }
        
        //Base AI
        super(config); 
    }

    //Click
    click() {
        //Already clicked
        if (this.state === AI.SPECIAL) { return; }

        if (Game.isAction(Action.CAPTURE_BALL)) {
            const bx = Math.max(0, Math.round(this.character.pos.x + this.character.size.x / 2 - 5));
            const by = Math.max(0, Math.round(this.character.pos.y + this.character.size.y - 14));
            vscode.postMessage({
                type: 'capture_wild_pokemon',
                specie: this.character.specie,
                x: bx,
                y: by,
                ballType: Game.selectedBallTier ?? 'poke',
            });
            Game.wildPokemonSpawner.wait(WILD_SPAWN_RESPAWN_MS);
            Game.setAction(Action.NONE);
            this.setState(AI.SPECIAL);
            return;
        }

        //Notify extension about the catch (backend computes reward)
        vscode.postMessage({ type: 'wild_pokemon_caught' });

        //Wait to spawn a new wild pokemon
        Game.wildPokemonSpawner.wait(WILD_SPAWN_RESPAWN_MS);

        //Play special animation
        this.setState(AI.SPECIAL);
    }

    //State: SPECIAL
    onEnd_special() {
        //Remove wild pokemon from game
        this.character.remove();
    }

}

//Characters
class WildPokemonCharacter extends Character {

    //Wild pokemon info
    #specie = '';
    #isEpicLegendary = false;
    #isShiny = false;

    get specie() { return this.#specie; }
    get isEpicLegendary() { return this.#isEpicLegendary; }
    get isShiny() { return this.#isShiny; }


    //Constructor
    constructor(specie, config = {}, config_ai = {}) {
        //Add name & image to config
        const isEpic = Boolean(config.isEpicLegendary);
        config.name = isEpic ? `✨ ${Util.titleCase(specie)}` : Util.titleCase(specie);
        if (!config.image) {
            const key = String(specie).toLowerCase().replaceAll(' ', '_');
            if (isEpic && typeof getPetSpriteUrl === 'function') {
                config.image = getPetSpriteUrl({ sprite: key, specie });
            } else {
                config.image = `wild-pokemons/${key}.png`;
            }
        }
        if (typeof config.size !== 'object') { config.size = new Vec2(32); }
        if (typeof config.animations !== 'object') { config.animations = WildPokemonAnimations.DEFAULT; }
        
        //Create character
        super(config, new WildPokemonAI(config_ai));

        //Save info
        this.#specie = specie;
        this.#isEpicLegendary = isEpic;
        this.#isShiny = Boolean(config.isShiny);

        //Move towards random point
        this.ai.moveTowardsRandom();
        
        //Add to wild pokemons list
        Game.wildPokemons.push(this);
    }

    remove() {
        super.remove();

        //Remove from wild pokemons list
        Game.wildPokemons.removeItem(this);
    }

    draw(ctx, options = {}) {
        if (this.#isShiny) {
            ctx.save();
            ctx.filter = 'hue-rotate(155deg) saturate(1.25) brightness(1.06)';
            super.draw(ctx, options);
            ctx.restore();
            return;
        }
        super.draw(ctx, options);
    }

    //Clicks
    mouseUp(pos) {
        //Notify AI emeny was clicked
        this.ai.click();

        //Consume event
        return true;
    }

}

class WildPokemon extends WildPokemonCharacter {

    constructor(specie, options = {}) {
        super(specie, options, {
            specialDuration: 0.4 * Game.fps
        });
    }

}