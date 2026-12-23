class Decoration extends GameObject {

    get isDecoration() { return true; }

    #price = 0;
    #isLamp = false;
    #isWater = false;
    #isBridge = false;
    #isGate = false;
    #gateOpen = false;
    #toyType = null;
    #shrineType = null;
    #isGreenhousePot = false;
    #isSignpost = false;
    #note = '';
    #autoTileGroup = null;
    #autoTileOrigin = null;
    #lightRadius = 0;
    #daySpriteY = 0;
    #nightSpriteY = 0;
    #quickAction = null;
    
    get price() { return this.#price; }
    get isLamp() { return this.#isLamp; }
    get isWater() { return this.#isWater; }
    get isBridge() { return this.#isBridge; }
    get isGate() { return this.#isGate; }
    get isFence() { return this.#isGate || /fence/i.test(this.name || '') || (this.spriteOffset && this.spriteOffset.y === 128 && this.sortingLayer >= 0); }
    get isOpen() { return this.#gateOpen; }
    get toyType() { return this.#toyType; }
    get shrineType() { return this.#shrineType; }
    get isGreenhousePot() { return this.#isGreenhousePot; }
    get isSignpost() { return this.#isSignpost; }
    get note() { return this.#note; }
    set note(v) { this.#note = typeof v === 'string' ? v.trim().slice(0, 48) : ''; }
    get autoTileGroup() { return this.#autoTileGroup; }
    get autoTileOrigin() { return this.#autoTileOrigin; }
    get lightRadius() { return this.#lightRadius; }
    get daySpriteY() { return this.#daySpriteY; }
    get nightSpriteY() { return this.#nightSpriteY; }
    get quickAction() { return this.#quickAction; }

    #snap = 16;
    #moving = false;
    #movingOffset = new Vec2();
    #dirty = false;     // Position changed during drag, needs saving
    #pendingPurchase = null; // { category, name } - set when bought from store, cleared on first placement

    get moving() { return this.#moving; }
    get isPendingPurchase() { return this.#pendingPurchase !== null; }
    get pendingPurchase() { return this.#pendingPurchase; }

    setPendingPurchase(category, name) {
        this.#pendingPurchase = { category, name };
    }

    constructor(preset = {}, config = {}) {
        config.image = `decoration_hd.png`;
        super({ ...preset, ...config });
        this.spriteAtlasScale = 2;

        if (typeof preset.price === 'number') this.#price = preset.price;
        if (preset.isLamp === true) this.#isLamp = true;
        if (preset.isBridge === true) this.#isBridge = true;
        if (preset.isGate === true) this.#isGate = true;
        if (typeof preset.toyType === 'string') this.#toyType = preset.toyType;
        if (typeof preset.shrineType === 'string') this.#shrineType = preset.shrineType;
        if (preset.isGreenhousePot === true) this.#isGreenhousePot = true;
        if (preset.isSignpost === true) this.#isSignpost = true;
        if (typeof config.note === 'string') this.#note = config.note.trim().slice(0, 48);
        if (typeof preset.autoTileGroup === 'string') this.#autoTileGroup = preset.autoTileGroup;
        if (typeof preset.autoTileOrigin === 'object') this.#autoTileOrigin = preset.autoTileOrigin;
        if (preset.isWater === true || (this.sortingLayer === DecorationLayer.GROUND && this.name.startsWith('Pond'))) {
            this.#isWater = true;
        }
        if (typeof preset.lightRadius === 'number') this.#lightRadius = preset.lightRadius;
        if (typeof preset.spriteOffset === 'object') this.#daySpriteY = preset.spriteOffset.y;
        if (typeof preset.nightSpriteOffsetY === 'number') this.#nightSpriteY = preset.nightSpriteOffsetY;
        if (typeof preset.quickAction === 'string') this.#quickAction = preset.quickAction;

        // Apply night sprite immediately if night overlay is active
        if (this.#isLamp && Game.nightOverlayActive) {
            this.spriteOffset.y = this.#nightSpriteY;
        }

        Game.decoration.push(this);
        if (this.#isLamp) { Game.lampMaskDirty = true; }
        if (typeof Game.invalidateObstacles === 'function') { Game.invalidateObstacles(); }
    }

    // Returns the decoration-only index (excluding plants) for backend sync
    getDecorIndex() {
        let decorIdx = 0;
        for (const item of Game.decoration) {
            if (item === this) { return decorIdx; }
            if (!item.isPlant) { decorIdx++; }
        }
        return -1;
    }

    remove() {
        // Compute decoration-only index BEFORE removing from the array
        const decorIndex = this.getDecorIndex();
        const wasPending = this.#pendingPurchase !== null;
        this.removeLocal();

        // A pending purchase that was never placed only exists on the frontend
        if (!wasPending && decorIndex >= 0) {
            vscode.postMessage({
                type: 'remove_decor',
                index: decorIndex,
            });
        }

        if (Game.decoration.isEmpty() && Game.isAction(Action.DECOR)) DecorMode.toggle(false);
    }

    // Removes this decoration from the frontend WITHOUT telling the extension
    // (used for cancelled purchases and host-initiated rejections)
    removeLocal() {
        GameObject.prototype.remove.call(this);
        if (this.#isLamp) { Game.lampMaskDirty = true; }
        Game.decoration.removeItem(this);
        if (typeof Game.invalidateObstacles === 'function') { Game.invalidateObstacles(); }
        this.#pendingPurchase = null;
        this.#moving = false;
        if (typeof Game.invalidateObstacles === 'function') { Game.invalidateObstacles(); }
    }

    // Cancels an unplaced purchase: nothing was charged yet, so simply vanish
    cancelPendingPurchase() {
        if (!this.#pendingPurchase) { return; }
        this.removeLocal();
    }

    update() {
        super.update();

        if (!this.#moving || !DecorMode.isAction(DecorMode.ACTION_MOVE)) return;

        const mousePos = Cursor.posScaled.sub(this.#movingOffset);
        const snappedPos = this.snapPos(mousePos);

        const minY = (typeof Game.getGroundMinY === 'function')
            ? Math.max(0, Game.getGroundMinY() - Math.floor(this.size.y * 0.35))
            : 0;
        const bounds = (!Game.isArenaMode && Game.worldSize) ? Game.worldSize : Game.windowSizeScaled;
        snappedPos.x = Util.clamp(snappedPos.x, 0, Math.floor((bounds.x - this.size.x + this.#snap) / this.#snap) * this.#snap);
        snappedPos.y = Util.clamp(snappedPos.y, minY, Math.floor((bounds.y - this.size.y + this.#snap) / this.#snap) * this.#snap);

        if (snappedPos.equals(this.pos)) return;

        this.moveTo(snappedPos, { ignoreWalls: true });
        this.#dirty = true;
        if (this.#isLamp) { Game.lampMaskDirty = true; }
    }

    mouseDown(pos) {
        // Interactive signpost outside build mode
        if (!Game.isAction(Action.DECOR) && this.#isSignpost) {
            if (typeof openSignpostMenu === 'function') {
                openSignpostMenu(this);
            } else {
                Game.showMessage(this.#note || 'Garden Signpost (empty)');
            }
            return true;
        }

        // Interactive greenhouse pot outside build mode
        if (!Game.isAction(Action.DECOR) && this.#isGreenhousePot) {
            Game.showMessage('Greenhouse Pot: nearby berry plants grow 35% faster!');
            return true;
        }

        // Interactive shrine blessing outside build mode
        if (!Game.isAction(Action.DECOR) && this.#shrineType) {
            if (typeof ParticleSystem !== 'undefined') {
                ParticleSystem.emit('sparkle', this.pos.x + 8, this.pos.y + 6, 8);
            }
            if (typeof window.FarmFX !== 'undefined') {
                window.FarmFX.spawnEmote(this.pos.x + 10, this.pos.y, 'spark', '✦');
            }
            vscode.postMessage({ type: 'shrine_blessing', shrineType: this.#shrineType });
            return true;
        }

        // Interactive furniture / toy outside build mode
        if (!Game.isAction(Action.DECOR) && this.#toyType) {
            if (Game.pets.length > 0) {
                const pet = Game.pets[Util.randomExclusive(Game.pets.length)];
                const target = new Vec2(
                    Util.clamp(this.pos.x - Math.floor((pet.size.x - 16) / 2), 0, pet.maxPosX),
                    Util.clamp(this.pos.y - (pet.size.y - 16), 0, pet.maxPosY)
                );
                pet.ai.moveTowards(target);
                Game.showMessage(`${pet.name} is heading to the ${this.name}!`);
            }
            return true;
        }

        if (!Game.isAction(Action.DECOR)) return false;

        switch (DecorMode.action) {
            case DecorMode.ACTION_MOVE:
                this.startDragging(pos.sub(this.pos));
                break;
            case DecorMode.ACTION_SELL:
                break;
        }

        return true;
    }

    mouseUp(pos) {
        // Quick-access click outside build mode
        if (!Game.isAction(Action.DECOR) && this.#quickAction) {
            this.#triggerQuickAction();
            return true;
        }
        // Toggle openable fence gate outside build mode
        if (!Game.isAction(Action.DECOR) && this.#isGate) {
            this.#gateOpen = !this.#gateOpen;
            if (typeof Game.invalidateObstacles === 'function') { Game.invalidateObstacles(); }
            if (typeof window.FarmFX !== 'undefined') {
                window.FarmFX.spawnDust(this.pos.x + 8, this.pos.y + 12, 4);
            }
            Game.showMessage(this.#gateOpen ? 'Gate opened' : 'Gate closed');
            return true;
        }

        // Interactive signpost outside build mode
        if (!Game.isAction(Action.DECOR) && this.#isSignpost) {
            if (typeof openSignpostMenu === 'function') {
                openSignpostMenu(this);
            } else {
                Game.showMessage(this.#note || 'Garden Signpost (empty)');
            }
            return true;
        }

        // Interactive greenhouse pot outside build mode
        if (!Game.isAction(Action.DECOR) && this.#isGreenhousePot) {
            Game.showMessage('Greenhouse Pot: nearby berry plants grow 35% faster!');
            return true;
        }

        // Interactive shrine blessing outside build mode
        if (!Game.isAction(Action.DECOR) && this.#shrineType) {
            if (typeof ParticleSystem !== 'undefined') {
                ParticleSystem.emit('sparkle', this.pos.x + 8, this.pos.y + 6, 8);
            }
            if (typeof window.FarmFX !== 'undefined') {
                window.FarmFX.spawnEmote(this.pos.x + 10, this.pos.y, 'spark', '✦');
            }
            vscode.postMessage({ type: 'shrine_blessing', shrineType: this.#shrineType });
            return true;
        }

        // Interactive furniture / toy outside build mode
        if (!Game.isAction(Action.DECOR) && this.#toyType) {
            if (Game.pets.length > 0) {
                const pet = Game.pets[Util.randomExclusive(Game.pets.length)];
                const target = new Vec2(
                    Util.clamp(this.pos.x - Math.floor((pet.size.x - 16) / 2), 0, pet.maxPosX),
                    Util.clamp(this.pos.y - (pet.size.y - 16), 0, pet.maxPosY)
                );
                pet.ai.moveTowards(target);
                Game.showMessage(`${pet.name} is heading to the ${this.name}!`);
            }
            return true;
        }

        if (!Game.isAction(Action.DECOR)) return false;

        switch (DecorMode.action) {
            case DecorMode.ACTION_MOVE:
                this.stopDragging();
                break;
            case DecorMode.ACTION_SELL:
                if (typeof this.price === 'number') Game.addMoney(Math.floor(this.price * 0.8));
                this.remove();
                break;
        }

        return true;
    }

    startDragging(moveOffset) {
        this.#moving = true;
        this.#movingOffset = moveOffset;
    }

    stopDragging() {
        // Finalize pending purchase on first placement
        if (this.#pendingPurchase) {
            const purchasedItem = this.#pendingPurchase;
            // The extension deducts the price when it accepts add_decor and
            // echoes the authoritative balance - update the display optimistically
            if (this.price > 0) {
                Game.setMoney(Game.money - this.price);
                Game.showMessage(`-${Util.formatNumber(this.price)}$`);
            }
            vscode.postMessage({
                type: 'add_decor',
                x: this.pos.x,
                y: this.pos.y,
                category: purchasedItem.category,
                name: purchasedItem.name,
                price: this.price,
            });
            this.#pendingPurchase = null;
            this.#dirty = false;
            if (typeof rememberBuildShortcut === 'function') {
                rememberBuildShortcut({
                    kind: 'decoration',
                    category: purchasedItem.category,
                    name: purchasedItem.name,
                });
            }
        } else if (this.#dirty) {
            vscode.postMessage({
                type: 'move_decor',
                index: this.getDecorIndex(),
                x: this.pos.x,
                y: this.pos.y
            });
            this.#dirty = false;
        }
        this.#moving = false;
        if (typeof Game.invalidateObstacles === 'function') { Game.invalidateObstacles(); }
    }

    static updateAutoTiling(group) {
        if (!group || !Array.isArray(Game.decoration)) { return; }
        const tiles = Game.decoration.filter(d => d && d.active && d.autoTileGroup === group && !d.isPendingPurchase && d.autoTileOrigin);
        if (tiles.length === 0) { return; }
        const coords = new Set(tiles.map(t => `${Math.round(t.pos.x)},${Math.round(t.pos.y)}`));
        for (const tile of tiles) {
            const x = Math.round(tile.pos.x);
            const y = Math.round(tile.pos.y);
            const hasN = coords.has(`${x},${y - 16}`);
            const hasS = coords.has(`${x},${y + 16}`);
            const hasW = coords.has(`${x - 16},${y}`);
            const hasE = coords.has(`${x + 16},${y}`);
            const col = (!hasW && hasE) ? 0 : (hasW && !hasE) ? 2 : 1;
            const row = (!hasN && hasS) ? 0 : (hasN && !hasS) ? 2 : 1;
            tile.spriteOffset.x = tile.autoTileOrigin.x + col * 16;
            tile.spriteOffset.y = tile.autoTileOrigin.y + row * 16;
        }
    }

    snapPos(pos) {
        return pos.div(this.#snap).toIntRound().mult(this.#snap);
    }

    isPosInSprite(pos, canvas, ctx) {
        if ((typeof Game !== 'undefined' && Game.isAction(Action.DECOR)) || this.#isBridge || this.#isGate || this.isFence || this.#toyType || this.#shrineType || this.#isGreenhousePot || this.#isSignpost) {
            return this.isPosInBounds(pos);
        }
        return super.isPosInSprite(pos, canvas, ctx);
    }

    draw(ctx, options = {}) {
        if (this.#isSignpost) {
            const pos = (typeof options.pos === 'object' ? options.pos : this.pos);
            const x = Math.round(pos.x);
            const y = Math.round(pos.y);
            // Wooden post
            ctx.fillStyle = '#5c3a21';
            ctx.fillRect(x + 7, y + 9, 2, 7);
            // Wooden board
            ctx.fillStyle = '#8b5a2b';
            ctx.fillRect(x + 1, y + 2, 14, 8);
            ctx.fillStyle = '#c49a6c';
            ctx.fillRect(x + 2, y + 3, 12, 6);
            // Text lines
            ctx.fillStyle = this.#note ? '#3b2412' : '#7f6244';
            ctx.fillRect(x + 3, y + 4, 10, 1);
            ctx.fillRect(x + 3, y + 6, 8, 1);
            return;
        }
        if (this.#isGreenhousePot) {
            const pos = (typeof options.pos === 'object' ? options.pos : this.pos);
            const x = Math.round(pos.x);
            const y = Math.round(pos.y);
            // Glass dome
            ctx.fillStyle = 'rgba(165, 235, 255, 0.45)';
            ctx.fillRect(x + 2, y + 1, 12, 8);
            ctx.fillStyle = '#d4f4ff';
            ctx.fillRect(x + 4, y + 2, 2, 3);
            // Sprout inside
            ctx.fillStyle = '#27ae60';
            ctx.fillRect(x + 7, y + 4, 2, 4);
            ctx.fillRect(x + 5, y + 5, 6, 2);
            // Terracotta pot
            ctx.fillStyle = '#a04000';
            ctx.fillRect(x + 1, y + 9, 14, 2);
            ctx.fillStyle = '#ba4a00';
            ctx.fillRect(x + 3, y + 11, 10, 4);
            return;
        }
        if (this.#shrineType) {
            const pos = (typeof options.pos === 'object' ? options.pos : this.pos);
            const x = Math.round(pos.x);
            const y = Math.round(pos.y);
            const pulse = Math.sin((Game.frames || 0) * 0.14) > 0 ? 1 : 0;
            const palettes = {
                fire: { base: '#4a3531', trim: '#7f524a', core: '#e74c3c', glow: '#f39c12' },
                water: { base: '#34495e', trim: '#5d6d7e', core: '#2980b9', glow: '#85c1e9' },
                grass: { base: '#3b4d36', trim: '#5f7a56', core: '#27ae60', glow: '#a9dfbf' },
                electric: { base: '#4a4328', trim: '#7d7244', core: '#f1c40f', glow: '#fcf3cf' },
            };
            const pal = palettes[this.#shrineType] || palettes.fire;
            // Stone pedestal
            ctx.fillStyle = pal.base;
            ctx.fillRect(x + 2, y + 14, 12, 9);
            ctx.fillStyle = pal.trim;
            ctx.fillRect(x + 1, y + 13, 14, 3);
            ctx.fillRect(x + 1, y + 21, 14, 2);
            // Floating elemental crystal
            const cy = y + 4 - pulse;
            ctx.fillStyle = pal.core;
            ctx.fillRect(x + 5, cy + 2, 6, 7);
            ctx.fillRect(x + 6, cy, 4, 10);
            ctx.fillStyle = pal.glow;
            ctx.fillRect(x + 7, cy + 2, 2, 5);
            return;
        }
        if (this.#toyType) {
            const pos = (typeof options.pos === 'object' ? options.pos : this.pos);
            const x = Math.round(pos.x);
            const y = Math.round(pos.y);
            if (this.#toyType === 'bowl') {
                ctx.fillStyle = '#c0392b';
                ctx.fillRect(x + 2, y + 7, 12, 6);
                ctx.fillStyle = '#e74c3c';
                ctx.fillRect(x + 3, y + 6, 10, 2);
                ctx.fillStyle = '#d35400';
                ctx.fillRect(x + 5, y + 5, 6, 2);
            } else if (this.#toyType === 'cushion') {
                ctx.fillStyle = '#2980b9';
                ctx.fillRect(x + 1, y + 5, 14, 9);
                ctx.fillStyle = '#5dade2';
                ctx.fillRect(x + 3, y + 6, 10, 6);
                ctx.fillStyle = '#f1c40f';
                ctx.fillRect(x + 7, y + 8, 2, 2);
            } else if (this.#toyType === 'trampoline') {
                ctx.fillStyle = '#7f8c8d';
                ctx.fillRect(x + 1, y + 10, 2, 4);
                ctx.fillRect(x + 13, y + 10, 2, 4);
                ctx.fillStyle = '#2c3e50';
                ctx.fillRect(x + 1, y + 6, 14, 5);
                ctx.fillStyle = '#3498db';
                ctx.fillRect(x + 3, y + 7, 10, 3);
            }
            return;
        }
        if (this.#isGate) {
            const pos = (typeof options.pos === 'object' ? options.pos : this.pos);
            const x = Math.round(pos.x);
            const y = Math.round(pos.y);
            // Posts
            ctx.fillStyle = '#6f4e37';
            ctx.fillRect(x, y + 2, 3, 14);
            ctx.fillRect(x + 13, y + 2, 3, 14);
            if (this.#gateOpen) {
                // Swung open side leaf
                ctx.fillStyle = '#b57c4a';
                ctx.fillRect(x + 2, y + 6, 3, 9);
            } else {
                // Closed bars
                ctx.fillStyle = '#b57c4a';
                ctx.fillRect(x + 3, y + 5, 10, 3);
                ctx.fillRect(x + 3, y + 10, 10, 3);
                ctx.fillStyle = '#f1c40f';
                ctx.fillRect(x + 11, y + 8, 2, 2);
            }
            return;
        }
        if (!this.#isBridge) {
            const pos = (typeof options.pos === 'object' ? options.pos : this.pos);
            const isBanner = this.name.includes('Banner');
            const isTallPlant = !this.#isLamp && !this.#isGate && !this.isFence && !this.isWater && !isBanner && this.size.y >= 32 &&
                (/(tree|bush|plant|shrub|flower|palm|cactus)/i.test(this.name || '') || String(this.category || '').toUpperCase() === 'DECOR_PLANTS');
            const sway = (isBanner || isTallPlant) && !this.#moving && typeof Game !== 'undefined'
                ? Math.round(Math.sin((Game.frames || 0) * 0.045 + pos.x * 0.08) * 0.65)
                : 0;
            const drawOptions = sway !== 0 ? { ...options, pos: { x: pos.x + sway, y: pos.y } } : options;
            super.draw(ctx, drawOptions);

            // Passive progression: Bronze (1d) -> Silver (3d) -> Gold (7d) crest on language banners
            if (isBanner && !this.#moving && typeof Game !== 'undefined' && (Game.streakDays || 0) >= 1) {
                const days = Game.streakDays || 0;
                const crestColor = days >= 7 ? '#fbbf24' : (days >= 3 ? '#cbd5e1' : '#cd7f32');
                const bx = Math.round(pos.x + sway);
                const by = Math.round(pos.y);
                ctx.fillStyle = crestColor;
                ctx.fillRect(bx + 3, by + 2, this.size.x - 6, 2);
                ctx.fillRect(bx + Math.floor(this.size.x / 2) - 2, by + 1, 4, 3);
            }

            // Active status LED on PC quick-access terminal
            if (this.#quickAction === 'pokedex' && !this.#moving && typeof Game !== 'undefined') {
                const px = Math.round(pos.x);
                const py = Math.round(pos.y);
                const pulseOn = Math.floor((Game.frames || 0) / 18) % 2 === 0;
                ctx.fillStyle = pulseOn ? '#4ade80' : '#0ea5e9';
                ctx.fillRect(px + 11, py + 12, 2, 2);
            }
            return;
        }
        const pos = (typeof options.pos === 'object' ? options.pos : this.pos);
        const x = Math.round(pos.x);
        const y = Math.round(pos.y);
        const vertical = this.name.includes('Vertical');

        // Water shadow beneath bridge
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.fillRect(x, y + 1, 16, 15);

        if (vertical) {
            ctx.fillStyle = '#8b5a2b';
            ctx.fillRect(x + 2, y, 12, 16);
            // Planks
            ctx.fillStyle = '#c18e5b';
            for (let py = 1; py < 16; py += 4) {
                ctx.fillRect(x + 3, y + py, 10, 3);
            }
            // Side rails
            ctx.fillStyle = '#5c3a1b';
            ctx.fillRect(x + 1, y, 2, 16);
            ctx.fillRect(x + 13, y, 2, 16);
        } else {
            ctx.fillStyle = '#8b5a2b';
            ctx.fillRect(x, y + 2, 16, 12);
            // Planks
            ctx.fillStyle = '#c18e5b';
            for (let px = 1; px < 16; px += 4) {
                ctx.fillRect(x + px, y + 3, 3, 10);
            }
            // Top & bottom rails
            ctx.fillStyle = '#5c3a1b';
            ctx.fillRect(x, y + 1, 16, 2);
            ctx.fillRect(x, y + 13, 16, 2);
        }
    }

    #triggerQuickAction() {
        switch (this.#quickAction) {
            case 'pokedex':
                openPokedex();
                break;
            case 'throw_ball':
                toggleActionBall();
                break;
            case 'item_shop':
                openStoreMenu();
                break;
            case 'backpack':
                openBackpack();
                break;
            case 'build_mode':
                toggleActionDecor();
                break;
        }
    }
}
