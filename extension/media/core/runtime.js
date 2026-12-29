class Animation {

    //Animation info (temporal)
    #frame = 0;
    #counter = 0;
    #finished = false;

    get finished() { return this.#finished; };

    //Animation info (permanent)
    #frames = [];
    #speed = 5;   //Duration of each frame

    //Animation options
    #loop = true;           //Loop animation
    #flip = false;          //Flip sprite
    #pixelOffset = false;   //Use pixels instead of object size for the offset

    get loop() { return this.#loop; };
    get flip() { return this.#flip; };
    get pixelOffset() { return this.#pixelOffset; };


    //State
    constructor(frames, speed, config) {
        //Animation info
        this.#frames = frames;
        this.#speed = speed;

        //Check config
        if (typeof config === 'object') {
            if (typeof config.loop === 'boolean') { this.#loop = config.loop; }
            if (typeof config.flip === 'boolean') { this.#flip = config.flip; }
            if (typeof config.pixelOffset === 'boolean') { this.#pixelOffset = config.pixelOffset; }
        }

        //Reset current info
        this.reset();
    }

    reset() {
        //Reset current info
        this.#frame = 0;
        this.#counter = 0;
        this.#finished = false;
    }

    update() {
        //Not finished
        if (!this.finished) {
            //Add one to counter
            this.#counter++;

            //Check if counter finished
            if (this.#counter >= this.#speed) {
                //Counter finished -> Reset it
                this.#counter = 0;

                //Next frame
                if (!this.#loop && this.#frame >= this.#frames.length - 1) {
                    //Already in last frame & not looping -> Finish animation
                    this.#finished = true;
                } else {
                    //Next frame
                    this.#frame++;
                    if (this.#frame >= this.#frames.length) { this.#frame = 0; }
                }
            }
        }

        //Return animation frame data (raw array [x, y] to avoid Vec2 allocation)
        return this.#frames[this.#frame];
    }

}

//Shared sprite-sheet image cache - many objects reuse the same sheet
//(e.g. dozens of ground tiles all point at decoration.png), so keep one
//Image per file instead of one per object.
const SpriteImageCache = new Map();

function detectWalkSheetCols(image, w, h, fh) {
    try {
        const probe = document.createElement('canvas');
        probe.width = w;
        probe.height = h;
        const pctx = probe.getContext('2d', { willReadFrequently: true });
        if (!pctx) { return Math.max(1, Math.round(w / fh)); }
        pctx.drawImage(image, 0, 0);
        const data = pctx.getImageData(0, 0, w, h).data;
        const emptyX = new Uint8Array(w);
        for (let x = 0; x < w; x++) {
            let empty = 1;
            for (let y = 0; y < h; y++) {
                if (data[(y * w + x) * 4 + 3] > 0) {
                    empty = 0;
                    break;
                }
            }
            emptyX[x] = empty;
        }
        const maxCols = Math.min(16, Math.floor(w / 16));
        for (let cols = maxCols; cols >= 2; cols--) {
            if (w % cols !== 0) { continue; }
            const fw = w / cols;
            let allClear = true;
            for (let k = 1; k < cols; k++) {
                const bx = k * fw;
                if (!emptyX[bx] && !emptyX[bx - 1]) {
                    allClear = false;
                    break;
                }
            }
            if (allClear) { return cols; }
        }
    } catch {
        // Fallback if tainted canvas prevents pixel readback
    }
    return Math.max(1, Math.round(w / fh));
}

function getSpriteImage(src) {
    let image = SpriteImageCache.get(src);
    if (!image) {
        image = new Image();
        if (/^https?:/i.test(src)) {
            image.crossOrigin = 'anonymous';
        }
        image.addEventListener('load', () => {
            if (image._normalized) { return; }
            // Only normalize Pokémon character walk-anim sheets — never decoration.png, plants.png, UI, or backgrounds.
            if (/(decoration|plants|ui\/|backgrounds\/)/i.test(src)) { return; }
            const w = image.naturalWidth;
            const h = image.naturalHeight;
            // Normalize 8-row PMDCollab Walk-Anim.png sheets into 4x12 at native 1:1 pixel resolution
            if (w > 0 && h > 0 && h % 8 === 0 && w * 12 !== h * 4) {
                image._normalized = true;
                const fh = Math.max(1, Math.floor(h / 8));
                const cols = detectWalkSheetCols(image, w, h, fh);
                const fw = Math.max(1, Math.floor(w / cols));
                const sz = Math.max(32, fw, fh);
                const offX = Math.floor((sz - fw) / 2);
                const offY = sz - fh;
                const canvas = document.createElement('canvas');
                canvas.width = sz * 4;
                canvas.height = sz * 12;
                const ctx = canvas.getContext('2d');
                if (ctx) {
                    ctx.imageSmoothingEnabled = false;
                    for (let r = 0; r < 8; r++) {
                        for (let c = 0; c < 4; c++) {
                            ctx.drawImage(image, (c % cols) * fw, r * fh, fw, fh, c * sz + offX, r * sz + offY, fw, fh);
                        }
                    }
                    for (const er of [8, 9, 10, 11]) {
                        for (let c = 0; c < 4; c++) {
                            const sc = er >= 10 ? 0 : (c % cols);
                            ctx.drawImage(image, sc * fw, 0, fw, fh, c * sz + offX, er * sz + offY, fw, fh);
                        }
                    }
                    image._normalizedCellSize = sz;
                    image.src = canvas.toDataURL('image/png');
                }
            }
        });
        image.src = src;
        SpriteImageCache.set(src, image);
    }
    return image;
}

//Reusable draw options for pixel-perfect hit tests (avoids per-test allocation)
const ALPHA_TEST_DRAW_OPTIONS = { pos: new Vec2() };

//Game objects
class GameObject {

    //Object
    #active = true;
    #name = 'GameObject';

    get active() { return this.#active; }
    set active(value) { this.#active = Boolean(value); }
    get name() { return this.#name; }
    set name(value) { if (typeof value === 'string') this.#name = value; }

    //Position & Size
    #pos = new Vec2();
    #size = new Vec2(16);

    get pos() { return this.#pos; }
    get size() { return this.#size; }

    //Clicks
    #clickable = true;

    get clickable() { return this.#clickable; }

    //Rendering (sorting)
    #sortingLayer = 0;

    get sortingLayer() { return this.#sortingLayer; }
    get sortingOrder() { return this.pos.y + this.size.y; }

    //Rendering (sprite sheet)
    #image = new Image();               //Image containing the sprite sheet
    #spriteOffset = new Vec2();         //Offset for sprites inside a sprite sheet
    #spriteSheetOffset = new Vec2();    //Offset for images with multiple sprite sheets

    get image() { return this.#image; }
    get spriteOffset() { return this.#spriteOffset; }
    get spriteSheetOffset() { return this.#spriteSheetOffset; }

    //Animations
    #animations = {};                   //Object of animations with their names as keys
    #animation;                         //Currently selected animation

    get animations() { return this.#animations; }
    get animation() { return this.#animation; }


    //Constructor
    constructor(config = {}) {
        //Apply config
        this.#applyConfig(config);

        //Add to game objects list
        Game.objects.push(this);
        Game.markSortDirty();
    }

    #applyConfig(config) {
        //Check config
        if (typeof config !== 'object') { return; }

        //Object
        if (typeof config.active === 'boolean') { this.#active = config.active; }
        if (typeof config.name === 'string') { this.#name = config.name; }

        //Position & size (cloned - presets share Vec2 instances, and mutating
        //an aliased vector would write through to every object using the preset)
        if (typeof config.pos === 'object') { this.#pos = new Vec2(config.pos); }
        if (typeof config.size === 'object') { this.#size = new Vec2(config.size); }

        //Clicks
        if (typeof config.clickable === 'boolean') { this.#clickable = config.clickable; }

        //Rendering (sorting)
        if (typeof config.sortingLayer === 'number') { this.#sortingLayer = config.sortingLayer; }

        //Rendering (sprite sheet)
        if (typeof config.image === 'string') {
            const imgSrc = /^(https?:|vscode-webview-resource:|data:)/i.test(config.image)
                ? config.image
                : `${Game.mediaURI}sprites/${config.image}`;
            this.#image = getSpriteImage(imgSrc);
        }
        if (typeof config.spriteOffset === 'object') { this.#spriteOffset = new Vec2(config.spriteOffset); }
        if (typeof config.spriteSheetOffset === 'object') { this.#spriteSheetOffset = new Vec2(config.spriteSheetOffset); }

        //Animation
        if (typeof config.animations === 'object') { this.#animations = config.animations; }
    }

    remove() {
        //Remove from objects list
        Game.objects.removeItem(this);
        Game.markSortDirty();
    }

    setActive(active) {
        //Invalid value
        if (typeof active !== 'boolean') { return; }

        //Set active
        this.#active = active;
    }

    //Update
    update() {
        //Update animation sprite offset (inline to avoid Vec2 allocation per frame)
        if (this.#animation) {
            const frame = this.#animation.update();
            if (this.#animation.pixelOffset) {
                this.#spriteOffset.x = frame[0];
                this.#spriteOffset.y = frame[1];
            } else {
                this.#spriteOffset.x = frame[0] * this.size.x;
                this.#spriteOffset.y = frame[1] * this.size.y;
            }
        }
    }

    //Clicks
    isValidMousePos(pos) {
        //Not clickable
        if (!this.clickable) { return false; }

        //Check if clicked inside bounding box
        if (!this.isPosInBounds(pos)) { return false; }

        //Check if clicked on transparent pixel
        if (!this.isPosInSprite(pos, Game.canvasAlphaTest, Game.contextAlphaTest)) { return false; }

        //Valid 
        return true;
    }

    isPosInBounds(pos) {
        //Return true if pos is inside bounding box
        return pos.x >= this.pos.x && pos.x <= this.pos.x + this.size.x && pos.y >= this.pos.y && pos.y <= this.pos.y + this.size.y;
    }

    isPosInSprite(pos, canvas, ctx) {
        //Get relative click position
        const relPos = pos.sub(this.pos);  

        //Resize canvas only when needed (avoids GPU flush)
        if (canvas.width < this.size.x || canvas.height < this.size.y) {
            canvas.width = Math.max(canvas.width, this.size.x);
            canvas.height = Math.max(canvas.height, this.size.y);
        }
        
        //Clear canvas & draw object at origin
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        this.draw(ctx, ALPHA_TEST_DRAW_OPTIONS);

        //Get pixel at pos & check alpha
        const pixelData = ctx.getImageData(relPos.x, relPos.y, 1, 1).data;
        return pixelData[3] !== 0;
    }

    checkMouseDown(clickPos) {
        //Check if mouse pos is valid
        if (!this.isValidMousePos(clickPos)) { return false; }
        
        //Mouse down event
        return this.mouseDown(clickPos);
    }

    checkMouseUp(clickPos) {
        //Check if mouse pos is valid
        if (!this.isValidMousePos(clickPos)) { return false; }
        
        //Click event
        return this.mouseUp(clickPos);
    }
    
    mouseDown(pos) {
        //Mouse down was consumed
        return true;
    }

    mouseUp(pos) {
        //Mouse up was consumed
        return true;
    }

    //Rendering
    draw(ctx, options = {}) {
        if (!this.image || !this.image.complete || this.image.naturalWidth === 0) { return; }
        //Get info
        const pos = (typeof options.pos === 'object' ? options.pos : this.pos);
        const drawX = Math.round(pos.x);
        const drawY = Math.round(pos.y);
        const cellSize = this.image?._normalizedCellSize;
        const texScale = (typeof cellSize === 'number' && cellSize > 0 && this.size.x > 0)
            ? (cellSize / this.size.x)
            : ((typeof this.spriteAtlasScale === 'number' && this.spriteAtlasScale > 1 && /_hd\.png/i.test(this.image.src || ''))
                ? this.spriteAtlasScale
                : 1);
        const srcX = (this.spriteSheetOffset.x + this.spriteOffset.x) * texScale;
        const srcY = (this.spriteSheetOffset.y + this.spriteOffset.y) * texScale;
        const srcW = this.size.x * texScale;
        const srcH = this.size.y * texScale;

        //Draw subtle shadow under large characters (48px / legendaries)
        if (this.isCharacter && this.size.x >= 48 && options !== ALPHA_TEST_DRAW_OPTIONS) {
            ctx.save();
            ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
            ctx.beginPath();
            ctx.ellipse(drawX + this.size.x * 0.5, drawY + this.size.y - 3, this.size.x * 0.34, 4, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        //Flip sprite
        if (this.animation?.flip) {
            ctx.save();
            ctx.translate(drawX + this.size.x, drawY);
            ctx.scale(-1, 1);
            ctx.drawImage(
                this.image,
                srcX, srcY, srcW, srcH,
                0, 0,
                this.size.x, this.size.y
            );
            ctx.restore();
        } else {
            //Draw sprite directly (no save/restore needed)
            ctx.drawImage(
                this.image,
                srcX, srcY, srcW, srcH,
                drawX, drawY,
                this.size.x, this.size.y
            );
        }
    }

    //Animations
    animate(name, force) {
        //Not an animation
        if (typeof this.animations[name] !== 'object') { return; }

        //Fix force animation
        if (typeof force !== 'boolean') { force = false; }

        //Get animation
        let animation = this.animations[name];
        if (Array.isArray(animation)) { animation = animation[Util.randomExclusive(animation.length)]; }

        //Change current animation & reset it
        if (animation === this.animation && !force) { return; }
        this.#animation = animation;
        this.animation.reset();
    }

    //Movement
    get minPosX() {
        if (this.isCharacter && typeof Game !== 'undefined' && !Game.isArenaMode && typeof Game.getActiveMovementBounds === 'function') {
            return Game.getActiveMovementBounds().x;
        }
        return 0;
    }
    get maxPosX() {
        if (this.isCharacter && typeof Game !== 'undefined' && !Game.isArenaMode && typeof Game.getActiveMovementBounds === 'function') {
            const b = Game.getActiveMovementBounds();
            return Math.max(this.minPosX, Math.floor(b.x + b.w - this.size.x));
        }
        const w = (typeof Game !== 'undefined' && !Game.isArenaMode && Game.worldSize) ? Game.worldSize.x : Game.windowSizeScaled.x;
        return Math.max(0, Math.floor(w - this.size.x));
    }
    get minPosY() {
        let base = 0;
        if ((this.isCharacter || this.isHouse || this.isGym) && typeof Game !== 'undefined' && typeof Game.getGroundMinY === 'function' && !Game.isArenaMode) {
            base = Math.max(0, Game.getGroundMinY() - Math.floor(this.size.y * 0.55));
        }
        if (this.isCharacter && typeof Game !== 'undefined' && !Game.isArenaMode && typeof Game.getActiveMovementBounds === 'function') {
            return Math.max(base, Game.getActiveMovementBounds().y);
        }
        return base;
    }
    get maxPosY() {
        if (this.isCharacter && typeof Game !== 'undefined' && !Game.isArenaMode && typeof Game.getActiveMovementBounds === 'function') {
            const b = Game.getActiveMovementBounds();
            return Math.max(this.minPosY, Math.floor(b.y + b.h - this.size.y));
        }
        const h = (typeof Game !== 'undefined' && !Game.isArenaMode && Game.worldSize) ? Game.worldSize.y : Game.windowSizeScaled.y;
        return Math.max(0, Math.floor(h - this.size.y));
    }
    get randomPoint() {
        const minX = this.minPosX;
        const maxX = this.maxPosX;
        const minY = this.minPosY;
        const maxY = this.maxPosY;
        if (this.isCharacter && typeof Navigation !== 'undefined') {
            const allowWater = Boolean(this.isWaterType);
            const obstacles = Game.getObstacles(allowWater, Boolean(this.isFlyingType));
            if (typeof Game !== 'undefined' && !Game.isArenaMode) {
                for (let attempt = 0; attempt < 24; attempt++) {
                    const rx = minX + Util.randomInclusive(Math.max(0, maxX - minX));
                    const ry = minY + Util.randomInclusive(Math.max(0, maxY - minY));
                    if (typeof Navigation.collidesAt !== 'function' || !Navigation.collidesAt(rx, ry, this.size.x, this.size.y, obstacles)) {
                        return new Vec2(rx, ry);
                    }
                }
                return new Vec2(
                    minX + Util.randomInclusive(Math.max(0, maxX - minX)),
                    minY + Util.randomInclusive(Math.max(0, maxY - minY)),
                );
            }
            const pt = Navigation.getRandomWalkablePoint(
                this.size.x, this.size.y, maxX, maxY, obstacles,
            );
            return new Vec2(Util.clamp(pt.x, minX, maxX), Util.clamp(pt.y, minY, maxY));
        }
        return new Vec2(
            minX + Util.randomInclusive(Math.max(0, maxX - minX)),
            minY + Util.randomInclusive(Math.max(0, maxY - minY)),
        );
    }

    moveTo(pos, options = {}) {
        //Capture the current position BEFORE clamping: `pos` may alias
        //this.#pos (e.g. moveTo(obj.pos) after a resize), and clamping in
        //place would otherwise make the comparison always report "no move".
        const oldX = this.#pos.x;
        const oldY = this.#pos.y;

        //Clamp new position
        if (!options.ignoreWalls) {
            pos.x = Util.clamp(pos.x, this.minPosX, this.maxPosX);
            pos.y = Util.clamp(pos.y, this.minPosY, this.maxPosY);
        }

        //Check if position changed
        const moved = pos.x !== oldX || pos.y !== oldY;

        //Update position
        this.#pos = pos;

        //Mark sort order dirty if we moved
        if (moved) { Game.markSortDirty(); }

        //Return whether we actually moved
        return moved;
    }

    //Moves by a delta without allocating a new Vec2 (hot path for AI steps)
    moveBy(dx, dy) {
        const curX = this.#pos.x;
        const curY = this.#pos.y;
        let x = Util.clamp(curX + dx, this.minPosX, this.maxPosX);
        let y = Util.clamp(curY + dy, this.minPosY, this.maxPosY);

        if (this.isCharacter && typeof Navigation !== 'undefined') {
            if (!this.isWaterType && typeof Game.isInWater === 'function' && Game.isInWater(x, y, this.size.x, this.size.y)
                && !Game.isInWater(curX, curY, this.size.x, this.size.y)) {
                const canSlideXWater = dx !== 0 && !Game.isInWater(x, curY, this.size.x, this.size.y);
                const canSlideYWater = dy !== 0 && !Game.isInWater(curX, y, this.size.x, this.size.y);
                if (canSlideXWater) {
                    y = curY;
                } else if (canSlideYWater) {
                    x = curX;
                } else {
                    return false;
                }
            }
            const obstacles = Game.getObstacles(Boolean(this.isWaterType), Boolean(this.isFlyingType));
            if (obstacles.length > 0) {
                const w = this.size.x;
                const h = this.size.y;
                const curOverlap = Navigation.overlapAreaAt(curX, curY, w, h, obstacles);
                const nextOverlap = Navigation.overlapAreaAt(x, y, w, h, obstacles);

                // Block if moving into an obstacle from clear ground, or deepening an existing overlap
                if ((curOverlap === 0 && nextOverlap > 0) || (curOverlap > 0 && nextOverlap > curOverlap + 4)) {
                    // Try sliding along X or Y independently
                    const canSlideX = dx !== 0 && !Navigation.collidesAt(x, curY, w, h, obstacles);
                    const canSlideY = dy !== 0 && !Navigation.collidesAt(curX, y, w, h, obstacles);
                    if (canSlideX) {
                        y = curY;
                    } else if (canSlideY) {
                        x = curX;
                    } else {
                        return false;
                    }
                }
            }
        }

        const moved = x !== curX || y !== curY;
        this.#pos.setXY(x, y);
        if (moved) { Game.markSortDirty(); }
        return moved;
    }

    respawn() {
        //Move to random point
        this.moveTo(this.randomPoint);
    }

}

//Ball object
class Ball extends GameObject {

    //Constructor
    constructor(config = {}) {
        //Object
        config.active = false;
        config.name = 'Ball';

        //Size, rendering & animations
        config.size = new Vec2(10, 20);
        config.image = `ball.png`;
        config.animations = {
            'bounce': new Animation(
                [[0, 0], [0, 2], [0, 4], [0, 6], [0, 9], [0, 6], [0, 4], [0, 2], [0, 0], [0, 2], [0, 4], [0, 2], [0, 0], [0, 2], [0, 0]],
                1,
                { loop: false, pixelOffset: true }
            )
        };
        
        //Create object
        super(config);
    }

    setActive(active) {
        super.setActive(active);

        //Bounce when the ball lands (not when it is hidden)
        if (active) { this.animate('bounce', true); }
    }

    //Pokemons
    onReached() {
        //Tell pokemons to stop moving towards the ball
        for (const pokemon of Game.pets) {
            if (pokemon.ai.state === PetAI.MOVE_BALL) {
                pokemon.ai.setState(AI.IDLE);
            }
        }

        //Hide ball
        this.setActive(false);
    }

}

//Captured Pokeball resting on the garden floor
class CapturedPokeball extends GameObject {

    #ballId = '';
    #petData = null;
    #ballType = 'poke';
    #dragging = false;
    #dragOffset = new Vec2();
    #dragStartPos = new Vec2();
    #movedDuringDrag = false;

    get isCapturedBall() { return true; }
    get ballId() { return this.#ballId; }
    get petData() { return this.#petData; }
    get ballType() { return this.#ballType; }

    constructor(ballData) {
        super({
            active: true,
            name: ballData.pet?.name ?? 'Poké Ball',
            pos: new Vec2(ballData.x ?? 40, ballData.y ?? 40),
            size: new Vec2(10, 20),
            image: 'ball.png',
            animations: {
                'idle': new Animation([[0, 0], [0, 2], [0, 0]], 18, { loop: true, pixelOffset: true }),
            },
        });
        this.#ballId = ballData.id;
        this.#petData = ballData.pet;
        this.#ballType = ballData.ballType ?? 'poke';
        this.animate('idle', true);
    }

    draw(ctx, options = {}) {
        if (this.#ballType === 'prismatic') {
            ctx.save();
            ctx.filter = 'hue-rotate(245deg) saturate(1.8) brightness(1.15)';
            super.draw(ctx, options);
            ctx.restore();
            const pos = (typeof options.pos === 'object' ? options.pos : this.pos);
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(Math.round(pos.x) + 3, Math.round(pos.y) + 1, 4, 2);
            return;
        }
        super.draw(ctx, options);
        if (this.#ballType === 'poke') { return; }
        const pos = (typeof options.pos === 'object' ? options.pos : this.pos);
        const x = Math.round(pos.x);
        const y = Math.round(pos.y);
        // Subtle pixel-art cap tint to distinguish Great / Ultra / Master Balls
        ctx.fillStyle = this.#ballType === 'master' ? '#9b59b6'
            : this.#ballType === 'ultra' ? '#f1c40f'
            : '#3498db';
        ctx.fillRect(x + 3, y + 1, 4, 2);
    }

    update() {
        super.update();
        if (!this.#dragging) { return; }
        const target = Cursor.posScaled.sub(this.#dragOffset);
        const bounds = (!Game.isArenaMode && Game.worldSize) ? Game.worldSize : Game.windowSizeScaled;
        const nx = Util.clamp(Math.round(target.x), 0, Math.max(0, bounds.x - this.size.x));
        const ny = Util.clamp(Math.round(target.y), 0, Math.max(0, bounds.y - this.size.y));
        if (Math.hypot(nx - this.#dragStartPos.x, ny - this.#dragStartPos.y) > 3) {
            this.#movedDuringDrag = true;
        }
        this.pos.x = nx;
        this.pos.y = ny;
    }

    mouseDown(pos) {
        if (!Game.isAction(Action.NONE) && !Game.isAction(Action.DECOR)) { return false; }
        this.#dragging = true;
        this.#dragOffset = pos.sub(this.pos);
        this.#dragStartPos = new Vec2(this.pos.x, this.pos.y);
        this.#movedDuringDrag = false;
        return true;
    }

    mouseUp(pos) {
        const wasDragging = this.#dragging;
        this.#dragging = false;
        if (!Game.isAction(Action.NONE) && !Game.isAction(Action.DECOR)) { return false; }
        if (wasDragging && this.#movedDuringDrag) {
            vscode.postMessage({
                type: 'move_captured_ball',
                id: this.#ballId,
                x: Math.round(this.pos.x),
                y: Math.round(this.pos.y),
            });
            Game.showMessage('Poké Ball moved!');
            return true;
        }
        if (Game.isAction(Action.NONE) && typeof openCapturedBallMenu === 'function') {
            openCapturedBallMenu(this);
        }
        return true;
    }

}

//Pokemon House object (pixel-art shelter built by/for Pokemon)
class PokemonHouseObject extends GameObject {

    #houseId = '';
    #ownerName = '';
    #style = 'wood';
    #progress = 0;
    #level = 1;
    #ownerSpecie = '';
    #moving = false;
    #moveOffset = null;
    #beforeMovePos = null;
    occupiedByPet = false;
    occupiedUntilMs = 0;

    get isHouse() { return true; }
    get moving() { return this.#moving; }
    get houseId() { return this.#houseId; }
    get ownerName() { return this.#ownerName; }
    get ownerSpecie() { return this.#ownerSpecie; }
    get style() { return this.#style; }
    get progress() { return this.#progress; }
    set progress(val) { this.#progress = Math.max(0, Math.min(100, val)); }
    get level() { return this.#level; }

    constructor(houseData) {
        super({
            active: true,
            name: `${houseData.ownerName}'s House`,
            pos: new Vec2(houseData.x ?? 48, houseData.y ?? 48),
            size: new Vec2(32, 32),
        });
        this.#houseId = houseData.id;
        this.#ownerName = houseData.ownerName ?? 'Pokemon';
        this.#ownerSpecie = houseData.ownerSpecie ?? '';
        this.#style = houseData.style ?? 'wood';
        this.#progress = houseData.progress ?? 0;
        this.#level = Math.max(1, Math.min(3, houseData.level ?? 1));
    }

    isPosInSprite(pos, canvas, ctx) {
        // Houses are drawn procedurally on canvas; bounding box hit is exact enough
        return this.isPosInBounds(pos);
    }

    mouseDown(pos) {
        if (!Game.isAction(Action.DECOR) || DecorMode.action !== DecorMode.ACTION_MOVE) { return false; }
        this.#moving = true;
        this.#moveOffset = pos.sub(this.pos);
        this.#beforeMovePos = this.pos.clone();
        return true;
    }

    stopDragging() {
        if (!this.#moving) { return; }
        this.#moving = false;
        this.#moveOffset = null;
        if (typeof Game.invalidateObstacles === 'function') { Game.invalidateObstacles(); }
        if (!this.#beforeMovePos || Math.round(this.pos.x) !== Math.round(this.#beforeMovePos.x) || Math.round(this.pos.y) !== Math.round(this.#beforeMovePos.y)) {
            if (typeof vscode !== 'undefined') {
                vscode.postMessage({ type: 'move_house', id: this.#houseId, x: Math.round(this.pos.x), y: Math.round(this.pos.y) });
            }
        }
        this.#beforeMovePos = null;
    }

    update() {
        if (!this.#moving || !this.#moveOffset) { return; }
        const raw = Cursor.posScaled.sub(this.#moveOffset);
        const bounds = (!Game.isArenaMode && Game.worldSize) ? Game.worldSize : Game.windowSizeScaled;
        const maxX = Math.max(16, (bounds?.x || 480) - this.size.x);
        const maxY = Math.max(24, (bounds?.y || 260) - this.size.y);
        const groundMin = typeof Game.getGroundMinY === 'function'
            ? Math.max(16, Game.getGroundMinY() - Math.floor(this.size.y * 0.35))
            : 16;
        const sx = Math.max(0, Math.min(maxX, Math.round(raw.x / 8) * 8));
        const sy = Math.max(groundMin, Math.min(maxY, Math.round(raw.y / 8) * 8));
        this.moveTo(new Vec2(sx, sy));
    }

    mouseUp(pos) {
        if (this.#moving) {
            this.stopDragging();
            return true;
        }
        if (!Game.isAction(Action.NONE)) { return false; }
        if (this.#progress < 100) {
            const next = Math.min(100, this.#progress + 25);
            this.#progress = next;
            vscode.postMessage({ type: 'update_house_progress', id: this.#houseId, progress: next });
            Game.showMessage(`Helping build ${this.#ownerName}'s house (${next}%)!`);
            return true;
        }
        if (typeof openHouseMenu === 'function') {
            openHouseMenu(this);
            return true;
        }
        const owner = Game.pets.find(p => p.name === this.#ownerName);
        if (owner) {
            const doorPos = new Vec2(this.pos.x, Math.min(owner.maxPosY, this.pos.y + this.size.y + 4));
            if (typeof owner.ai._navigateTo === 'function') { owner.ai._navigateTo(doorPos, true); }
            else { owner.ai.moveTowards(doorPos); }
            owner.ai.showMood();
            vscode.postMessage({ type: 'pet_rest_in_house', ownerName: this.#ownerName });
        } else {
            Game.showMessage(`${this.#ownerName}'s House`);
        }
        return true;
    }

    draw(ctx, options = {}) {
        const pos = (typeof options.pos === 'object' ? options.pos : this.pos);
        const x = Math.round(pos.x);
        const y = Math.round(pos.y);

        // Ground shadow
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(x + 2, y + 28, 28, 4);

        if (this.#progress < 100) {
            // Construction site
            ctx.fillStyle = '#8b5a2b';
            ctx.fillRect(x + 3, y + 16, 3, 14);
            ctx.fillRect(x + 26, y + 16, 3, 14);
            if (this.#progress >= 30) {
                ctx.fillStyle = '#d2b48c';
                ctx.fillRect(x + 5, y + 18, 22, 12);
            }
            if (this.#progress >= 65) {
                ctx.fillStyle = '#a0522d';
                ctx.fillRect(x + 2, y + 12, 28, 6);
            }
            // Progress bar
            ctx.fillStyle = '#222';
            ctx.fillRect(x + 4, y + 4, 24, 4);
            ctx.fillStyle = '#4cd964';
            ctx.fillRect(x + 5, y + 5, Math.round(22 * (this.#progress / 100)), 2);
            return;
        }

        const isNight = Game.nightOverlayActive;
        const windowColor = (isNight || this.occupiedByPet) ? '#ffd93d' : '#7ec8e3';
        const ownerPet = Game.pets.find(p => p && p.name === this.#ownerName);
        const specieKey = (ownerPet?.specie ?? this.#ownerSpecie ?? '').toLowerCase();
        const typeRoofMap = {
            fire: ['#e74c3c', '#c0392b'],
            water: ['#3498db', '#2980b9'],
            grass: ['#2ecc71', '#27ae60'],
            electric: ['#f1c40f', '#d4ac0d'],
            psychic: ['#9b59b6', '#8e44ad'],
            ice: ['#74b9ff', '#0984e3'],
            dragon: ['#6c5ce7', '#4834d4'],
            dark: ['#34495e', '#2c3e50'],
            fighting: ['#d63031', '#b33939'],
        };
        const inferTypeFromSpecie = (sp) => {
            if (/char|cynda|torchic|chimchar|vulpix|flareon|tepig/.test(sp)) { return 'fire'; }
            if (/squirtle|mudkip|piplup|totodile|vaporeon|oshawott|froakie|lapras/.test(sp)) { return 'water'; }
            if (/bulba|chikorita|treecko|turtwig|leafeon|snivy|chespin/.test(sp)) { return 'grass'; }
            if (/pika|raichu|pichu|jolteon|shinx|lux|mareep/.test(sp)) { return 'electric'; }
            if (/espeon|gardevoir|ralts|abra|mew/.test(sp)) { return 'psychic'; }
            if (/glaceon|snorunt|spheal/.test(sp)) { return 'ice'; }
            if (/dratini|dragon|gible|garchomp/.test(sp)) { return 'dragon'; }
            if (/umbreon|zorua|zoroark|gastly|gengar/.test(sp)) { return 'dark'; }
            if (/riolu|lucario|machop/.test(sp)) { return 'fighting'; }
            return '';
        };
        const elType = inferTypeFromSpecie(specieKey);
        if (this.occupiedByPet && Game.frames % 18 === 0 && typeof ParticleSystem !== 'undefined') {
            ParticleSystem.emit('smoke', x + 23, y + 3, 1);
        }

        if (this.#style === 'tent') {
            // Camping tent
            ctx.fillStyle = '#2e8b57';
            ctx.beginPath();
            ctx.moveTo(x + 16, y + 4);
            ctx.lineTo(x + 30, y + 29);
            ctx.lineTo(x + 2, y + 29);
            ctx.closePath();
            ctx.fill();
            // Flag
            ctx.fillStyle = '#e74c3c';
            ctx.fillRect(x + 16, y + 1, 5, 3);
            // Entrance
            ctx.fillStyle = '#1e272e';
            ctx.beginPath();
            ctx.moveTo(x + 16, y + 15);
            ctx.lineTo(x + 21, y + 29);
            ctx.lineTo(x + 11, y + 29);
            ctx.closePath();
            ctx.fill();
            return;
        }

        const typeColors = typeRoofMap[elType];
        const roofColor = typeColors ? typeColors[0] : (this.#style === 'stone' ? '#4a69bd' : '#d94f3d');
        const roofTrim = typeColors ? typeColors[1] : (this.#style === 'stone' ? '#3b5398' : '#b3392b');
        const wallColor = this.#style === 'stone' ? '#dcdde1' : '#f5e6c8';

        // Walls
        ctx.fillStyle = wallColor;
        ctx.fillRect(x + 4, y + 14, 24, 16);
        // Roof
        ctx.fillStyle = roofColor;
        ctx.fillRect(x + 2, y + 8, 28, 7);
        ctx.fillRect(x + 5, y + 4, 22, 4);
        ctx.fillStyle = roofTrim;
        ctx.fillRect(x + 2, y + 14, 28, 2);
        // Chimney
        ctx.fillStyle = '#7f8c8d';
        ctx.fillRect(x + 22, y + 2, 4, 6);
        // Door
        ctx.fillStyle = '#6f4e37';
        ctx.fillRect(x + 13, y + 20, 7, 10);
        ctx.fillStyle = '#f1c40f';
        ctx.fillRect(x + 18, y + 25, 1, 1);
        // Window
        ctx.fillStyle = windowColor;
        ctx.fillRect(x + 6, y + 18, 5, 5);
        ctx.fillStyle = '#5d4037';
        ctx.fillRect(x + 8, y + 18, 1, 5);
        ctx.fillRect(x + 6, y + 20, 5, 1);

        // Lv.2+ flower box & mailbox
        if (this.#level >= 2) {
            ctx.fillStyle = '#5d4037';
            ctx.fillRect(x + 5, y + 24, 7, 2);
            ctx.fillStyle = '#ff6b81';
            ctx.fillRect(x + 6, y + 23, 2, 1);
            ctx.fillRect(x + 9, y + 23, 2, 1);
            // Mailbox
            ctx.fillStyle = '#7f8c8d';
            ctx.fillRect(x + 29, y + 24, 1, 6);
            ctx.fillStyle = '#e74c3c';
            ctx.fillRect(x + 28, y + 21, 3, 3);
        }

        // Lv.3 animated chimney smoke & golden crest
        if (this.#level >= 3) {
            const puff = Math.floor((Game.frames % 24) / 8);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
            ctx.fillRect(x + 23 + (puff % 2), y - 1 - puff, 2, 2);
            ctx.fillStyle = '#f1c40f';
            ctx.fillRect(x + 15, y + 6, 2, 2);
        }
    }

}

//Pokemon Gym object (Pokémon GO style local training & defense arena)
class PokemonGymObject extends GameObject {

    #gymId = '';
    #gymName = 'Garden Gym';
    #level = 1;
    #assignedPets = [];
    #prestige = 0;
    #wins = 0;
    #medals = 0;
    #moving = false;
    #moveOffset = null;
    #beforeMovePos = null;

    get isGym() { return true; }
    get gymId() { return this.#gymId; }
    get gymName() { return this.#gymName; }
    get level() { return this.#level; }
    get assignedPets() { return this.#assignedPets; }
    get prestige() { return this.#prestige; }
    get wins() { return this.#wins; }
    get medals() { return this.#medals; }

    constructor(gymData) {
        super({
            active: true,
            name: gymData.name ?? 'Garden Gym',
            pos: new Vec2(gymData.x ?? 120, gymData.y ?? 72),
            size: new Vec2(48, 44),
        });
        this.#gymId = gymData.id;
        this.#gymName = gymData.name ?? 'Garden Gym';
        this.#level = Math.max(1, Math.min(3, gymData.level ?? 1));
        this.#assignedPets = Array.isArray(gymData.assignedPets) ? gymData.assignedPets : [];
        this.#prestige = gymData.prestige ?? 0;
        this.#wins = gymData.wins ?? 0;
        this.#medals = gymData.medals ?? 0;
    }

    isPosInSprite(pos, canvas, ctx) {
        return this.isPosInBounds(pos);
    }

    mouseDown(pos) {
        if (!Game.isAction(Action.DECOR) || DecorMode.action !== DecorMode.ACTION_MOVE) { return false; }
        this.#moving = true;
        this.#moveOffset = pos.sub(this.pos);
        this.#beforeMovePos = this.pos.clone();
        return true;
    }

    stopDragging() {
        if (!this.#moving) { return; }
        this.#moving = false;
        this.#moveOffset = null;
        if (typeof Game.invalidateObstacles === 'function') { Game.invalidateObstacles(); }
        if (!this.#beforeMovePos || Math.round(this.pos.x) !== Math.round(this.#beforeMovePos.x) || Math.round(this.pos.y) !== Math.round(this.#beforeMovePos.y)) {
            if (typeof vscode !== 'undefined') {
                vscode.postMessage({ type: 'move_gym', id: this.#gymId, x: Math.round(this.pos.x), y: Math.round(this.pos.y) });
            }
        }
        this.#beforeMovePos = null;
    }

    update() {
        if (!this.#moving || !this.#moveOffset) { return; }
        const raw = Cursor.posScaled.sub(this.#moveOffset);
        const bounds = (!Game.isArenaMode && Game.worldSize) ? Game.worldSize : Game.windowSizeScaled;
        const maxX = Math.max(16, (bounds?.x || 480) - this.size.x);
        const maxY = Math.max(24, (bounds?.y || 260) - this.size.y);
        const groundMin = typeof Game.getGroundMinY === 'function'
            ? Math.max(16, Game.getGroundMinY() - Math.floor(this.size.y * 0.35))
            : 16;
        const x = Util.clamp(Math.round(raw.x), 0, maxX);
        const y = Util.clamp(Math.round(raw.y), groundMin, maxY);
        if (this.pos.x !== x || this.pos.y !== y) {
            this.moveTo(new Vec2(x, y), { ignoreWalls: true });
        }
    }

    mouseUp(pos) {
        if (!Game.isAction(Action.NONE)) { return false; }
        if (typeof openGymMenu === 'function') {
            openGymMenu(this);
            return true;
        }
        Game.showMessage(`${this.#gymName} (Lv.${this.#level})`);
        return true;
    }

    draw(ctx, options = {}) {
        const pos = (typeof options.pos === 'object' ? options.pos : this.pos);
        const x = Math.round(pos.x);
        const y = Math.round(pos.y);

        // Arena shadow (48x44 footprint, visibly larger than 32x32 houses)
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(x + 2, y + 38, 44, 6);

        // Stone base & pillars
        ctx.fillStyle = '#d5dbe5';
        ctx.fillRect(x + 4, y + 17, 40, 23);
        ctx.fillStyle = '#aeb6c4';
        ctx.fillRect(x + 4, y + 17, 5, 23);
        ctx.fillRect(x + 39, y + 17, 5, 23);

        // Arena entrance
        ctx.fillStyle = '#2c3e50';
        ctx.fillRect(x + 18, y + 27, 12, 13);

        // Poké Ball dome roof
        ctx.fillStyle = '#e74c3c';
        ctx.fillRect(x + 6, y + 5, 36, 8);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + 6, y + 13, 36, 6);
        ctx.fillStyle = '#222222';
        ctx.fillRect(x + 6, y + 12, 36, 2);
        ctx.fillStyle = '#f1c40f';
        ctx.fillRect(x + 22, y + 11, 4, 4);

        // Defender indicator dots (up to 3)
        for (let i = 0; i < 3; i++) {
            ctx.fillStyle = i < this.#assignedPets.length ? '#2ecc71' : '#555555';
            ctx.fillRect(x + 16 + i * 6, y + 21, 4, 3);
        }

        // Level & medal badge
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(x + 13, y - 5, 22, 7);
        ctx.fillStyle = '#f1c40f';
        ctx.font = '6px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`GYM ${this.#level}`, x + 24, y);
        ctx.textAlign = 'left';

        // Subtle pixel battery icon when Gym PvP charge is at 100%
        const gcs = (typeof Game !== 'undefined' && Game.gymChargeState) ? Game.gymChargeState : null;
        if (gcs && gcs.ready && this.#assignedPets.length > 0) {
            const bx = x + 18;
            const by = y - 13;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
            ctx.fillRect(bx - 1, by - 1, 13, 7);
            ctx.fillStyle = gcs.waiting ? 'rgba(250, 204, 21, 0.85)' : 'rgba(74, 222, 128, 0.82)';
            ctx.fillRect(bx, by, 10, 5);
            ctx.fillRect(bx + 10, by + 1, 1, 3);
        }
    }

}

//Boss Raid Portal object placed in the garden (32x36 px)
class BossPortalObject extends GameObject {
    #moving = false;
    #moveOffset = null;
    #beforeMovePos = null;

    get isBossPortal() { return true; }
    get moving() { return this.#moving; }

    constructor(data) {
        super({
            active: true,
            name: '⚡ Boss Portal',
            pos: new Vec2(data?.x ?? 180, data?.y ?? 68),
            size: new Vec2(32, 36),
        });
        if (!Array.isArray(Game.bossPortals)) { Game.bossPortals = []; }
        Game.bossPortals.push(this);
    }

    remove() {
        if (Array.isArray(Game.bossPortals)) {
            const idx = Game.bossPortals.indexOf(this);
            if (idx >= 0) { Game.bossPortals.splice(idx, 1); }
        }
        super.remove();
    }

    isPosInSprite(pos) {
        return this.isPosInBounds(pos);
    }

    mouseDown(pos) {
        if (!Game.isAction(Action.DECOR) || DecorMode.action !== DecorMode.ACTION_MOVE) { return false; }
        this.#moving = true;
        this.#moveOffset = pos.sub(this.pos);
        this.#beforeMovePos = this.pos.clone();
        return true;
    }

    stopDragging() {
        if (!this.#moving) { return; }
        this.#moving = false;
        this.#moveOffset = null;
        if (typeof Game.invalidateObstacles === 'function') { Game.invalidateObstacles(); }
        if (!this.#beforeMovePos || Math.round(this.pos.x) !== Math.round(this.#beforeMovePos.x) || Math.round(this.pos.y) !== Math.round(this.#beforeMovePos.y)) {
            if (typeof vscode !== 'undefined') {
                vscode.postMessage({ type: 'move_boss_portal', x: Math.round(this.pos.x), y: Math.round(this.pos.y) });
            }
        }
        this.#beforeMovePos = null;
    }

    update() {
        if (!this.#moving || !this.#moveOffset) { return; }
        const raw = Cursor.posScaled.sub(this.#moveOffset);
        const bounds = (!Game.isArenaMode && Game.worldSize) ? Game.worldSize : Game.windowSizeScaled;
        const maxX = Math.max(16, (bounds?.x || 480) - this.size.x);
        const maxY = Math.max(24, (bounds?.y || 260) - this.size.y);
        const groundMin = typeof Game.getGroundMinY === 'function'
            ? Math.max(16, Game.getGroundMinY() - Math.floor(this.size.y * 0.35))
            : 16;
        this.moveTo(new Vec2(
            Util.clamp(Math.round(raw.x), 0, maxX),
            Util.clamp(Math.round(raw.y), groundMin, maxY),
        ), { ignoreWalls: true });
    }

    mouseUp() {
        if (!Game.isAction(Action.NONE)) { return false; }
        const st = window._wpBossState || { bossName: 'Mewtwo-X', bossCharge: 0, slayers: [] };
        const slayersTxt = Array.isArray(st.slayers) && st.slayers.length ? st.slayers.join(', ') : 'None (assign ⚡ on a Pokémon)';
        Game.showMessage(`⚡ Boss Portal — ${st.bossName}: Charge ${st.bossCharge}% · Slayers: ${slayersTxt}`);
        const badge = document.getElementById('bossMicroBadge');
        if (badge) { badge.hidden = false; }
        return true;
    }

    draw(ctx, options = {}) {
        const pos = (typeof options.pos === 'object' ? options.pos : this.pos);
        const x = Math.round(pos.x);
        const y = Math.round(pos.y);

        // Stone base pedestal
        ctx.fillStyle = '#334155';
        ctx.fillRect(x + 2, y + 28, 28, 7);
        ctx.fillStyle = '#475569';
        ctx.fillRect(x + 4, y + 26, 24, 3);

        // Outer arch pillars
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(x + 4, y + 6, 5, 22);
        ctx.fillRect(x + 23, y + 6, 5, 22);
        ctx.fillRect(x + 6, y + 3, 20, 5);

        // Glowing violet/gold energy vortex
        ctx.fillStyle = '#7e22ce';
        ctx.fillRect(x + 9, y + 8, 14, 18);
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(x + 11, y + 10, 10, 14);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(x + 15, y + 12, 3, 5);
        ctx.fillRect(x + 14, y + 16, 4, 2);
        ctx.fillRect(x + 14, y + 18, 3, 4);

        // Top lightning crest
        ctx.fillStyle = '#facc15';
        ctx.fillRect(x + 14, y + 1, 4, 2);
    }
}

//Pokemon Egg object resting in the garden
class PokemonEggObject extends GameObject {

    #eggId = '';
    #steps = 0;
    #requiredSteps = 5;

    get isEgg() { return true; }
    get eggId() { return this.#eggId; }

    constructor(eggData) {
        super({
            active: true,
            name: 'Pokémon Egg',
            pos: new Vec2(eggData.x ?? 48, eggData.y ?? 48),
            size: new Vec2(14, 16),
        });
        this.#eggId = eggData.id;
        this.#steps = eggData.steps ?? 0;
        this.#requiredSteps = eggData.requiredSteps ?? 5;
    }

    isPosInSprite(pos, canvas, ctx) {
        return this.isPosInBounds(pos);
    }

    mouseUp(pos) {
        if (!Game.isAction(Action.NONE)) { return false; }
        vscode.postMessage({ type: 'warm_egg', id: this.#eggId });
        return true;
    }

    draw(ctx, options = {}) {
        const pos = (typeof options.pos === 'object' ? options.pos : this.pos);
        const wobble = this.#steps >= this.#requiredSteps - 1 && (Game.frames % 16) < 4 ? 1 : 0;
        const x = Math.round(pos.x) + wobble;
        const y = Math.round(pos.y);

        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(x + 2, y + 14, 10, 2);

        // Egg shell
        ctx.fillStyle = '#f7f3e3';
        ctx.fillRect(x + 3, y + 2, 8, 12);
        ctx.fillRect(x + 2, y + 5, 10, 7);
        ctx.fillRect(x + 4, y + 1, 6, 1);

        // Green spots
        ctx.fillStyle = '#4cd964';
        ctx.fillRect(x + 4, y + 4, 2, 2);
        ctx.fillRect(x + 8, y + 8, 3, 2);
        ctx.fillRect(x + 4, y + 10, 2, 1);

        // Hatch progress bar
        ctx.fillStyle = '#222';
        ctx.fillRect(x + 1, y - 3, 12, 2);
        ctx.fillStyle = '#f1c40f';
        ctx.fillRect(x + 1, y - 3, Math.round(12 * (this.#steps / Math.max(1, this.#requiredSteps))), 2);
    }
}

//Cleanable garden weed that grants small gold rewards when cleared
class RaidFlagObject extends GameObject {
    constructor(x, y, petName = 'Raider', targetName = 'Team') {
        super({
            active: true,
            name: 'RaidFlag',
            pos: new Vec2(x, y),
            size: new Vec2(18, 26),
            sortingLayer: 1,
        });
        this.petName = petName;
        this.targetName = targetName;
    }

    draw(ctx) {
        const px = Math.round(this.pos.x + 6);
        const py = Math.round(this.pos.y);
        const wave = Math.round(Math.sin(Game.frames / 6) * 2);

        ctx.save();
        // Pole & base
        ctx.fillStyle = '#6e4b26';
        ctx.fillRect(px, py + 4, 2, 20);
        ctx.fillStyle = '#f1c40f';
        ctx.fillRect(px - 1, py + 2, 4, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(px - 3, py + 23, 8, 2);

        // Waving crimson/gold banner
        ctx.fillStyle = '#c0392b';
        ctx.fillRect(px + 2, py + 4, 11, 7);
        ctx.fillStyle = '#e74c3c';
        ctx.fillRect(px + 3, py + 5 + (wave > 0 ? 1 : 0), 10, 5);
        ctx.fillStyle = '#f1c40f';
        ctx.fillRect(px + 5, py + 6, 3, 3);

        // Label
        const label = `⚔ ${this.petName} → ${this.targetName}`;
        ctx.font = '7px monospace';
        const pad = 3;
        const tw = Math.min(115, Math.ceil(ctx.measureText(label).width) + pad * 2);
        const lx = Math.max(1, Math.round(px - tw / 2));
        const ly = Math.max(1, py - 11);
        ctx.fillStyle = 'rgba(180, 35, 35, 0.9)';
        ctx.fillRect(lx, ly, tw, 10);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(label, lx + pad, ly + 8, tw - pad * 2);
        ctx.restore();
    }
}

class GardenWeedObject extends GameObject {

    get isWeed() { return true; }

    constructor(x, y) {
        super({
            active: true,
            name: 'Garden Weed',
            pos: new Vec2(x, y),
            size: new Vec2(16, 16),
        });
    }

    isPosInSprite(pos, canvas, ctx) {
        return this.isPosInBounds(pos);
    }

    mouseUp(pos) {
        if (!Game.isAction(Action.NONE)) { return false; }
        if (typeof ParticleSystem !== 'undefined') {
            ParticleSystem.emit('sparkle', this.pos.x + 8, this.pos.y + 8, 5);
        }
        Game.weeds.removeItem(this);
        this.remove();
        vscode.postMessage({ type: 'weed_cleared' });
        return true;
    }

    draw(ctx, options = {}) {
        const pos = (typeof options.pos === 'object' ? options.pos : this.pos);
        const x = Math.round(pos.x);
        const y = Math.round(pos.y);
        ctx.fillStyle = '#2ecc71';
        ctx.fillRect(x + 3, y + 8, 2, 6);
        ctx.fillRect(x + 7, y + 5, 2, 9);
        ctx.fillRect(x + 11, y + 7, 2, 7);
        ctx.fillStyle = '#27ae60';
        ctx.fillRect(x + 2, y + 7, 2, 2);
        ctx.fillRect(x + 12, y + 6, 2, 2);
    }
}

class SeasonSystem {
    static SEASONS = ['spring', 'summer', 'autumn', 'winter'];
    static #season = SeasonSystem.#defaultSeason();
    static #particles = [];

    static #defaultSeason() {
        const m = new Date().getMonth();
        if (m >= 2 && m <= 4) { return 'spring'; }
        if (m >= 5 && m <= 7) { return 'summer'; }
        if (m >= 8 && m <= 10) { return 'autumn'; }
        return 'winter';
    }

    static get season() { return this.#season; }

    static setSeason(season) {
        if (!this.SEASONS.includes(season)) { return; }
        this.#season = season;
        this.#particles = [];
        const w = Math.max(120, Game.windowSizeScaled.x);
        const h = Math.max(120, Game.windowSizeScaled.y);
        for (let i = 0; i < 12; i++) {
            this.#particles.push({
                x: Math.random() * w,
                y: Math.random() * h,
                phase: Math.random() * Math.PI * 2,
                speed: 0.35 + Math.random() * 0.4,
            });
        }
    }

    static cycleSeason() {
        const idx = this.SEASONS.indexOf(this.#season);
        const next = this.SEASONS[(idx + 1) % this.SEASONS.length];
        this.setSeason(next);
        return next;
    }

    static resetAuto() {
        this.setSeason(this.#defaultSeason());
        return this.#season;
    }

    static update() {
        if (this.#particles.length === 0) { this.setSeason(this.#season); }
        const w = Math.max(120, Game.windowSizeScaled.x);
        const h = Math.max(120, Game.windowSizeScaled.y);
        for (const p of this.#particles) {
            p.phase += 0.06;
            if (this.#season === 'summer') {
                p.x += Math.cos(p.phase) * 0.3;
                p.y += Math.sin(p.phase * 0.7) * 0.25;
            } else {
                p.y += p.speed;
                p.x += Math.sin(p.phase) * 0.4;
            }
            if (p.y > h) { p.y = -4; p.x = Math.random() * w; }
            if (p.y < -4) { p.y = h; }
            if (p.x < -4) { p.x = w; }
            if (p.x > w + 4) { p.x = 0; }
        }
    }

    static draw(ctx) {
        const w = Game.canvasBuffer.width;
        const h = Game.canvasBuffer.height;
        if (this.#season === 'autumn') {
            ctx.fillStyle = 'rgba(210, 120, 40, 0.07)';
            ctx.fillRect(0, 0, w, h);
        } else if (this.#season === 'winter') {
            ctx.fillStyle = 'rgba(180, 220, 255, 0.08)';
            ctx.fillRect(0, 0, w, h);
        } else if (this.#season === 'summer') {
            ctx.fillStyle = 'rgba(255, 220, 120, 0.05)';
            ctx.fillRect(0, 0, w, h);
        }

        if (WeatherSystem.mode !== 'clear') { return; }
        for (const p of this.#particles) {
            const x = Math.round(p.x);
            const y = Math.round(p.y);
            if (this.#season === 'spring') {
                ctx.fillStyle = 'rgba(255, 182, 213, 0.75)';
                ctx.fillRect(x, y, 2, 2);
            } else if (this.#season === 'summer') {
                if (typeof Game !== 'undefined' && Game.enableSparkles) {
                    ctx.fillStyle = `rgba(255, 240, 130, ${0.4 + 0.4 * Math.abs(Math.sin(p.phase))})`;
                    ctx.fillRect(x, y, 2, 2);
                }
            } else if (this.#season === 'autumn') {
                ctx.fillStyle = (x % 2 === 0) ? 'rgba(230, 110, 30, 0.85)' : 'rgba(190, 60, 30, 0.85)';
                ctx.fillRect(x, y, 3, 2);
            } else if (this.#season === 'winter') {
                ctx.fillStyle = 'rgba(240, 248, 255, 0.8)';
                ctx.fillRect(x, y, 2, 2);
            }
        }
    }
}

class FireflySystem {
    static #fireflies = [];

    static get count() { return this.#fireflies.length; }

    static update() {
        if (this.#fireflies.length > 0) { this.#fireflies = []; }
    }

    static draw(ctx) {
        return;
    }
}

class SoundFX {
    static #enabled = false;
    static #ctx = null;

    static get enabled() { return this.#enabled; }

    static toggle() {
        this.#enabled = !this.#enabled;
        if (this.#enabled) { this.play('click'); }
        return this.#enabled;
    }

    static setEnabled(enabled) {
        this.#enabled = Boolean(enabled);
        return this.#enabled;
    }

    static play(kind) {
        if (!this.#enabled) { return; }
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) { return; }
            if (!this.#ctx) { this.#ctx = new AudioCtx(); }
            if (this.#ctx.state === 'suspended') { this.#ctx.resume(); }

            const seq = kind === 'evolve' ? [523, 659, 784, 1046]
                : kind === 'capture' ? [440, 554, 659]
                : kind === 'coin' ? [988, 1319]
                : kind === 'heart' ? [660, 880]
                : [520];

            const now = this.#ctx.currentTime;
            seq.forEach((freq, i) => {
                const osc = this.#ctx.createOscillator();
                const gain = this.#ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(freq, now + i * 0.06);
                gain.gain.setValueAtTime(0.04, now + i * 0.06);
                gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.07);
                osc.connect(gain);
                gain.connect(this.#ctx.destination);
                osc.start(now + i * 0.06);
                osc.stop(now + i * 0.06 + 0.075);
            });
        } catch {
            // Audio playback is optional; ignore browser restriction errors
        }
    }
}

class AmbientMusic {
    static #enabled = false;
    static #ctx = null;
    static #timer = null;
    static #step = 0;
    static #notes = [261.63, 329.63, 392.0, 493.88, 392.0, 329.63, 293.66, 349.23, 440.0, 523.25, 440.0, 349.23];

    static get enabled() { return this.#enabled; }

    static toggle() {
        this.#enabled = !this.#enabled;
        if (this.#enabled) {
            this.#start();
        } else {
            this.#stop();
        }
        return this.#enabled;
    }

    static setEnabled(enabled) {
        this.#enabled = Boolean(enabled);
        if (this.#enabled) {
            this.#start();
        } else {
            this.#stop();
        }
        return this.#enabled;
    }

    static #start() {
        this.#stop();
        this.#playStep();
        this.#timer = setInterval(() => this.#playStep(), 480);
    }

    static #stop() {
        if (this.#timer) {
            clearInterval(this.#timer);
            this.#timer = null;
        }
    }

    static #playStep() {
        if (!this.#enabled) { return; }
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) { return; }
            if (!this.#ctx) { this.#ctx = new AudioCtx(); }
            if (this.#ctx.state === 'suspended') { this.#ctx.resume(); }
            const freq = this.#notes[this.#step % this.#notes.length];
            this.#step++;
            const now = this.#ctx.currentTime;
            const osc = this.#ctx.createOscillator();
            const gain = this.#ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, now);
            gain.gain.setValueAtTime(0.022, now);
            gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.42);
            osc.connect(gain);
            gain.connect(this.#ctx.destination);
            osc.start(now);
            osc.stop(now + 0.44);
        } catch {
            // Audio playback is optional; ignore browser restriction errors
        }
    }
}

class ParticleSystem {
    static #particles = [];
    static MAX_PARTICLES = 60;

    static emit(kind, x, y, count = 4) {
        if (kind === 'sparkle' && (typeof Game === 'undefined' || !Game.enableSparkles)) { return; }
        for (let i = 0; i < count; i++) {
            if (this.#particles.length >= this.MAX_PARTICLES) {
                this.#particles.shift();
            }
            const angle = (Math.PI * 2 * i) / Math.max(1, count) + (Math.random() - 0.5) * 0.5;
            const speed = kind === 'zzz' ? 0.25 : 0.4 + Math.random() * 0.6;
            this.#particles.push({
                kind,
                x: x + (Math.random() - 0.5) * 6,
                y: y + (Math.random() - 0.5) * 4,
                vx: kind === 'zzz' ? 0.15 : Math.cos(angle) * speed * 0.5,
                vy: kind === 'heart' || kind === 'zzz' ? -0.45 - Math.random() * 0.25 : -0.6 + Math.sin(angle) * speed * 0.4,
                life: 0,
                maxLife: kind === 'zzz' ? 32 : 22,
            });
        }
    }

    static update() {
        for (let i = this.#particles.length - 1; i >= 0; i--) {
            const p = this.#particles[i];
            p.life++;
            if (p.life >= p.maxLife) {
                this.#particles.splice(i, 1);
                continue;
            }
            p.x += p.vx;
            p.y += p.vy;
            if (p.kind === 'splash') {
                p.vy += 0.08;
            }
        }
    }

    static draw(ctx) {
        for (const p of this.#particles) {
            const alpha = Math.max(0, 1 - p.life / p.maxLife);
            const x = Math.round(p.x);
            const y = Math.round(p.y);
            ctx.save();
            ctx.globalAlpha = alpha;
            if (p.kind === 'heart') {
                ctx.fillStyle = '#ff5e7e';
                ctx.fillRect(x - 2, y - 1, 2, 2);
                ctx.fillRect(x + 1, y - 1, 2, 2);
                ctx.fillRect(x - 1, y, 3, 2);
                ctx.fillRect(x, y + 2, 1, 1);
            } else if (p.kind === 'sparkle') {
                ctx.fillStyle = '#ffd700';
                ctx.fillRect(x - 1, y, 3, 1);
                ctx.fillRect(x, y - 1, 1, 3);
            } else if (p.kind === 'splash') {
                ctx.fillStyle = '#74c0fc';
                ctx.fillRect(x, y, 2, 2);
            } else if (p.kind === 'zzz') {
                ctx.fillStyle = '#a5d8ff';
                ctx.fillRect(x, y, 3, 1);
                ctx.fillRect(x + 1, y + 1, 1, 1);
                ctx.fillRect(x, y + 2, 3, 1);
            }
            ctx.restore();
        }
    }
}

class ProjectileSystem {
    static #projectiles = [];

    static clear() {
        this.#projectiles = [];
    }

    static getMoveForSpecies(species) {
        const s = (species || '').toLowerCase();
        if (/(charmander|charmeleon|charizard|vulpix|ninetales|growlithe|arcanine|ponyta|rapidash|cyndaquil|quilava|typhlosion|torchic|combusken|blaziken|chimchar|fennekin|litten)/.test(s)) {
            return { element: 'fire', name: 'Ember' };
        }
        if (/(squirtle|wartortle|blastoise|psyduck|poliwag|poliwhirl|magikarp|gyarados|lapras|vaporeon|totodile|croconaw|feraligatr|marill|wooper|mudkip|piplup|froakie)/.test(s)) {
            return { element: 'water', name: 'Water Gun' };
        }
        if (/(bulbasaur|ivysaur|venusaur|oddish|bellsprout|chikorita|bayleef|meganium|treecko|grovyle|sceptile|turtwig|snivy|rowlet|leafeon)/.test(s)) {
            return { element: 'grass', name: 'Razor Leaf' };
        }
        if (/(pikachu|raichu|pichu|magnemite|voltorb|electabuzz|jolteon|mareep|flaaffy|ampharos|plusle|minun|shinx|luxio|luxray)/.test(s)) {
            return { element: 'electric', name: 'Thunderbolt' };
        }
        if (/(gastly|haunter|gengar|misdreavus|shuppet|banette|duskull|sableye|drifloon|litwick|umbreon)/.test(s)) {
            return { element: 'ghost', name: 'Shadow Ball' };
        }
        return { element: 'normal', name: 'Quick Attack' };
    }

    static launch(fromX, fromY, toX, toY, element = 'normal') {
        const colors = {
            fire: ['#ff6b35', '#ffd166'],
            water: ['#3498db', '#85c1e9'],
            grass: ['#2ecc71', '#a9dfbf'],
            electric: ['#f1c40f', '#fff9c4'],
            ghost: ['#9b59b6', '#d7bde2'],
            ice: ['#74b9ff', '#dff9fb'],
            dragon: ['#6c5ce7', '#a29bfe'],
            psychic: ['#fd79a8', '#fab1a0'],
            fairy: ['#ff9ff3', '#feca57'],
            fighting: ['#e17055', '#fab1a0'],
            dark: ['#2d3436', '#636e72'],
            rock: ['#b2bec3', '#dfe6e9'],
            steel: ['#95a5a6', '#ecf0f1'],
            bug: ['#a3cb38', '#c4e538'],
            poison: ['#8e44ad', '#d2b4de'],
            ground: ['#d35400', '#f39c12'],
            flying: ['#81ecec', '#dfe6e9'],
            normal: ['#ecf0f1', '#bdc3c7'],
        };
        const [outer, inner] = colors[element] || colors.normal;
        this.#projectiles.push({
            x: fromX, y: fromY,
            startX: fromX, startY: fromY,
            targetX: toX, targetY: toY,
            step: 0, maxSteps: 14,
            element, outer, inner,
        });
    }

    static update() {
        for (let i = this.#projectiles.length - 1; i >= 0; i--) {
            const pr = this.#projectiles[i];
            pr.step++;
            const t = pr.step / pr.maxSteps;
            pr.x = pr.startX + (pr.targetX - pr.startX) * t;
            pr.y = pr.startY + (pr.targetY - pr.startY) * t - Math.sin(t * Math.PI) * 6;
            if (pr.step >= pr.maxSteps) {
                ParticleSystem.emit(pr.element === 'water' ? 'splash' : 'sparkle', pr.targetX, pr.targetY, 7);
                this.#projectiles.splice(i, 1);
            }
        }
    }

    static draw(ctx) {
        for (const pr of this.#projectiles) {
            const x = Math.round(pr.x);
            const y = Math.round(pr.y);
            ctx.fillStyle = pr.outer;
            ctx.fillRect(x - 2, y - 2, 5, 5);
            ctx.fillStyle = pr.inner;
            ctx.fillRect(x - 1, y - 1, 3, 3);
        }
    }
}

class WeatherSystem {
    static TYPES = ['clear', 'rain', 'snow', 'blossom'];
    static #mode = 'clear';
    static #locked = false;
    static #particles = [];
    static #autoTimer = 0;

    static get mode() { return this.#mode; }
    static get isLocked() { return this.#locked; }

    static unlockAuto() {
        this.#locked = false;
        this.#autoTimer = 0;
    }

    static getBounds() {
        if (typeof Game !== 'undefined' && !Game.isArenaMode && Game.virtualFence && Game.virtualFence.w >= 32 && Game.virtualFence.h >= 32) {
            return {
                x: Game.virtualFence.x,
                y: Game.virtualFence.y,
                w: Game.virtualFence.w,
                h: Game.virtualFence.h,
            };
        }
        return {
            x: 0,
            y: 0,
            w: Math.max(120, Game.windowSizeScaled.x),
            h: Math.max(120, Game.windowSizeScaled.y),
        };
    }

    static setMode(mode, lock = false) {
        if (!this.TYPES.includes(mode)) { return; }
        this.#mode = mode;
        this.#locked = Boolean(lock);
        this.#particles = [];
        this.#autoTimer = 0;
        if (mode !== 'clear') {
            const b = this.getBounds();
            const count = mode === 'rain' ? 35 : 22;
            for (let i = 0; i < count; i++) {
                this.#particles.push({
                    x: b.x + Math.random() * b.w,
                    y: b.y + Math.random() * b.h,
                    speed: mode === 'rain' ? 3.5 + Math.random() * 2 : 0.6 + Math.random() * 0.7,
                    phase: Math.random() * Math.PI * 2,
                });
            }
        }
    }

    static cycleMode() {
        const idx = this.TYPES.indexOf(this.#mode);
        const next = this.TYPES[(idx + 1) % this.TYPES.length];
        this.setMode(next);
        return next;
    }

    static update() {
        if (!this.#locked) {
            this.#autoTimer++;
            // Auto-rotate weather every ~3 minutes (3600 frames at 20 FPS)
            if (this.#autoTimer >= 3600) {
                this.#autoTimer = 0;
                const pick = this.TYPES[Math.floor(Math.random() * this.TYPES.length)];
                this.setMode(pick);
                return;
            }
        }
        if (this.#mode === 'clear' || this.#particles.length === 0) { return; }

        const b = this.getBounds();
        for (const p of this.#particles) {
            p.y += p.speed;
            if (this.#mode === 'rain') {
                p.x -= 0.7;
            } else {
                p.phase += 0.08;
                p.x += Math.sin(p.phase) * (this.#mode === 'blossom' ? 0.6 : 0.3);
            }
            if (p.y > b.y + b.h || p.y < b.y - 8) {
                p.y = b.y - 2;
                p.x = b.x + Math.random() * b.w;
            }
            if (p.x < b.x - 4) { p.x = b.x + b.w + 2; }
            if (p.x > b.x + b.w + 4) { p.x = b.x - 2; }
        }
    }

    static draw(ctx) {
        if (this.#mode === 'clear' || this.#particles.length === 0) { return; }
        const b = this.getBounds();
        ctx.save();
        ctx.beginPath();
        ctx.rect(b.x, b.y, b.w, b.h);
        ctx.clip();
        if (this.#mode === 'rain') {
            ctx.fillStyle = 'rgba(40, 80, 140, 0.10)';
            ctx.fillRect(b.x, b.y, b.w, b.h);
            ctx.strokeStyle = 'rgba(160, 210, 255, 0.75)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (const p of this.#particles) {
                ctx.moveTo(Math.round(p.x), Math.round(p.y));
                ctx.lineTo(Math.round(p.x - 1.5), Math.round(p.y + 4));
            }
            ctx.stroke();
        } else if (this.#mode === 'snow') {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
            for (const p of this.#particles) {
                ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
            }
        } else if (this.#mode === 'blossom') {
            ctx.fillStyle = 'rgba(255, 170, 200, 0.9)';
            for (const p of this.#particles) {
                ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 2);
            }
        }
        ctx.restore();
    }
}

class Game {

    //Media folder URI
    static #mediaURI = document.body.getAttribute('media');

    static get mediaURI() { return this.#mediaURI; }

    //Window
    static #scale = 2;
    static #zoom = 1;
    static #windowSize = new Vec2(window.innerWidth, window.innerHeight);
    static #windowSizeScaled = new Vec2(window.innerWidth / 2, window.innerHeight / 2);

    static get scale() { return this.#scale; }
    static get zoom() { return this.#zoom; }
    static get windowSize() { return this.#windowSize; }
    static get windowSizeScaled() { return this.#windowSizeScaled; }
    static get worldSize() {
        const z = Math.max(0.4, this.#zoom || 1);
        let w = Math.max(
            Math.ceil(this.#windowSizeScaled.x / z) + Math.max(0, this.camera?.x || 0),
            Math.ceil(this.#windowSizeScaled.x + (this.maxCamera?.x || 0))
        );
        let h = Math.max(
            Math.ceil(this.#windowSizeScaled.y / z) + Math.max(0, this.camera?.y || 0),
            Math.ceil(this.#windowSizeScaled.y + (this.maxCamera?.y || 0))
        );
        for (const list of [this.#decoration, this.#houses, this.#gyms, this.#plants]) {
            if (!Array.isArray(list)) { continue; }
            for (const item of list) {
                if (!item || !item.pos || item.moving) { continue; }
                const ix = (item.pos.x || 0) + (item.size?.x || 32) + 32;
                const iy = (item.pos.y || 0) + (item.size?.y || 32) + 32;
                if (ix > w) { w = ix; }
                if (iy > h) { h = iy; }
            }
        }
        return new Vec2(w, h);
    }

    static setScale = (scale) => {
        //Invalid value
        if (typeof scale !== 'number') { return; }

        //Update scale
        this.#scale = scale;
        this.onResize();
    };

    static onResize = () => {
        if (document.body) {
            document.body.style.setProperty('--scale', String(this.#scale));
        }
        //Update game window size
        this.#windowSize = new Vec2(window.innerWidth, window.innerHeight);
        this.#windowSizeScaled = this.windowSize.div(this.scale);

        //Size the canvases to the SCALED size - all drawing happens in scaled
        //coordinates and CSS scales the result up, so a full-size backing
        //store would waste scale² memory and fill-rate per frame.
        this.canvas.width = Math.ceil(this.windowSizeScaled.x);
        this.canvas.height = Math.ceil(this.windowSizeScaled.y);
        this.canvasBuffer.width = this.canvas.width;
        this.canvasBuffer.height = this.canvas.height;
        if (this.#context) { this.#context.imageSmoothingEnabled = false; }
        if (this.#contextBuffer) { this.#contextBuffer.imageSmoothingEnabled = false; }

        //Fit all pokemons & wild pokemons on screen
        this.pets.forEach(pokemon => pokemon.moveTo(pokemon.pos));
        this.wildPokemons.forEach(wildPokemon => wildPokemon.moveTo(wildPokemon.pos));

        //Lamp light masks are positioned in window coordinates - rebuild them
        this.lampMaskDirty = true;
        this.#drawDirty = true;
        if (typeof window.PixiStage !== 'undefined') {
            window.PixiStage.resize(this.#windowSize.x, this.#windowSize.y);
        }
    };

    //Update
    static #fps = 20;    //Game framerate
    static #frames = 0;  //Frames since game start
    static #timeScale = 1; //Simulation speed multiplier (1, 2, or 4)

    static #resizeDirty = true; //Flag set by resize event listener
    static #drawDirty = true;   //Forces a draw outside the fixed timestep (resize, first frame)

    //Night / lamp state shared with main.js (declared here so the cross-file
    //contract is explicit rather than ad-hoc expando properties)
    static nightOverlayActive = false;
    static lampMaskDirty = false;
    static onAfterDraw = null;
    static leaderPet = null;
    static camera = new Vec2(0, 0);
    static maxCamera = new Vec2(240, 240);
    static chainBuildPreview = null;

    static panBy(dx, dy) {
        const ws = this.worldSize;
        const z = Math.max(0.4, this.#zoom || 1);
        const maxCamX = Math.max(this.maxCamera.x, ws.x - Math.floor(this.#windowSizeScaled.x / z));
        const maxCamY = Math.max(this.maxCamera.y, ws.y - Math.floor(this.#windowSizeScaled.y / z));
        this.camera.x = Util.clamp(this.camera.x + dx, 0, maxCamX);
        this.camera.y = Util.clamp(this.camera.y + dy, 0, maxCamY);
        if (this.#background) {
            this.#background.style.backgroundPosition = `${-Math.round(this.camera.x * this.scale)}px ${-Math.round(this.camera.y * this.scale)}px`;
        }
        this.#drawDirty = true;
    }

    static setZoom(z, pivotClientX, pivotClientY) {
        const nextZoom = Util.clamp(Number(z) || 1, 0.6, 2.5);
        const prevZoom = this.#zoom;
        if (Math.abs(nextZoom - prevZoom) < 0.001) { return this.#zoom; }

        if (typeof pivotClientX === 'number' && typeof pivotClientY === 'number') {
            const worldX = pivotClientX / (this.#scale * prevZoom) + this.camera.x;
            const worldY = pivotClientY / (this.#scale * prevZoom) + this.camera.y;
            this.#zoom = nextZoom;
            this.camera.x = Util.clamp(worldX - pivotClientX / (this.#scale * nextZoom), 0, this.maxCamera.x);
            this.camera.y = Util.clamp(worldY - pivotClientY / (this.#scale * nextZoom), 0, this.maxCamera.y);
        } else {
            this.#zoom = nextZoom;
        }
        this.#drawDirty = true;
        return this.#zoom;
    }

    static resetCamera() {
        this.#zoom = 1;
        this.camera.setXY(0, 0);
        if (this.#background) { this.#background.style.backgroundPosition = '0px 0px'; }
        this.#drawDirty = true;
    }

    static get fps() { return this.#fps; }
    static get frames() { return this.#frames; }
    static get timeScale() { return this.#timeScale; }
    static setTimeScale(scale) {
        this.#timeScale = (scale === 2 || scale === 4) ? scale : 1;
        return this.#timeScale;
    }

    static update = () => {
        //Check if a resize was flagged
        if (this.#resizeDirty) { this.#resizeDirty = false; this.onResize(); }

        //Next frame
        this.#frames++;

        //Update objects (iterate a copy - updates can remove objects, e.g. a
        //wild Pokémon despawning at the end of its catch animation, and
        //splicing mid-iteration would skip the next object)
        for (const obj of [...this.objects]) {
            //Not active
            if (!obj.active) { continue; }

            //Update object
            obj.update();
        }

        WeatherSystem.update();
        SeasonSystem.update();
        FireflySystem.update();
        ProjectileSystem.update();
        ParticleSystem.update();

        // Spawn occasional cleanable weeds (every ~90s, max 2)
        this.#weedTimer++;
        if (this.#weedTimer >= 1800) {
            this.#weedTimer = 0;
            if (this.#weeds.length < 2 && this.#windowSizeScaled.x > 48 && this.#windowSizeScaled.y > 48) {
                const wx = Math.floor(Math.random() * Math.max(16, this.#windowSizeScaled.x - 32)) + 8;
                const wy = Math.floor(Math.random() * Math.max(16, this.#windowSizeScaled.y - 32)) + 16;
                this.#weeds.push(new GardenWeedObject(wx, wy));
            }
        }
    };

    //Rendering
    static #background = document.getElementById('background');
    static #canvas = document.getElementById('canvas');         //Real canvas
    static #canvasBuffer = document.createElement('canvas');    //Double buffer rendering (to prevent flickers after resizing the screen)
    static #canvasAlphaTest = document.createElement('canvas'); //Used to check for clicks in transparent pixels
    static #context;
    static #contextBuffer;
    static #contextAlphaTest;

    static get background() { return this.#background; }
    static get canvas() { return this.#canvas; }
    static get canvasBuffer() { return this.#canvasBuffer; }
    static get canvasAlphaTest() { return this.#canvasAlphaTest; }
    static get context() { return this.#context; }
    static get contextBuffer() { return this.#contextBuffer; }
    static get contextAlphaTest() { return this.#contextAlphaTest; }

    static isArenaMode = false;
    static gymChargeState = { charge: 0, percent: 0, ready: false, waiting: false, autoAccept: false, history: [] };
    static setArenaMode(val) { this.isArenaMode = Boolean(val); }

    /**
     * Returns the active movement fence for farm Pokémon:
     * - User-defined virtualFence when configured (>= 32x32)
     * - Otherwise defaults to the currently open viewport/screen bounds.
     */
    static getActiveMovementBounds() {
        if (!this.isArenaMode && this.virtualFence && this.virtualFence.w >= 32 && this.virtualFence.h >= 32) {
            return {
                x: Math.max(0, Math.floor(this.virtualFence.x)),
                y: Math.max(0, Math.floor(this.virtualFence.y)),
                w: Math.floor(this.virtualFence.w),
                h: Math.floor(this.virtualFence.h),
            };
        }
        const camX = (this.camera && Number.isFinite(this.camera.x)) ? this.camera.x : 0;
        const camY = (this.camera && Number.isFinite(this.camera.y)) ? this.camera.y : 0;
        const vw = Math.max(32, Math.floor((this.windowSizeScaled && this.windowSizeScaled.x) || 240));
        const vh = Math.max(32, Math.floor((this.windowSizeScaled && this.windowSizeScaled.y) || 240));
        return {
            x: Math.max(0, Math.floor(camX)),
            y: Math.max(0, Math.floor(camY)),
            w: vw,
            h: vh,
        };
    }

    static draw = () => {
        //Clear canvas
        this.contextBuffer.clearRect(0, 0, this.canvasBuffer.width, this.canvasBuffer.height);

        // Draw crisp pixel-art Battle Arena stage in terminal-arena mode
        if (this.isArenaMode) {
            const cw = this.canvasBuffer.width;
            const ch = this.canvasBuffer.height;
            const floorTop = Math.max(24, ch - 46);
            const skyGrad = this.contextBuffer.createLinearGradient(0, 0, 0, floorTop);
            skyGrad.addColorStop(0, '#dff3ff');
            skyGrad.addColorStop(1, '#f4fbff');
            this.contextBuffer.fillStyle = skyGrad;
            this.contextBuffer.fillRect(0, 0, cw, floorTop);

            this.contextBuffer.fillStyle = '#7ed957';
            this.contextBuffer.fillRect(0, floorTop, cw, 6);
            this.contextBuffer.fillStyle = '#5ab543';
            this.contextBuffer.fillRect(0, floorTop + 6, cw, ch - (floorTop + 6));
            this.contextBuffer.fillStyle = 'rgba(255, 255, 255, 0.32)';
            this.contextBuffer.fillRect(Math.floor(cw / 2) - 1, floorTop + 8, 2, ch - (floorTop + 12));
            this.contextBuffer.strokeStyle = 'rgba(255, 255, 255, 0.45)';
            this.contextBuffer.lineWidth = 2;
            this.contextBuffer.beginPath();
            this.contextBuffer.ellipse(cw / 2, floorTop + 20, Math.min(44, cw * 0.14), 10, 0, 0, Math.PI * 2);
            this.contextBuffer.stroke();
        }

        //Apply world camera offset & smooth zoom
        this.contextBuffer.save();
        if (this.#zoom !== 1) {
            this.contextBuffer.scale(this.#zoom, this.#zoom);
        }
        this.contextBuffer.translate(-Math.round(this.camera.x), -Math.round(this.camera.y));

        //Sort objects
        this.sortObjects();

        //Check if in decor mode
        const inDecorMode = this.isAction(Action.DECOR);

        //Draw objects
        for (const obj of this.objects) {
            //Not active
            if (!obj.active) { continue; }

            //Check if in decor mode and object is not decor/house/gym/bossPortal
            if (inDecorMode && !obj.isDecoration && !obj.isHouse && !obj.isGym && !obj.isBossPortal) { continue; }
            if (this.isArenaMode && (obj.isDecoration || obj.isPlant || obj.isHouse || obj.isGym || obj.isBossPortal || obj.name === 'PokemonEgg' || obj.name === 'CapturedPokeball' || obj.name === 'GardenWeed')) { continue; }

            //Draw object
            obj.draw(this.contextBuffer);
        }

        //Draw AoE-style chain placement preview in decor mode
        if (inDecorMode && this.chainBuildPreview && Array.isArray(this.chainBuildPreview.points)) {
            const { points, size, affordable } = this.chainBuildPreview;
            this.contextBuffer.fillStyle = affordable ? 'rgba(46, 204, 113, 0.35)' : 'rgba(231, 76, 60, 0.35)';
            this.contextBuffer.strokeStyle = affordable ? '#2ecc71' : '#e74c3c';
            for (const pt of points) {
                this.contextBuffer.fillRect(pt.x, pt.y, size.x, size.y);
                this.contextBuffer.strokeRect(pt.x + 0.5, pt.y + 0.5, size.x - 1, size.y - 1);
            }
        }

        //Draw Virtual Fence overlay if configured or being drawn
        const fenceRect = this.virtualFencePreview || this.virtualFence;
        if (fenceRect && !this.isArenaMode && fenceRect.w >= 4 && fenceRect.h >= 4) {
            this.contextBuffer.save();
            this.contextBuffer.setLineDash([4, 3]);
            this.contextBuffer.strokeStyle = this.virtualFencePreview ? 'rgba(56, 189, 248, 0.95)' : 'rgba(56, 189, 248, 0.55)';
            this.contextBuffer.lineWidth = 1.5;
            if (this.virtualFencePreview) {
                this.contextBuffer.fillStyle = 'rgba(56, 189, 248, 0.14)';
                this.contextBuffer.fillRect(fenceRect.x, fenceRect.y, fenceRect.w, fenceRect.h);
                const dimLabel = `${Math.round(fenceRect.w)}×${Math.round(fenceRect.h)}`;
                this.contextBuffer.font = 'bold 8px sans-serif';
                const tw = Math.ceil(this.contextBuffer.measureText(dimLabel).width) + 6;
                const lx = Math.max(0, fenceRect.x + 2);
                const ly = Math.max(10, fenceRect.y - 3);
                this.contextBuffer.fillStyle = 'rgba(15, 23, 42, 0.85)';
                this.contextBuffer.fillRect(lx, ly - 9, tw, 11);
                this.contextBuffer.fillStyle = '#bae6fd';
                this.contextBuffer.fillText(dimLabel, lx + 3, ly - 1);
            }
            this.contextBuffer.strokeRect(fenceRect.x + 0.5, fenceRect.y + 0.5, fenceRect.w - 1, fenceRect.h - 1);
            this.contextBuffer.restore();
        }

        //Draw weather, seasonal & particle effects over scene (outside decor mode)
        if (!inDecorMode) {
            const pixiWeatherActive = typeof window.PixiStage !== 'undefined' && window.PixiStage.enabled && window.PixiStage.quality === 'high';
            SeasonSystem.draw(this.contextBuffer);
            FireflySystem.draw(this.contextBuffer);
            ProjectileSystem.draw(this.contextBuffer);
            ParticleSystem.draw(this.contextBuffer);
            if (!pixiWeatherActive) {
                WeatherSystem.draw(this.contextBuffer);
            }
        }

        this.contextBuffer.restore();

        //Draw double bufffer into real canvas
        this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.context.drawImage(this.canvasBuffer, 0, 0);

        //Post-draw callback (e.g. update lamp masks & PixiJS WebGL2 frame)
        if (typeof this.onAfterDraw === 'function') { this.onAfterDraw(); }
        if (typeof window.PixiStage !== 'undefined') { window.PixiStage.renderFrame(); }
    };

    //Game objects
    static #objects = [];    //List of all the game objects (gets sorted every frame to check clicks and render back-to-front)
    static #ball;            //Pets ball object, gets init later
    static #pets = [];       //List of all the pets       (do not sort, positions must be the same as in extension.ts)
    static #decoration = []; //List of all the decoration (do not sort, positions must be the same as in extension.ts)
    static #plants = [];     //List of all the growable plants (do not sort, indices must match extension.ts)
    static #wildPokemons = [];   //List of all the wild pokemons
    static #capturedBalls = [];  //List of CapturedPokeball objects on the floor
    static #storedBalls = [];    //List of Pet objects stored in backpack/PC
    static #houses = [];         //List of PokemonHouse objects in the garden
    static #gyms = [];           //List of PokemonGym objects in the garden
    static #eggs = [];           //List of PokemonEggObject instances in the garden
    static #weeds = [];          //List of GardenWeedObject instances in the garden
    static #weedTimer = 0;
    static #wildPokemonSpawner = new Timeout(() => vscode.postMessage({ type: 'spawn_wild_pokemon' }));

    static get objects() { return this.#objects; }
    static get ball() { return this.#ball; }
    static get pets() { return this.#pets; }
    static set pets(value) { this.#pets = value; }
    static get decoration() { return this.#decoration; }
    static set decoration(value) { this.#decoration = value; }
    static get plants() { return this.#plants; }
    static get wildPokemons() { return this.#wildPokemons; }
    static get capturedBalls() { return this.#capturedBalls; }
    static get storedBalls() { return this.#storedBalls; }
    static set storedBalls(value) { this.#storedBalls = Array.isArray(value) ? value : []; }
    static get houses() { return this.#houses; }
    static get gyms() { return this.#gyms; }
    static get eggs() { return this.#eggs; }
    static get weeds() { return this.#weeds; }
    static get wildPokemonSpawner() { return this.#wildPokemonSpawner; }

    static sortObjects = () => {
        //Sort objects back-to-front (only when order changed)
        if (!this.#sortDirty) { return; }
        this.#sortDirty = false;
        this.objects.sort((a, b) => { return a.sortingLayer === b.sortingLayer ? a.sortingOrder - b.sortingOrder : a.sortingLayer - b.sortingLayer; }); 
    };

    static #sortDirty = true;
    static #obstaclesCacheFrame = -1;
    static #obstaclesCacheLand = [];
    static #obstaclesCacheWater = [];
    static #obstaclesCacheFlying = [];

    static markSortDirty() { this.#sortDirty = true; }
    static invalidateObstacles() { this.#obstaclesCacheFrame = -1; }
    static getObstacles(allowWater = false, allowFlying = false) {
        if (this.isArenaMode || typeof Navigation === 'undefined') { return []; }
        if (this.#obstaclesCacheFrame !== this.#frames) {
            const all = [...this.#decoration, ...this.#houses, ...this.#gyms];
            this.#obstaclesCacheLand = Navigation.getObstacleRects(all, { allowWater: false, allowFlying: false });
            this.#obstaclesCacheWater = Navigation.getObstacleRects(all, { allowWater: true, allowFlying: false });
            this.#obstaclesCacheFlying = Navigation.getObstacleRects(all, { allowWater: false, allowFlying: true });
            this.#obstaclesCacheFrame = this.#frames;
        }
        if (allowFlying) { return this.#obstaclesCacheFlying; }
        return allowWater ? this.#obstaclesCacheWater : this.#obstaclesCacheLand;
    }

    static getGroundMinY() {
        if (this.isArenaMode) { return 0; }
        // Legacy / imported farms place decorations starting at y = 0..31; keep full-canvas ground so nothing floats in the sky.
        for (const decor of this.#decoration) {
            if (decor && decor.active && !decor.moving && !decor.isPendingPurchase && decor.pos && decor.pos.y < 32) {
                return 0;
            }
        }
        const h = this.#windowSize?.y || 480;
        const horizonPx = Math.max(52, Math.round(h * 0.24));
        return Math.max(32, Math.ceil(horizonPx / (this.#scale || 2)));
    }

    static getNaturalPondRect() {
        if (this.isArenaMode) { return null; }
        for (const decor of this.#decoration) {
            if (decor && decor.active && decor.isWater && !decor.moving && !decor.isPendingPurchase) {
                return null;
            }
        }
        const sw = this.#windowSizeScaled?.x || 420;
        const sh = this.#windowSizeScaled?.y || 220;
        if (sw < 160 || sh < 120) { return null; }
        return {
            x: Math.round(sw * 0.78 - 34),
            y: Math.round(sh * 0.72 - 16),
            width: 68,
            height: 32,
        };
    }

    static isInWater(x, y, width, height) {
        if (typeof Navigation === 'undefined') { return false; }
        const foot = Navigation.getFootBox(x, y, width, height);
        for (const decor of this.#decoration) {
            if (!decor || !decor.active || !decor.isWater || decor.moving || decor.isPendingPurchase) { continue; }
            const rect = { x: decor.pos.x, y: decor.pos.y, width: decor.size.x, height: decor.size.y };
            if (Navigation.rectsOverlap(foot, rect)) { return true; }
        }
        const pond = this.getNaturalPondRect();
        if (pond && Navigation.rectsOverlap(foot, pond)) { return true; }
        return false;
    }

    //Money
    static #money = 0;
    static #moneyText = document.getElementById('moneyText');

    static get money() { return this.#money; }

    static setMoney = (amount) => {
        this.#money = amount;
        this.#moneyText.innerText = Util.formatNumber(amount);
    };

    static addMoney = (amount) => {
        //Optimistic local update for instant feedback; the extension applies
        //the DELTA (not this absolute value) and echoes the authoritative
        //total back, so concurrent rewards are never clobbered.
        this.setMoney(this.money + amount);
        const formatted = Util.formatNumber(Math.abs(amount));
        this.showMessage(`${amount >= 0 ? '+' : '-'}${formatted}$`);
        vscode.postMessage({
            type: 'money_delta',
            value: amount
        });
    };

    //Inventory
    static #inventory = {};
    static #candyText = document.getElementById('candyText');

    static get inventory() { return this.#inventory; }

    static getItemCount = (id) => {
        return this.#inventory[id] ?? 0;
    };

    static setInventory = (inv) => {
        this.#inventory = inv ?? {};
        //Update candy display in top bar
        this.#candyText.innerText = `${this.getItemCount('candy')}`;
        //If active consumable is out of stock, deactivate
        if (this.#selectedConsumable && this.getItemCount(this.#selectedConsumable) <= 0) {
            this.#selectedConsumable = null;
            if (this.isAction(Action.CANDY)) {
                this.setAction(Action.NONE);
            }
        }
    };

    //Selected consumable for feeding
    static #selectedConsumable = null;

    static get selectedConsumable() { return this.#selectedConsumable; }

    static setSelectedConsumable = (id) => {
        this.#selectedConsumable = id;
    };

    //Current action being performed
    static #action = Action.NONE;

    static get action() { return this.#action; };

    static isAction = (action) => { 
        return this.action === action;
    };

    static setAction = (action) => {
        //Update action & cursor
        this.#action = action;
        Cursor.setIcon(action);

        //Close menus & toggle decor mode overlay
        Menus.close();
        DecorMode.showOverlay(this.isAction(Action.DECOR));
    };

    //Messages
    static showMessage = (content, isLong = false) => {
        //Create message element
        const message = document.createElement('span');
        message.classList.add('message');
        message.innerText = content;
        if (isLong) { message.setAttribute('long', ''); }
        document.getElementById('messages').appendChild(message);

        //Set timeout to remove message element
        setTimeout(() => message.remove(), isLong ? 3000 : 2000);
    };

    //Game loop
    static #deltaAccumulation = 0;
    static #lastFrameTimestamp;
    static #animationFrame;

    static gameLoop = (timestamp) => {
        //Check if last frame timestamp is init
        if (!this.#lastFrameTimestamp) { this.#lastFrameTimestamp = timestamp; }

        //Calculate delta accumulation (cap to prevent spiral on tab refocus)
        this.#deltaAccumulation += (timestamp - this.#lastFrameTimestamp) * this.#timeScale;
        this.#lastFrameTimestamp = timestamp;
        const interval = (1000 / this.fps);
        this.#deltaAccumulation = Math.min(this.#deltaAccumulation, interval * 5 * this.#timeScale);

        //Calculate the amount of updates needed to perform
        const updates = Math.floor(this.#deltaAccumulation / interval);

        try {
            //Perform updates
            for (let update = 0; update < updates; update++) { this.update(); }

            //Draw only when the simulation stepped - the world cannot have
            //changed between steps, so redrawing at display refresh rate (e.g.
            //120 Hz) would just repaint identical frames
            if (updates > 0 || this.#drawDirty) {
                this.#drawDirty = false;
                this.draw();
            }
        } catch (err) {
            console.error('Game loop error:', err);
        }

        //Update delta accumulation
        this.#deltaAccumulation = this.#deltaAccumulation - (updates * interval);

        //Keep the loop going
        this.#animationFrame = requestAnimationFrame(this.gameLoop);
    };

    static start = () => {
        //Init canvas contexts
        this.#context = this.canvas.getContext('2d');
        this.#contextBuffer = this.canvasBuffer.getContext('2d');
        this.#contextAlphaTest = this.canvasAlphaTest.getContext('2d', { willReadFrequently: true });

        //Init canvas sizes
        this.onResize();

        //Create ball
        this.#ball = new Ball();

        //Listen for window resize events
        window.addEventListener('resize', () => { this.#resizeDirty = true; });

        //Start game loop
        cancelAnimationFrame(this.#animationFrame);
        this.#animationFrame = requestAnimationFrame(this.gameLoop);
    };

}