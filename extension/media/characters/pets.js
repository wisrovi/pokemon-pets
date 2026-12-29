//AI
class AI {

    //States
    static get IDLE() { return 'idle'; }
    static get MOVE() { return 'move'; }
    static get SPECIAL() { return 'special'; }

    //AI info
    #character;
    #state = AI.IDLE;
    #timer = new Timer();
    #movePos = new Vec2();
    #finalTarget = new Vec2();
    #waypoints = [];
    #repathCount = 0;
    #gatheringForHouse = false;
    #neighborVisitCooldown = 0;
    #waterCooldown = 0;
    #groupPlayCooldown = 0;
    #lastMovedX = null;
    #lastMovedY = null;
    #lastMovedAtMs = 0;
    
    get character() { return this.#character; }
    get state() { return this.#state; }
    get timer() { return this.#timer; }

    //Config (idle)
    #idleDurationBase = Math.round(1.2 * Game.fps); //Minimum duration of idle (in frames)
    #idleDurationVariation = Math.round(1.5 * Game.fps); //Variation of duration for idle (in frames)

    get idleDuration() { return Math.min(5 * Game.fps, this.#idleDurationBase + Util.randomInclusive(this.#idleDurationVariation)); }

    //Config (sleep)
    #canSleep = true;
    #isSleeping = false;
    #sleepDurationBase = 6 * Game.fps;     //Minimum duration of sleep (in frames, capped at 10s)
    #sleepDurationVariation = 4 * Game.fps; //Variation of duration for sleep (in frames)

    get sleepDuration() { return Math.min(10 * Game.fps, this.#sleepDurationBase + Util.randomInclusive(this.#sleepDurationVariation)); }

    //Config (special)
    #specialDuration = 2 * Game.fps;        //Duration of special (in frames)

    get specialDuration() { return this.#specialDuration; }


    //Constructor
    constructor(config) {
        //No config
        if (typeof config !== 'object') { return; }

        //Idle config
        if (typeof config.idleDurationBase === 'number') { this.#idleDurationBase = config.idleDurationBase; }
        if (typeof config.idleDurationVariation === 'number') { this.#idleDurationVariation = config.idleDurationVariation; }

        //Sleep config
        if (typeof config.canSleep === 'boolean') { this.#canSleep = config.canSleep; }
        if (typeof config.sleepDurationBase === 'number') { this.#sleepDurationBase = config.sleepDurationBase; }
        if (typeof config.sleepDurationVariation === 'number') { this.#sleepDurationVariation = config.sleepDurationVariation; }

        //Special config
        if (typeof config.specialDuration === 'number') { this.#specialDuration = config.specialDuration; }
    }

    assign(character) {
        //Assign character
        this.#character = character;
    }

    //Click
    click() {
        // Base implementation - overridden in subclasses
    }

    //Cleanup - stop any timers so removed characters can be garbage collected
    dispose() {
        // Base implementation - overridden in subclasses
    }

    //Movement
    _moveTowardsMovePos() {
        //Move position out of bounds -> Create a new one
        if (this.#movePos.x < this.character.minPosX || this.#movePos.x > this.character.maxPosX || this.#movePos.y < this.character.minPosY || this.#movePos.y > this.character.maxPosY) {
            this.moveTowards(this.character.randomPoint);
            return true;
        }

        //Calculate direction
        let dx = this.#movePos.x - this.character.pos.x;
        let dy = this.#movePos.y - this.character.pos.y;

        //Waypoint reached -> advance to next waypoint if any
        if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
            if (this.#waypoints.length > 0) {
                const next = this.#waypoints.shift();
                this.#movePos = new Vec2(next.x, next.y);
                dx = this.#movePos.x - this.character.pos.x;
                dy = this.#movePos.y - this.character.pos.y;
            } else {
                return false;
            }
        }

        //Try to move (prefer diagonal when both axes differ, fallback to cardinal axis if corner-blocked)
        let moved = false;
        if (dx < 0 && dy < 0) { moved = this.moveUpLeft() || this.moveLeft() || this.moveUp(); }
        else if (dx > 0 && dy < 0) { moved = this.moveUpRight() || this.moveRight() || this.moveUp(); }
        else if (dx < 0 && dy > 0) { moved = this.moveDownLeft() || this.moveLeft() || this.moveDown(); }
        else if (dx > 0 && dy > 0) { moved = this.moveDownRight() || this.moveRight() || this.moveDown(); }
        else if (dx < 0) { moved = this.moveLeft(); }
        else if (dx > 0) { moved = this.moveRight(); }
        else if (dy < 0) { moved = this.moveUp(); }
        else if (dy > 0) { moved = this.moveDown(); }

        if (!moved && (dx !== 0 || dy !== 0)) {
            // Obstacle blocked direct step; try repathing around it (more retries when chasing the ball)
            const maxRepaths = this.state === 'moveball' ? 6 : 2;
            if (this.#repathCount < maxRepaths && typeof Navigation !== 'undefined') {
                this.#repathCount++;
                this.#computePathTo(this.#finalTarget, this.state === 'moveball');
                if (this.#movePos.x !== this.character.pos.x || this.#movePos.y !== this.character.pos.y) {
                    return true;
                }
            }
            this.#waypoints = [];
            return false;
        }

        return moved;
    }

    #computePathTo(point, allowPartial = false) {
        this.#finalTarget = new Vec2(point.x, point.y);
        if (typeof Navigation !== 'undefined' && this.character) {
            const allowWater = Boolean(this.character.isWaterType);
            const allowFlying = Boolean(this.character.isFlyingType);
            const obstacles = Game.getObstacles(allowWater, allowFlying);
            if (obstacles.length > 0) {
                const path = Navigation.findPath(
                    this.character.pos.x,
                    this.character.pos.y,
                    point.x,
                    point.y,
                    this.character.size.x,
                    this.character.size.y,
                    this.character.maxPosX,
                    this.character.maxPosY,
                    obstacles,
                    { allowPartial }
                );
                if (path.length > 0) {
                    const first = path.shift();
                    this.#waypoints = path;
                    this.#movePos = new Vec2(first.x, first.y);
                    return;
                }
                // Unreachable through solid/water obstacles: stay put instead of walking straight through walls/water
                this.#waypoints = [];
                this.#movePos = new Vec2(this.character.pos.x, this.character.pos.y);
                return;
            }
        }
        this.#waypoints = [];
        this.#movePos = new Vec2(point.x, point.y);
    }

    _navigateTo(point, allowPartial = false) {
        this.#repathCount = 0;
        this.#computePathTo(point, allowPartial);

        //Set state to moving
        this.setState(AI.MOVE);
    }

    moveTowards(point, allowPartial = false) {
        this._navigateTo(point, allowPartial);
    }

    moveTowardsRandom() {
        //Move towards a different zone of the farm (at least 28px away when possible)
        this.moveToAnotherZone();
    }

    /**
     * Picks a walkable destination in another zone of the farm (preferring >= 28px away)
     * and navigates with allowPartial=true so Pokémon never freeze as statues.
     */
    moveToAnotherZone() {
        if (!this.character) { return; }
        const pos = this.character.pos;
        let best = this.character.randomPoint;
        let bestDist = best ? Math.hypot(best.x - pos.x, best.y - pos.y) : 0;
        for (let attempt = 0; attempt < 6 && bestDist < 28; attempt++) {
            const candidate = this.character.randomPoint;
            const d = candidate ? Math.hypot(candidate.x - pos.x, candidate.y - pos.y) : 0;
            if (d > bestDist) {
                best = candidate;
                bestDist = d;
            }
        }
        this._navigateTo(best, true);
    }

    //Single-step movement (moveBy mutates in place - no Vec2 per AI tick)
    moveLeft() {
        this.character.animate('moveLeft');
        return this.character.moveBy(-1, 0);
    }

    moveRight() {
        this.character.animate('moveRight');
        return this.character.moveBy(1, 0);
    }

    moveUp() {
        this.character.animate('moveUp');
        return this.character.moveBy(0, -1);
    }

    moveDown() {
        this.character.animate('moveDown');
        return this.character.moveBy(0, 1);
    }

    moveDownRight() {
        this.character.animate('moveDownRight');
        return this.character.moveBy(1, 1);
    }

    moveUpRight() {
        this.character.animate('moveUpRight');
        return this.character.moveBy(1, -1);
    }

    moveUpLeft() {
        this.character.animate('moveUpLeft');
        return this.character.moveBy(-1, -1);
    }

    moveDownLeft() {
        this.character.animate('moveDownLeft');
        return this.character.moveBy(-1, 1);
    }

    //State
    update() {
        // Watchdog: never let farm Pokémon become statues.
        // Resting/sleeping is capped at 10s; normal idle is capped at 5s.
        if (this.character && this.character.active && (typeof Game === 'undefined' || !Game.isArenaMode)) {
            const now = Date.now();
            const px = this.character.pos.x;
            const py = this.character.pos.y;
            const maxStillMs = this.#isSleeping ? 10000 : 5000;
            if (this.#lastMovedX === null || this.#lastMovedY === null) {
                this.#lastMovedX = px;
                this.#lastMovedY = py;
                this.#lastMovedAtMs = now;
            } else if (Math.abs(px - this.#lastMovedX) >= 2 || Math.abs(py - this.#lastMovedY) >= 2) {
                this.#lastMovedX = px;
                this.#lastMovedY = py;
                this.#lastMovedAtMs = now;
            } else if (!this.character.isDragging && (now - this.#lastMovedAtMs >= maxStillMs)) {
                this.#lastMovedAtMs = now;
                this.#isSleeping = false;
                this.timer.reset();
                this.moveToAnotherZone();
                return;
            }

            if (this.state === AI.IDLE && (
                px < this.character.minPosX || px > this.character.maxPosX
                || py < this.character.minPosY || py > this.character.maxPosY
            )) {
                this.timer.reset();
                this.moveToAnotherZone();
                return;
            }
        }

        //Run on update for current state
        const onUpdate = this[`onUpdate_${this.state}`];
        if (typeof onUpdate === 'function') { onUpdate.call(this); }
    }

    setState(newState) {
        //Not a valid state
        if (typeof newState !== 'string') { return; }

        //Run on end for old state
        const onEnd = this[`onEnd_${this.state}`];
        if (typeof onEnd === 'function') { onEnd.call(this); }

        //Set state
        this.#state = newState;

        //Run on start for new state
        const onStart = this[`onStart_${this.state}`];
        if (typeof onStart === 'function') { onStart.call(this); }
    }

    //State: IDLE
    onStart_idle() {
        //Animate idle
        this.character.animate('idle');

        //Start timer
        this.timer.count(this.idleDuration);

        //Reset sleeping
        this.#isSleeping = false;
    }

    onUpdate_idle() {
        if (this.character && !this.character.isWaterType && typeof Game.isInWater === 'function' &&
            Game.isInWater(this.character.pos.x, this.character.pos.y, this.character.size.x, this.character.size.y)) {
            this.character.moveTo(this.character.randomPoint);
            return;
        }
        if (this.#isSleeping && (Game.frames % 25) === 0 && typeof ParticleSystem !== 'undefined' && this.character) {
            ParticleSystem.emit('zzz', this.character.pos.x + this.character.size.x / 2, this.character.pos.y + 4, 1);
        }

        //Timer didn't finish
        if (!this.timer.finished) { return; }

        //Reset timer
        this.timer.reset();

        // Pack walking: follow the designated ★ leader if active
        if (this.character && Game.leaderPet && Game.leaderPet !== this.character && Game.leaderPet.active && Util.randomExclusive(100) < 42) {
            const idx = Game.pets.indexOf(this.character);
            const angle = (idx >= 0 ? idx : 1) * 1.4;
            const followSpot = new Vec2(
                Util.clamp(Math.round(Game.leaderPet.pos.x + Math.cos(angle) * 20), this.character.minPosX, this.character.maxPosX),
                Util.clamp(Math.round(Game.leaderPet.pos.y + Math.sin(angle) * 16), this.character.minPosY, this.character.maxPosY)
            );
            this.moveTowards(followSpot);
            return;
        }

        //Check if this pet owns a house under construction or completed
        if (this.character && Array.isArray(Game.houses) && Game.houses.length > 0) {
            const myHouse = Game.houses.find(h => h.ownerName === this.character.name);
            if (myHouse && myHouse.progress < 100 && Util.randomExclusive(100) < 70) {
                // Step 1: If not carrying wood yet, gather materials from a plant/decor or garden edge
                if (!this.character.carryingWood) {
                    if (this.#gatheringForHouse) {
                        this.#gatheringForHouse = false;
                        this.character.carryingWood = true;
                        this.setState(AI.SPECIAL);
                        return;
                    }
                    const sources = [...Game.decoration.filter(d => d && d.active && !d.isWater && !d.isBridge && d.sortingLayer >= 0), ...Game.plants.filter(p => p && p.active)];
                    let gatherTarget;
                    if (sources.length > 0) {
                        const src = sources[Util.randomExclusive(sources.length)];
                        gatherTarget = new Vec2(
                            Util.clamp(src.pos.x, this.character.minPosX, this.character.maxPosX),
                            Util.clamp(src.pos.y + src.size.y, this.character.minPosY, this.character.maxPosY)
                        );
                    } else {
                        gatherTarget = this.character.randomPoint;
                    }
                    this.#gatheringForHouse = true;
                    this.moveTowards(gatherTarget);
                    return;
                }

                // Step 2: Carrying wood -> deliver to house site and build (+25%)
                const buildSpot = new Vec2(
                    Util.clamp(myHouse.x, 0, this.character.maxPosX),
                    Util.clamp(myHouse.y + 18, 0, this.character.maxPosY)
                );
                const dist = Math.hypot(this.character.pos.x - buildSpot.x, this.character.pos.y - buildSpot.y);
                if (dist <= 22) {
                    this.character.carryingWood = false;
                    const next = Math.min(100, myHouse.progress + 25);
                    myHouse.progress = next;
                    vscode.postMessage({ type: 'update_house_progress', id: myHouse.id, progress: next });
                    this.setState(AI.SPECIAL);
                    return;
                }
                this.moveTowards(buildSpot);
                return;
            }
            const rainShelterChance = (typeof WeatherSystem !== 'undefined' && WeatherSystem.mode === 'rain') ? 55 : 20;
            if (myHouse && myHouse.progress >= 100 && Util.randomExclusive(100) < rainShelterChance) {
                const doorSpot = new Vec2(
                    Util.clamp(myHouse.x, 0, this.character.maxPosX),
                    Util.clamp(myHouse.y + 18, 0, this.character.maxPosY)
                );
                this.moveTowards(doorSpot);
                return;
            }

            // Visit a neighbor's completed house
            const neighborHouses = Game.houses.filter(h => h && h.progress >= 100 && h.ownerName !== this.character.name);
            if (neighborHouses.length > 0 && this.#neighborVisitCooldown <= 0 && Util.randomExclusive(100) < 16) {
                const targetHouse = neighborHouses[Util.randomExclusive(neighborHouses.length)];
                const doorSpot = new Vec2(
                    Util.clamp(targetHouse.x, 0, this.character.maxPosX),
                    Util.clamp(targetHouse.y + 18, 0, this.character.maxPosY)
                );
                const dist = Math.hypot(this.character.pos.x - doorSpot.x, this.character.pos.y - doorSpot.y);
                if (dist <= 22) {
                    this.#neighborVisitCooldown = 60 * Game.fps;
                    if (typeof ParticleSystem !== 'undefined') {
                        ParticleSystem.emit('heart', this.character.pos.x + this.character.size.x / 2, this.character.pos.y + 4, 4);
                    }
                    if (typeof this.showMood === 'function') { this.showMood(); }
                    const visitorIndex = Game.pets.indexOf(this.character);
                    if (visitorIndex >= 0) {
                        vscode.postMessage({ type: 'house_neighbor_visit', visitorIndex, ownerName: targetHouse.ownerName });
                    }
                    this.setState(AI.SPECIAL);
                    return;
                }
                this.moveTowards(doorSpot);
                return;
            }
        }
        if (this.#neighborVisitCooldown > 0) { this.#neighborVisitCooldown--; }

        //Visit interactive toys / furniture (Food Bowl, Cushion, Trampoline)
        if (this.character && Array.isArray(Game.decoration)) {
            const toys = Game.decoration.filter(d => d && d.active && (d.toyType || d.shrineType) && !d.moving && !d.isPendingPurchase);
            if (toys.length > 0 && Util.randomExclusive(100) < 22) {
                const toy = toys[Util.randomExclusive(toys.length)];
                const target = new Vec2(
                    Util.clamp(toy.pos.x - Math.floor((this.character.size.x - toy.size.x) / 2), 0, this.character.maxPosX),
                    Util.clamp(toy.pos.y - (this.character.size.y - toy.size.y), 0, this.character.maxPosY)
                );
                const dist = Math.hypot(this.character.pos.x - target.x, this.character.pos.y - target.y);
                if (dist <= 16) {
                    const petIndex = Game.pets.indexOf(this.character);
                    if (petIndex >= 0 && toy.toyType) {
                        vscode.postMessage({ type: 'toy_interacted', index: petIndex, toyType: toy.toyType });
                    }
                    if (typeof ParticleSystem !== 'undefined') {
                        const kind = toy.shrineType ? 'sparkle' : (toy.toyType === 'trampoline' ? 'sparkle' : 'heart');
                        ParticleSystem.emit(kind, this.character.pos.x + this.character.size.x / 2, this.character.pos.y + 4, 4);
                    }
                    this.setState(AI.SPECIAL);
                    return;
                }
                this.moveTowards(target);
                return;
            }
        }

        //Water-type Pokemon swim/bathe in ponds; land Pokemon occasionally drink/splash at the shore
        if (this.character && Array.isArray(Game.decoration)) {
            const waterTiles = Game.decoration.filter(d => d && d.active && d.isWater && !d.moving && !d.isPendingPurchase);
            const naturalPond = (waterTiles.length === 0 && typeof Game.getNaturalPondRect === 'function') ? Game.getNaturalPondRect() : null;
            const pondSources = waterTiles.length > 0
                ? waterTiles
                : (naturalPond ? [{ pos: { x: naturalPond.x, y: naturalPond.y }, size: { x: naturalPond.width, y: naturalPond.height } }] : []);
            if (pondSources.length > 0) {
                if (this.character.isWaterType && Util.randomExclusive(100) < 35) {
                    const tile = pondSources[Util.randomExclusive(pondSources.length)];
                    const swimSpot = new Vec2(
                        Util.clamp(tile.pos.x + Math.floor(tile.size.x / 2 - this.character.size.x / 2), 0, this.character.maxPosX),
                        Util.clamp(tile.pos.y + Math.floor(tile.size.y / 2 - this.character.size.y * 0.7), 0, this.character.maxPosY)
                    );
                    this.moveTowards(swimSpot);
                    return;
                }
                if (!this.character.isWaterType && this.#waterCooldown <= 0 && Util.randomExclusive(100) < 18) {
                    const tile = pondSources[Util.randomExclusive(pondSources.length)];
                    const cw = this.character.size.x;
                    const ch = this.character.size.y;
                    const offsets = [
                        [Math.floor((tile.size.x - cw) / 2), tile.size.y + 4],
                        [Math.floor((tile.size.x - cw) / 2), -ch - 4],
                        [tile.size.x + 4, Math.floor((tile.size.y - ch) / 2)],
                        [-cw - 4, Math.floor((tile.size.y - ch) / 2)],
                    ];
                    const landObs = typeof Game.getObstacles === 'function' ? Game.getObstacles(false, false) : [];
                    const validOffsets = offsets.filter(off => {
                        const sx = Util.clamp(tile.pos.x + off[0], 0, this.character.maxPosX);
                        const sy = Util.clamp(tile.pos.y + off[1], 0, this.character.maxPosY);
                        if (typeof Game.isInWater === 'function' && Game.isInWater(sx, sy, cw, ch)) { return false; }
                        return typeof Navigation === 'undefined' || !Navigation.collidesAt(sx, sy, cw, ch, landObs);
                    });
                    if (validOffsets.length === 0) { return; }
                    const off = validOffsets[Util.randomExclusive(validOffsets.length)];
                    const shoreSpot = new Vec2(
                        Util.clamp(tile.pos.x + off[0], 0, this.character.maxPosX),
                        Util.clamp(tile.pos.y + off[1], 0, this.character.maxPosY)
                    );
                    const dist = Math.hypot(this.character.pos.x - shoreSpot.x, this.character.pos.y - shoreSpot.y);
                    if (dist <= 18) {
                        this.#waterCooldown = 45 * Game.fps;
                        if (typeof ParticleSystem !== 'undefined') {
                            ParticleSystem.emit('splash', this.character.pos.x + this.character.size.x / 2, this.character.pos.y + this.character.size.y - 4, 6);
                        }
                        if (typeof this.character.say === 'function') { this.character.say('💧 *sip*', 36); }
                        this.setState(AI.SPECIAL);
                        return;
                    }
                    this.moveTowards(shoreSpot);
                    return;
                }
            }
        }
        if (this.#waterCooldown > 0) { this.#waterCooldown--; }

        // Autonomous group ball-pass mini-game between nearby Pokemon
        if (this.character && Game.pets.length >= 2 && this.#groupPlayCooldown <= 0 && Util.randomExclusive(100) < 14) {
            const partners = Game.pets.filter(p => p && p.active && p !== this.character);
            if (partners.length > 0) {
                const partner = partners[Util.randomExclusive(partners.length)];
                const dist = Math.hypot(this.character.pos.x - partner.pos.x, this.character.pos.y - partner.pos.y);
                if (dist <= 75) {
                    this.#groupPlayCooldown = 40 * Game.fps;
                    const ax = this.character.pos.x + this.character.size.x / 2;
                    const ay = this.character.pos.y + this.character.size.y / 2;
                    const bx = partner.pos.x + partner.size.x / 2;
                    const by = partner.pos.y + partner.size.y / 2;
                    if (typeof ProjectileSystem !== 'undefined') {
                        ProjectileSystem.launch(ax, ay, bx, by, 'normal');
                        setTimeout(() => {
                            if (this.character?.active && partner?.active) {
                                ProjectileSystem.launch(bx, by, ax, ay, 'normal');
                            }
                        }, 450);
                    }
                    if (typeof this.showMood === 'function') { this.showMood(); }
                    this.setState(AI.SPECIAL);
                    return;
                }
            }
        }
        if (this.#groupPlayCooldown > 0) { this.#groupPlayCooldown--; }

        let sleepChance = this.character?.nature === 'Lazy' ? 55
            : this.character?.nature === 'Energetic' ? 15
            : 30;
        if (this.character?.isNocturnal) {
            sleepChance = Game.nightOverlayActive ? 5 : Math.min(75, sleepChance + 20);
        } else if (Game.nightOverlayActive) {
            sleepChance = Math.min(80, sleepChance + 25);
        }
        //Check action (sleep vs active movement based on nature & nocturnal rhythm)
        if (this.#canSleep && !this.#isSleeping && Util.randomExclusive(100) < sleepChance) {
            //Animate sleep
            this.character.animate('sleep');

            //Set state to sleep-idle
            this.#isSleeping = true;

            //Start sleep timer
            this.timer.count(this.sleepDuration);
        } else {
            //Move towards a random point
            this.moveTowardsRandom();
        }
    }

    //State: MOVE
    onUpdate_move() {
        //Try to move
        if (this._moveTowardsMovePos()) { return; }

        //Didn't move -> Point reached, animate idle
        this.setState(AI.IDLE);
    }

    //State: SPECIAL
    onStart_special() {
        //Animate special
        this.character.animate('special', true);

        //Start timer to move again
        this.timer.count(this.specialDuration);
    }

    onUpdate_special() {
        //Timer didn't finish
        if (!this.timer.finished) { return; }

        //Reset timer
        this.timer.reset();

        //Move towards a random point
        this.moveTowardsRandom();
    }

}

//Characters
class Character extends GameObject {

    //Object
    get isCharacter() { return true; }

    //AI
    #ai;

    get ai() { return this.#ai; }


    //Constructor
    constructor(config, ai) {
        super(config);

        //Assign AI
        this.#ai = ai;
        ai.assign(this);

        //Respawn character
        this.respawn();
    }

    //Update
    update() {
        //Update AI
        this.ai.update();

        //Update game object
        super.update();
    }

    remove() {
        //Stop AI timers so this character doesn't leak until they fire
        this.ai?.dispose();
        super.remove();
    }

    //Click
    onclick() {
        //Notify AI a click happened
        this.ai.click();
    }

}

class PokemonAnimations {

    /** The standard 4-frame row of the shared sprite-sheet layout. */
    static frames(row) {
        return [[0, row], [1, row], [2, row], [3, row]];
    }

    /**
     * Builds the standard animation set for the shared sprite-sheet layout
     * (8 directional rows, idle, special, and two sleep variants).
     */
    static build(moveSpeed, idleConfig) {
        const frames = PokemonAnimations.frames;
        return {
            'idle': new Animation(...idleConfig),
            'moveDown': new Animation(frames(0), moveSpeed),
            'moveDownRight': new Animation(frames(1), moveSpeed),
            'moveRight': new Animation(frames(2), moveSpeed),
            'moveUpRight': new Animation(frames(3), moveSpeed),
            'moveUp': new Animation(frames(4), moveSpeed),
            'moveUpLeft': new Animation(frames(5), moveSpeed),
            'moveLeft': new Animation(frames(6), moveSpeed),
            'moveDownLeft': new Animation(frames(7), moveSpeed),
            'special': new Animation(frames(9), 4, { loop: false }),
            'sleep': [
                new Animation([[0, 11], [1, 11]], 30),
                new Animation(frames(10), 3, { loop: false })
            ],
        };
    }

    static get DEFAULT() {
        return PokemonAnimations.build(3, [
            [...PokemonAnimations.frames(8), ...PokemonAnimations.frames(8), ...PokemonAnimations.frames(8)],
            4,
            { loop: false },
        ]);
    }

}

//AI
class PetMoods {

    //Sprite size
    static size = new Vec2(16);

    //Special moods
    static HEART = Object.freeze(new Vec2(2, 1));
    static get RANDOM() { return PetMoods[PetMoods.#moods[Util.randomExclusive(PetMoods.#moods.length)]]; }

    //Normal moods
    static #moods = ['HAPPY', 'BLUSH', 'ASHAMED', 'CRY', 'MAD', 'IDK', 'PLEDGE', 'GIGACHAD', 'ALIEN', 'DEVIL', 'SILLY', 'MUSIC'];

    static HAPPY = Object.freeze(new Vec2(4, 0));
    static BLUSH = Object.freeze(new Vec2(4, 1));
    static ASHAMED = Object.freeze(new Vec2(5, 2));
    static CRY = Object.freeze(new Vec2(4, 2));
    static MAD = Object.freeze(new Vec2(6, 1));
    static IDK = Object.freeze(new Vec2(0, 2));
    static PLEDGE = Object.freeze(new Vec2(5, 1));
    static GIGACHAD = Object.freeze(new Vec2(6, 2));
    static ALIEN = Object.freeze(new Vec2(1, 1));
    static DEVIL = Object.freeze(new Vec2(2, 2));
    static SILLY = Object.freeze(new Vec2(0, 0));
    static MUSIC = Object.freeze(new Vec2(2, 0));

}

class PetAI extends AI {

    //States
    static get MOVE_BALL() { return 'moveball'; }

    //Moods
    #moodSprite = new Image();
    #moodOffset = new Vec2();
    #moodElevation = 0; //Fine tune offset applied after automatic positioning
    #ballStuckTicks = 0;
    #moodShow = false;
    #moodHideTimeout = new Timeout(() => this.#moodShow = false);
    #moodHeartTimeout = new Timeout(() => this.#setRandomMood());


    //State
    constructor(config) {
        super(config);

        //Check config
        if (typeof config === 'object') {
            //Mood elevation
            if (typeof config.moodElevation === 'number') { this.#moodElevation = config.moodElevation; }
        }

        //Init moods sprite
        this.#moodSprite.src = `${Game.mediaURI}sprites/emotes.png`;

        //Random mood
        this.#setRandomMood();
    }

    //Cleanup - the heart mood timeout runs for 10 minutes and would keep a
    //removed pet (and its whole object graph) alive until it fired
    dispose() {
        this.#moodHideTimeout.stop();
        this.#moodHeartTimeout.stop();
    }

    //Click
    click() {
        //Capture in Pokeball and leave it on the garden floor
        if (Game.isAction(Action.CAPTURE_BALL)) {
            const petIndex = Game.pets.indexOf(this.character);
            if (petIndex >= 0) {
                const bx = Math.max(0, Math.round(this.character.pos.x + this.character.size.x / 2 - 5));
                const by = Math.max(0, Math.round(this.character.pos.y + this.character.size.y - 14));
                if (typeof ParticleSystem !== 'undefined') {
                    ParticleSystem.emit('sparkle', bx + 5, by + 6, 6);
                }
                if (typeof SoundFX !== 'undefined') { SoundFX.play('capture'); }
                this.character.remove();
                vscode.postMessage({ type: 'capture_pet', index: petIndex, x: bx, y: by, ballType: Game.selectedBallTier ?? 'poke' });
            }
            Game.setAction(Action.NONE);
            return;
        }

        //Has consumable selected?
        if (Game.isAction(Action.CANDY) && Game.selectedConsumable) {
            const consumableId = Game.selectedConsumable;

            //Check count
            if (Game.getItemCount(consumableId) <= 0) {
                Game.showMessage('None left!');
                Game.setAction(Action.NONE);
                Game.setSelectedConsumable(null);
                return;
            }

            //Use consumable
            Game.setAction(Action.NONE);
            Game.setSelectedConsumable(null);

            //Notify extension
            const petIndex = Game.pets.indexOf(this.character);
            if (petIndex >= 0) {
                vscode.postMessage({ type: 'use_consumable', consumableId: consumableId, index: petIndex });
            }

            //Set mood to heart
            this.#setHeartMood();
            if (typeof ParticleSystem !== 'undefined') {
                ParticleSystem.emit('heart', this.character.pos.x + this.character.size.x / 2, this.character.pos.y + 6, 4);
            }
        }

        //Show mood
        this.showMood();

        //Play special animation
        this.setState(AI.SPECIAL);

        //Show quick interaction HUD when clicked with no active tool
        if (Game.isAction(Action.NONE) && typeof openPetInspectHud === 'function') {
            const petIndex = Game.pets.indexOf(this.character);
            if (petIndex >= 0) { openPetInspectHud(petIndex); }
        }
    }

    //Mood
    #setMood(moodOffset) {
        this.#moodOffset = moodOffset.mult(PetMoods.size);
    }

    #setHeartMood() {
        //Change mood to heart
        this.#setMood(PetMoods.HEART);

        //Clear heart mood timeout & start a new one
        this.#moodHeartTimeout.wait(10 * 60 * 1000); //Heart stays for 10 minutes
    }

    #setRandomMood() {
        //Change mood to a random one
        this.#setMood(PetMoods.RANDOM);
    }

    showMood() {
        //Show mood
        this.#moodShow = true;

        //Clear hide mood timeout & start a new one
        this.#moodHideTimeout.wait(2000);
    }

    //Two pets met up for a play session - celebrate. Both playmates are
    //given the SAME mood (picked once per session) so they visibly react
    //to each other; without one, fall back to hearts.
    playWithFriend(sharedMood) {
        if (sharedMood instanceof Vec2) {
            this.#setMood(sharedMood);
        } else {
            this.#setHeartMood();
        }
        this.showMood();
        this.setState(AI.SPECIAL);
    }

    drawMood(ctx) {
        //Mood is hidden
        if (!this.#moodShow) { return; }

        //Auto lift mood depending on pokemon sprite size (32px or 48px)
        const moodLift = this.character.size.y >= 48 ? 10 : 12;

        //Draw mood
        ctx.drawImage(
            this.#moodSprite,
            this.#moodOffset.x,
            this.#moodOffset.y, 
            PetMoods.size.x,
            PetMoods.size.y,
            this.character.pos.x + Math.round((this.character.size.x - PetMoods.size.x) / 2),
            this.character.pos.y - moodLift + this.#moodElevation,
            PetMoods.size.x,
            PetMoods.size.y
        );
    }

    //Movement
    moveTowards(point, towardsBall) {
        if (towardsBall) { this.#ballStuckTicks = 0; }
        super.moveTowards(point, Boolean(towardsBall));

        //Move towards ball
        if (towardsBall) { this.setState(PetAI.MOVE_BALL); }
    }

    //State: MOVING or MOVING_BALL
    onUpdate_moveball() {
        if (!Game.ball || !Game.ball.active) {
            this.setState(AI.IDLE);
            return;
        }
        //Try to move
        if (this._moveTowardsMovePos()) {
            this.#ballStuckTicks = 0;
            return;
        }

        // Only claim the ball if this pet actually reached near Game.ball
        const distToBall = Math.hypot(
            (this.character.pos.x + this.character.size.x * 0.5) - (Game.ball.pos.x + Game.ball.size.x * 0.5),
            (this.character.pos.y + this.character.size.y * 0.5) - (Game.ball.pos.y + Game.ball.size.y * 0.5)
        );
        if (distToBall > 36) {
            this.#ballStuckTicks++;
            if (this.#ballStuckTicks % 10 === 1 && this.#ballStuckTicks < 140) {
                super.moveTowards(Game.ball.pos, true);
                this.setState(PetAI.MOVE_BALL);
                return;
            }
            if (this.#ballStuckTicks < 140 && !(distToBall <= 64 && this.#ballStuckTicks >= 50)) {
                return;
            }
        }
        this.#ballStuckTicks = 0;

        //Point reached, notify game that the ball was reached
        Game.ball.onReached();

        //Notify extension which pet caught the ball (for friendship gain)
        const petIndex = Game.pets.indexOf(this.character);
        if (petIndex >= 0) {
            vscode.postMessage({ type: 'ball_caught', index: petIndex });
        }

        //Set mood to heart & show mood
        this.#setHeartMood();
        this.showMood();

        //Animate special
        this.setState(AI.SPECIAL);
    }

}

//Characters
class PokemonCharacter extends Character {

    static NOCTURNAL_SPECIES = new Set([
        'gastly', 'haunter', 'gengar', 'misdreavus', 'mismagius', 'murkrow', 'honchkrow',
        'sneasel', 'weavile', 'hoothoot', 'noctowl', 'zubat', 'golbat', 'crobat', 'umbreon',
        'shuppet', 'banette', 'duskull', 'dusclops', 'dusknoir', 'sableye', 'absol',
        'volbeat', 'illumise', 'drifloon', 'drifblim', 'stunky', 'skuntank', 'spiritomb',
        'darkrai', 'zorua', 'zoroark', 'litwick', 'lampent', 'chandelure', 'noibat',
        'noivern', 'rowlet', 'dartrix', 'decidueye', 'lunatone', 'clefairy', 'clefable',
        'meowth', 'persian', 'vulpix', 'rattata', 'raticate', 'snorunt'
    ]);

    // Pet info
    #specie = '';
    #color = 'Color';
    #dragging = false;
    #dragOffset = new Vec2();
    #dragStartPos = new Vec2();
    #movedDuringDrag = false;
    _isWaterType = false;
    _isFlyingType = false;
    carryingWood = false;
    #chatBubbleText = '';
    #chatBubbleTimer = 0;
    raiderLabel = '';
    isGymDefender = false;
    isBossSlayer = false;
    combatHpPct = null;
    flowBuffUntilMs = 0;
    restedBuff = false;
    raidExpiresAtMs = 0;
    insideHouse = false;
    hitShakeX = 0;
    dodgeOffsetY = 0;
    petLevel = 1;

    get specie() { return this.#specie; }
    get color() { return this.#color; }
    get isWaterType() { return this._isWaterType; }
    get isFlyingType() { return this._isFlyingType; }

    say(text, durationFrames = 85) {
        this.#chatBubbleText = typeof text === 'string' ? text.slice(0, 42) : '';
        this.#chatBubbleTimer = Math.max(20, durationFrames);
    }

    update() {
        if (this.awayRaiding || this.insideHouse) { return; }
        if (this.#dragging) {
            const target = Cursor.posScaled.sub(this.#dragOffset);
            const nx = Util.clamp(Math.round(target.x), 0, this.maxPosX);
            const ny = Util.clamp(Math.round(target.y), this.minPosY, this.maxPosY);
            if (Math.hypot(nx - this.#dragStartPos.x, ny - this.#dragStartPos.y) > 3) {
                this.#movedDuringDrag = true;
            }
            this.pos.setXY(nx, ny);
            Game.markSortDirty();
            return;
        }
        if (this.raidExpiresAtMs > 0 && Date.now() >= this.raidExpiresAtMs) {
            this.combatHpPct = null;
            this.active = false;
            this.remove();
            return;
        }
        super.update();
        if (this.#chatBubbleTimer > 0) {
            this.#chatBubbleTimer--;
            if (this.#chatBubbleTimer === 0) { this.#chatBubbleText = ''; }
        }
    }
    get isNocturnal() {
        return PokemonCharacter.NOCTURNAL_SPECIES.has((this.#specie || '').toLowerCase());
    }

    // Constructor
    constructor(name, specie, color, config = {}, config_ai = {}) {
        // Add name & image to config
        config.name = name;
        const spriteName = typeof config.spriteName === 'string'
            ? config.spriteName
            : specie.toLowerCase().replaceAll(' ', '_');
        const spriteSize = typeof config.spriteSize === 'number' ? config.spriteSize : 32;
        const isWildOnly = spriteName === 'meowth' || spriteName === 'golbat';
        const overrideUri = (typeof window !== 'undefined' && window.__spriteUriOverrides)
            ? window.__spriteUriOverrides[spriteName]
            : undefined;
        config.image = overrideUri
            ? overrideUri
            : spriteName.includes('/')
                ? `${spriteName}.png`
                : `${isWildOnly ? 'wild-pokemons' : 'pokemons'}/${spriteName}.png`;
        if (typeof config.size !== 'object') { config.size = new Vec2(spriteSize); }
        if (typeof config.animations !== 'object') { config.animations = PokemonAnimations.DEFAULT; }

        // Create character
        super(config, new PetAI(config_ai));

        // Save pet info
        this.#specie = specie;
        this.#color = color;
        this._isWaterType = (typeof Navigation !== 'undefined' &&
            (Navigation.isWaterSpecies(specie) || Navigation.isWaterSpecies(config.form))) ||
            (Array.isArray(config.types) && config.types.some(t => String(t).toLowerCase() === 'water'));
        this._isFlyingType = typeof Navigation !== 'undefined' &&
            (Navigation.isFlyingSpecies(specie) || Navigation.isFlyingSpecies(config.form));

        // Move towards random point
        this.ai.moveTowardsRandom();

        // Add to pets list
        Game.pets.push(this);
    }

    remove() {
        if (Game.leaderPet === this) { Game.leaderPet = null; }
        super.remove();
        // Remove from pets list
        Game.pets.removeItem(this);
    }

    // Left-click: hearts + dynamic emotion (or drag & drop to move the Pokémon)
    mouseDown(pos) {
        if (Game.isArenaMode || this.insideHouse) { return false; }
        if (!Game.isAction(Action.NONE)) { return false; }
        this.#dragging = true;
        this.#dragOffset = pos.sub(this.pos);
        this.#dragStartPos = new Vec2(this.pos.x, this.pos.y);
        this.#movedDuringDrag = false;
        return true;
    }

    mouseUp(pos) {
        const wasDragging = this.#dragging;
        this.#dragging = false;
        if (Game.isArenaMode || this.insideHouse) { return true; }
        if (wasDragging && this.#movedDuringDrag) {
            if (!this.isWaterType && typeof Game.isInWater === 'function' && Game.isInWater(this.pos.x, this.pos.y, this.size.x, this.size.y)) {
                this.pos.setXY(this.#dragStartPos.x, this.#dragStartPos.y);
                Game.showMessage('Non-Water Pokémon cannot be placed in water!');
            } else {
                this.ai?.setState?.(AI.IDLE);
            }
            return true;
        }
        this.ai.click();
        if (typeof ParticleSystem !== 'undefined') {
            ParticleSystem.emit('heart', this.pos.x + this.size.x / 2, this.pos.y + 4, 4);
        }
        if (typeof window.FarmFX !== 'undefined') {
            window.FarmFX.spawnEmote(this.pos.x + 14, this.pos.y, 'heart');
            window.FarmFX.spawnDust(this.pos.x + 14, this.pos.y + 24, 3);
        }
        const idx = Game.pets.indexOf(this);
        const card = (typeof pokemonStatsList !== 'undefined' && idx >= 0) ? pokemonStatsList[idx] : null;
        const moodChoice = (() => {
            if (card && (card.stamina ?? 100) < 25) { return { mood: PetMoods.SLEEPY, text: '💤' }; }
            if (card && (card.friendship ?? 50) < 25) { return { mood: PetMoods.ANGRY, text: '💢' }; }
            if (card && (card.hunger ?? 100) < 30) { return { mood: PetMoods.SAD, text: '💧' }; }
            const r = Math.random();
            if (r < 0.14) { return { mood: PetMoods.SAD, text: '💧' }; }
            if (r < 0.24) { return { mood: PetMoods.ANGRY, text: '💢' }; }
            if (r < 0.36) { return { mood: PetMoods.EXCLAMATION, text: '!' }; }
            if (r < 0.68) { return { mood: PetMoods.HEART, text: '♥' }; }
            return { mood: PetMoods.MUSIC, text: '♪' };
        })();
        if (this.ai && typeof this.ai.playWithFriend === 'function') {
            this.ai.playWithFriend(moodChoice.mood);
        }
        this.say(moodChoice.text, 45);
        if (idx >= 0 && typeof vscode !== 'undefined') {
            vscode.postMessage({ type: 'pet_affection', index: idx });
        }
        return true;
    }

    draw(ctx, options = {}) {
        if (this.insideHouse) { return; }
        const inWater = this.isWaterType && typeof Game.isInWater === 'function' && Game.isInWater(this.pos.x, this.pos.y, this.size.x, this.size.y);
        const pType = String(this.type || this.element || '').toLowerCase();
        const isFloater = pType === 'psychic' || pType === 'dragon' || pType === 'ghost' || pType === 'flying';
        const swimBob = inWater ? (3.5 + Math.sin((Game.frames || 0) * 0.16) * 1.1) : 0;
        const hoverY = (!inWater && isFloater) ? (-2.2 + Math.sin((Game.frames || 0) * 0.12) * 1.4) : 0;
        const strideSquash = (!inWater && this.isMoving) ? Math.sin((Game.frames || 0) * 0.35) * 0.045 : 0;
        const idleBreath = (!this.isMoving && !this.sleeping && !inWater) ? Math.sin((Game.frames || 0) * 0.08) * 0.025 : 0;
        const drawPos = (this.hitShakeX !== 0 || this.dodgeOffsetY !== 0 || hoverY !== 0 || swimBob !== 0)
            ? new Vec2(this.pos.x + (this.hitShakeX || 0), this.pos.y + (this.dodgeOffsetY || 0) + hoverY + swimBob)
            : this.pos;
        const sx = 1 - idleBreath - strideSquash;
        const sy = 1 + idleBreath + strideSquash;

        ctx.save();
        if (inWater) {
            // Submerge lower body cleanly at the waterline so Pokemon bathe/swim instead of walking on water
            const waterLineY = Math.round(this.pos.y + this.size.y * 0.72);
            ctx.beginPath();
            ctx.rect(drawPos.x - 8, drawPos.y - 12, this.size.x + 16, Math.max(8, waterLineY - (drawPos.y - 12)));
            ctx.clip();
        }
        if (Math.abs(idleBreath) > 0.002 || Math.abs(strideSquash) > 0.002) {
            const cx = drawPos.x + this.size.x / 2;
            const by = drawPos.y + this.size.y;
            ctx.translate(cx, by);
            ctx.scale(sx, sy);
            ctx.translate(-cx, -by);
        }
        super.draw(ctx, { ...options, pos: drawPos });
        ctx.restore();

        // Subtle landing dust when walking on dry land
        if (!inWater && this.isMoving && (Game.frames % 14) === 0 && typeof ParticleSystem !== 'undefined') {
            ParticleSystem.emit('dust', this.pos.x + this.size.x / 2, this.pos.y + this.size.y - 1, 1);
        }

        if (Game.leaderPet === this) {
            const lx = Math.round(this.pos.x + this.size.x / 2);
            const ly = Math.max(2, Math.round(this.pos.y - 4));
            ctx.fillStyle = '#ffd43b';
            ctx.fillRect(lx - 2, ly, 5, 1);
            ctx.fillRect(lx, ly - 2, 1, 5);
            ctx.fillStyle = '#fff3bf';
            ctx.fillRect(lx, ly, 1, 1);
        }

        if (inWater) {
            const cx = Math.round(this.pos.x + this.size.x / 2);
            const cy = Math.round(this.pos.y + this.size.y * 0.72);
            const pulse = (Game.frames % 16) / 16;
            ctx.save();
            ctx.strokeStyle = `rgba(186, 230, 253, ${(0.85 - pulse * 0.5).toFixed(2)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.ellipse(cx, cy, 6 + pulse * 5, 2.2 + pulse * 1.4, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
            ctx.beginPath();
            ctx.ellipse(cx, cy, 10 + (1 - pulse) * 3, 3.2, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
            if ((Game.frames % 18) === 0 && typeof ParticleSystem !== 'undefined') {
                ParticleSystem.emit('splash', cx, cy, 2);
            }
        }

        if (typeof this.combatHpPct === 'number') {
            const pct = Math.max(0, Math.min(100, this.combatHpPct));
            const bw = 24;
            const bx = Math.round(this.pos.x + this.size.x / 2 - bw / 2);
            const by = Math.max(1, Math.round(this.pos.y - 6));
            ctx.save();
            ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
            ctx.fillRect(bx, by, bw, 4);
            ctx.fillStyle = pct > 50 ? '#2ecc71' : (pct > 25 ? '#f1c40f' : '#e74c3c');
            ctx.fillRect(bx + 1, by + 1, Math.round(((bw - 2) * pct) / 100), 2);
            ctx.restore();
        }

        if (this.flowBuffUntilMs > Date.now()) {
            ctx.save();
            ctx.strokeStyle = 'rgba(241, 196, 15, 0.75)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(this.pos.x + this.size.x / 2, this.pos.y + this.size.y / 2, Math.max(8, this.size.x * 0.45), 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        if (this.carryingWood) {
            const lx = Math.round(this.pos.x + this.size.x / 2 - 4);
            const ly = Math.round(this.pos.y - 3);
            ctx.fillStyle = '#8b5a2b';
            ctx.fillRect(lx, ly, 8, 4);
            ctx.fillStyle = '#d2b48c';
            ctx.fillRect(lx + 6, ly + 1, 2, 2);
        }

        if (this.isShiny) {
            const phase = Math.floor(Game.frames / 6) % 4;
            const sx = Math.round(this.pos.x + 4 + ((phase * 7) % Math.max(8, this.size.x - 8)));
            const sy = Math.round(this.pos.y + 2 + ((phase * 5) % Math.max(8, this.size.y - 10)));
            ctx.fillStyle = '#ffd700';
            ctx.fillRect(sx - 1, sy, 3, 1);
            ctx.fillRect(sx, sy - 1, 1, 3);
        }

        if (this.ai && typeof this.ai.drawMood === 'function') {
            this.ai.drawMood(ctx);
        }

        const hasHpBar = typeof this.combatHpPct === 'number';
        const hasChat = this.#chatBubbleTimer > 0 && Boolean(this.#chatBubbleText);
        const roleBadge = this.isRaider
            ? { label: '★', bg: 'rgba(15, 23, 42, 0.90)', border: '#facc15', text: '#facc15' }
            : this.isBossSlayer
                ? { label: '⚡', bg: 'rgba(15, 23, 42, 0.90)', border: '#a855f7', text: '#e879f9' }
                : this.isGymDefender
                    ? { label: '🛡', bg: 'rgba(15, 23, 42, 0.90)', border: '#38bdf8', text: '#38bdf8' }
                    : (this.raiderLabel ? { label: this.raiderLabel, bg: 'rgba(15, 23, 42, 0.90)', border: '#facc15', text: '#facc15' } : null);
        if (roleBadge) {
            ctx.save();
            ctx.font = '7px monospace';
            const padX = 3;
            const tw = Math.min(110, Math.ceil(ctx.measureText(roleBadge.label).width) + padX * 2);
            const bx = Math.max(1, Math.round(this.pos.x + this.size.x / 2 - tw / 2));
            const by = Math.max(1, Math.round(this.pos.y - (hasHpBar ? 19 : 13)));
            ctx.fillStyle = roleBadge.bg;
            ctx.fillRect(bx, by, tw, 11);
            ctx.strokeStyle = roleBadge.border;
            ctx.strokeRect(bx + 0.5, by + 0.5, tw - 1, 10);
            ctx.fillStyle = roleBadge.text;
            ctx.fillText(roleBadge.label, bx + padX, by + 8, tw - padX * 2);
            ctx.restore();
        }
        if (hasChat) {
            ctx.save();
            ctx.font = '7px monospace';
            const padX = 3;
            const tw = Math.min(110, Math.ceil(ctx.measureText(this.#chatBubbleText).width) + padX * 2);
            const bx = Math.max(1, Math.round(this.pos.x + this.size.x / 2 - tw / 2));
            const offset = (this.raiderLabel ? 12 : 0) + (hasHpBar ? 19 : 13);
            const by = Math.max(1, Math.round(this.pos.y - offset));
            ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
            ctx.fillRect(bx, by, tw, 11);
            ctx.strokeStyle = '#2c3e50';
            ctx.strokeRect(bx + 0.5, by + 0.5, tw - 1, 10);
            ctx.fillStyle = '#1e272e';
            ctx.fillText(this.#chatBubbleText, bx + padX, by + 8, tw - padX * 2);
            ctx.restore();
        }
    }

    moveTowardsBall(pos) {
        const halfW = Math.floor(this.size.x / 2);
        const halfH = Math.floor(this.size.y / 2);
        const target = new Vec2(
            Util.clamp(pos.x - halfW, 0, this.maxPosX),
            Util.clamp(pos.y - halfH, 0, this.maxPosY)
        );
        this.ai.moveTowards(target, true);
    }
}

class Pokemon extends PokemonCharacter {

    #form = '';
    #generation = '';
    #nature = 'Curious';
    #isShiny = false;

    get form() { return this.#form; }
    get generation() { return this.#generation; }
    get nature() { return this.#nature; }
    get isShiny() { return this.#isShiny; }

    constructor(name, specie, generation, form, sprite, spriteSize = 32, nature = 'Curious', isShiny = false) {
        const size = spriteSize === 48 ? 48 : 32;

        const config = {
            spriteName: sprite,
            spriteSize: size,
            size: new Vec2(size),
            animations: PokemonAnimations.DEFAULT,
        };

        super(name, specie, generation, config, {});

        this.#form = form;
        this.#generation = generation;
        if (typeof nature === 'string' && nature.length > 0) {
            this.#nature = nature;
        }
        this.#isShiny = Boolean(isShiny);
        if (typeof Navigation !== 'undefined' && Navigation.isWaterSpecies(form)) {
            this._isWaterType = true;
        }
        if (typeof Navigation !== 'undefined' && Navigation.isFlyingSpecies(form)) {
            this._isFlyingType = true;
        }
    }

}