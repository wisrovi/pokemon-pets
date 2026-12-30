//VSCode API
const vscode = acquireVsCodeApi();

//Timing constants
const WILD_SPAWN_INITIAL_MS = 10 * 1000;   //Delay before the first wild spawn
const WILD_SPAWN_RESPAWN_MS = 30 * 1000;   //Delay between catches / retries
const TOP_BAR_AUTO_HIDE_MS = 3000;

//Top bar toggle
let topBarVisible = false;
let topBarTimer = null;

function setTopBarVisible(visible) {
    topBarVisible = visible;
    const topBar = document.getElementById('topBar');
    if (visible) {
        topBar.setAttribute('visible', '');
    } else {
        topBar.removeAttribute('visible');
    }
}

function showTopBarTemporary() {
    //Show top bar
    const topBar = document.getElementById('topBar');
    topBar.setAttribute('visible', '');

    //Clear any existing timer
    if (topBarTimer) { clearTimeout(topBarTimer); }

    //Hide after 3 seconds (only if not toggled on permanently)
    topBarTimer = setTimeout(() => {
        if (!topBarVisible) {
            topBar.removeAttribute('visible');
        }
        topBarTimer = null;
    }, TOP_BAR_AUTO_HIDE_MS);
}

//Consumable catalog. Sprite data lives here; prices, names, and categories
//are overwritten by the extension's authoritative 'catalog' message on init
//so the two sides can never disagree about what an item costs.
const ConsumableCatalog = [
    { id: 'candy', name: 'Rare Candy', price: 100, category: 'candy', spriteOffset: { x: 0, y: 0 }, cursorOffset: { x: 0, y: 32 } },
    { id: 'oran_berry', name: 'Oran Berry', price: 30, category: 'food', stat: '+10 HP  +15 STA', spriteOffset: { x: 0, y: 64 }, cursorOffset: { x: 0, y: 96 } },
    { id: 'razz_berry', name: 'Razz Berry', price: 50, category: 'food', stat: '+10 HP  +20 STA', spriteOffset: { x: 32, y: 64 }, cursorOffset: { x: 32, y: 96 } },
    { id: 'maranga_berry', name: 'Maranga Berry', price: 100, category: 'food', stat: '+50 STA', spriteOffset: { x: 64, y: 64 }, cursorOffset: { x: 64, y: 96 } },
    { id: 'potion', name: 'Potion', price: 100, category: 'potion', stat: '+20 HP', spriteOffset: { x: 0, y: 128 }, cursorOffset: { x: 0, y: 160 } },
    { id: 'super_potion', name: 'Super Potion', price: 280, category: 'potion', stat: '+60 HP', spriteOffset: { x: 32, y: 128 }, cursorOffset: { x: 32, y: 160 } },
    { id: 'hyper_potion', name: 'Hyper Potion', price: 500, category: 'potion', stat: '+120 HP', spriteOffset: { x: 64, y: 128 }, cursorOffset: { x: 64, y: 160 } },
    { id: 'growth_mulch', name: 'Growth Mulch', price: 200, category: 'mulch', stat: '-25% growth (1h)', spriteOffset: { x: 0, y: 192 }, cursorOffset: { x: 0, y: 224 } },
    { id: 'damp_mulch', name: 'Damp Mulch', price: 200, category: 'mulch', stat: '+1 yield (1 harvest)', spriteOffset: { x: 32, y: 192 }, cursorOffset: { x: 32, y: 224 } },
    { id: 'gooey_mulch', name: 'Gooey Mulch', price: 300, category: 'mulch', stat: '+1 regrow (1 harvest)', spriteOffset: { x: 96, y: 192 }, cursorOffset: { x: 96, y: 224 } },
    { id: 'fire_stone', name: 'Fire Stone', price: 1000, category: 'stone', spriteOffset: { x: 160, y: 0 }, cursorOffset: { x: 160, y: 32 } },
    { id: 'water_stone', name: 'Water Stone', price: 1000, category: 'stone', spriteOffset: { x: 192, y: 0 }, cursorOffset: { x: 192, y: 32 } },
    { id: 'thunder_stone', name: 'Thunder Stone', price: 1000, category: 'stone', spriteOffset: { x: 224, y: 0 }, cursorOffset: { x: 224, y: 32 } },
    { id: 'leaf_stone', name: 'Leaf Stone', price: 1000, category: 'stone', spriteOffset: { x: 256, y: 0 }, cursorOffset: { x: 256, y: 32 } },
    { id: 'moon_stone', name: 'Moon Stone', price: 1200, category: 'stone', spriteOffset: { x: 288, y: 0 }, cursorOffset: { x: 288, y: 32 } },
    { id: 'sun_stone', name: 'Sun Stone', price: 1200, category: 'stone', spriteOffset: { x: 320, y: 0 }, cursorOffset: { x: 320, y: 32 } },
    { id: 'dusk_stone', name: 'Dusk Stone', price: 1200, category: 'stone', spriteOffset: { x: 352, y: 0 }, cursorOffset: { x: 352, y: 32 } },
    { id: 'shiny_stone', name: 'Shiny Stone', price: 1200, category: 'stone', spriteOffset: { x: 384, y: 0 }, cursorOffset: { x: 384, y: 32 } },
    { id: 'ice_stone', name: 'Dawn Stone', price: 1000, category: 'stone', spriteOffset: { x: 416, y: 0 }, cursorOffset: { x: 416, y: 32 } },
    { id: 'everstone', name: 'Everstone', price: 500, category: 'stone', stat: 'Prevents evolution', spriteOffset: { x: 64, y: 288 }, cursorOffset: { x: 64, y: 320 } },
    { id: 'soothe_bell', name: 'Soothe Bell', price: 400, category: 'held', stat: '+50% Friendship', spriteOffset: { x: 48, y: 288 }, cursorOffset: { x: 48, y: 320 } },
    { id: 'leftovers', name: 'Leftovers', price: 500, category: 'held', stat: '+10 HP after battle', spriteOffset: { x: 16, y: 32 }, cursorOffset: { x: 16, y: 64 } },
    { id: 'lucky_egg', name: 'Lucky Egg', price: 600, category: 'held', stat: '+50% XP gain', spriteOffset: { x: 0, y: 288 }, cursorOffset: { x: 0, y: 320 } },
    { id: 'amulet_coin', name: 'Amulet Coin', price: 650, category: 'held', stat: '2x Battle Gold', spriteOffset: { x: 32, y: 288 }, cursorOffset: { x: 32, y: 320 } },
];

//Plant catalog. Sprite data lives here; prices, names, growth data, and
//harvest types are overwritten by the extension's 'catalog' message on init.
// harvestType: 'single' = destroyed after harvest, 'repeatable' = regrows from blossom
const PlantCatalog = [
    { id: 'oran_berry_plant', name: 'Oran Berry Seed', price: 350, produces: 'Oran Berry', harvestType: 'repeatable', growthHours: [0.1, 0.2, 0.2, 0.3, 0.2], size: [16, 32], spriteOffset: [0, 0], phaseStep: [16, 0] },
    { id: 'razz_berry_plant', name: 'Razz Berry Seed', price: 400, produces: 'Razz Berry', harvestType: 'repeatable', growthHours: [0.1, 0.2, 0.2, 0.3, 0.2], size: [16, 32], spriteOffset: [0, 32], phaseStep: [16, 0] },
    { id: 'maranga_berry_plant', name: 'Maranga Berry Seed', price: 500, produces: 'Maranga Berry', harvestType: 'single', growthHours: [0.2, 0.4, 0.4, 0.6, 0.4], size: [16, 32], spriteOffset: [0, 64], phaseStep: [16, 0] },
];

/** Pre-built map from consumable id → catalog entry for O(1) lookup. */
const ConsumableCatalogMap = new Map(ConsumableCatalog.map(c => [c.id, c]));

/** Merges the extension's authoritative catalog data into the local catalogs. */
function applyCatalog(message) {
    if (Array.isArray(message.consumables)) {
        for (const item of message.consumables) {
            const local = ConsumableCatalogMap.get(item.id);
            if (!local) { continue; }
            if (typeof item.price === 'number') { local.price = item.price; }
            if (typeof item.name === 'string') { local.name = item.name; }
            if (typeof item.category === 'string') { local.category = item.category; }
        }
    }
    if (Array.isArray(message.plants)) {
        for (const item of message.plants) {
            const local = PlantCatalog.find(entry => entry.id === item.id);
            if (!local) { continue; }
            if (typeof item.price === 'number') { local.price = item.price; }
            if (typeof item.name === 'string') { local.name = item.name; }
            if (typeof item.harvestType === 'string') { local.harvestType = item.harvestType; }
            if (Array.isArray(item.growthHours)) { local.growthHours = item.growthHours; }
        }
    }
}

let focusInterval = null;
let focusRemainingSec = 0;

function stopFocusTimer() {
    if (focusInterval) {
        clearInterval(focusInterval);
        focusInterval = null;
    }
    focusRemainingSec = 0;
    const badge = document.getElementById('focusTimerBadge');
    const label = document.getElementById('actionsFocusLabel');
    if (badge) { badge.hidden = true; }
    if (label) { label.innerText = 'Focus Timer (25m)'; }
    if (typeof Game !== 'undefined') { Game.deepWorkActive = false; }
}

function toggleFocusTimer() {
    if (focusInterval) {
        stopFocusTimer();
        Game.showMessage('Focus Timer stopped.');
        return;
    }
    focusRemainingSec = 25 * 60;
    const badge = document.getElementById('focusTimerBadge');
    const label = document.getElementById('actionsFocusLabel');
    const renderTimer = () => {
        const mins = String(Math.floor(focusRemainingSec / 60)).padStart(2, '0');
        const secs = String(focusRemainingSec % 60).padStart(2, '0');
        if (badge) {
            badge.innerText = `⏱ ${mins}:${secs}`;
            badge.hidden = false;
        }
    };
    renderTimer();
    if (label) { label.innerText = 'Stop Focus Timer'; }
    if (typeof Game !== 'undefined') { Game.deepWorkActive = Game.deepWorkLock !== false; }
    Game.showMessage(Game.deepWorkActive ? 'Focus session started (25m · Deep Work Lock ON)!' : 'Focus session started (25m)!');

    focusInterval = setInterval(() => {
        focusRemainingSec -= 1;
        if (focusRemainingSec <= 0) {
            stopFocusTimer();
            if (typeof ParticleSystem !== 'undefined') {
                for (const p of Game.pets) {
                    ParticleSystem.emit('sparkle', p.pos.x + p.size.x / 2, p.pos.y + 4, 6);
                }
            }
            vscode.postMessage({ type: 'pomodoro_complete' });
            return;
        }
        renderTimer();
    }, 1000);
}

//Actions menu
function toggleActionBall() {
    //Close actions menu & decor mode UI
    Menus.close();

    //Ball is visible -> Remove it
    if (Game.ball.active) { Game.ball.onReached(); }
    
    //Toggle ball action
    Game.setAction(Game.isAction(Action.BALL) ? Action.NONE : Action.BALL);
}

function toggleActionCaptureBall() {
    Menus.close();
    Game.setAction(Game.isAction(Action.CAPTURE_BALL) ? Action.NONE : Action.CAPTURE_BALL);
}

function syncEggs(list) {
    for (const egg of [...Game.eggs]) {
        egg.remove();
    }
    Game.eggs.length = 0;
    if (Array.isArray(list)) {
        for (const item of list) {
            const obj = new PokemonEggObject(item);
            Game.eggs.push(obj);
        }
    }
}

function syncHouses(list) {
    for (const house of [...Game.houses]) {
        house.remove();
    }
    Game.houses.length = 0;
    if (Array.isArray(list)) {
        for (const item of list) {
            const obj = new PokemonHouseObject(item);
            Game.houses.push(obj);
        }
    }
    if (typeof Game.invalidateObstacles === 'function') { Game.invalidateObstacles(); }
}

function syncPetRoleBadges() {
    const defenderNames = new Set();
    for (const g of (Game.gyms || [])) {
        for (const n of (g.assignedPets || [])) {
            defenderNames.add(n);
        }
    }
    for (const p of (Game.pets || [])) {
        if (!p) { continue; }
        p.isGymDefender = !p.isRaider && !p.isBossSlayer && defenderNames.has(p.name);
    }
}

function syncGyms(list) {
    for (const gym of [...Game.gyms]) {
        gym.remove();
    }
    Game.gyms.length = 0;
    if (Array.isArray(list)) {
        for (const item of list) {
            const obj = new PokemonGymObject(item);
            Game.gyms.push(obj);
        }
    }
    syncPetRoleBadges();
    if (typeof Game.invalidateObstacles === 'function') { Game.invalidateObstacles(); }
}

let uiFlags = { enablePetChat: false, enablePetRename: false, enableLocalSpar: false };
let hoverHideTimer = null;

function applyUiFlags(flags) {
    if (!flags || typeof flags !== 'object') { return; }
    uiFlags = {
        enablePetChat: Boolean(flags.enablePetChat),
        enablePetRename: Boolean(flags.enablePetRename),
        enableLocalSpar: Boolean(flags.enableLocalSpar),
    };
    const renameBtn = document.getElementById('petHudRenameBtn');
    const talkBtn = document.getElementById('petHudTalkBtn');
    const sparBtn = document.getElementById('petHudSparBtn');
    const forceRaidBtn = document.getElementById('petHudForceRaidBtn');
    const tourneyBtn = document.getElementById('actionsTournamentBtn');
    if (renameBtn) { renameBtn.hidden = !uiFlags.enablePetRename; }
    if (talkBtn) { talkBtn.hidden = !uiFlags.enablePetChat; }
    if (sparBtn) { sparBtn.hidden = !uiFlags.enableLocalSpar; }
    if (forceRaidBtn) { forceRaidBtn.hidden = !uiFlags.enableLocalSpar; }
    if (tourneyBtn) { tourneyBtn.hidden = !uiFlags.enableLocalSpar; }
}

function applyPreferences(prefs) {
    if (!prefs || typeof prefs !== 'object') { return; }
    if (typeof prefs.defaultBallTier === 'string' && typeof Game !== 'undefined') {
        Game.selectedBallTier = prefs.defaultBallTier;
    }
    if (typeof prefs.enableSparkles === 'boolean' && typeof Game !== 'undefined') {
        Game.enableSparkles = prefs.enableSparkles;
    }
    if (typeof prefs.enableAmbientCritters === 'boolean' && typeof Game !== 'undefined') {
        Game.enableAmbientCritters = prefs.enableAmbientCritters;
    }
    if (typeof prefs.deepWorkLock === 'boolean' && typeof Game !== 'undefined') {
        Game.deepWorkLock = prefs.deepWorkLock;
        if (!prefs.deepWorkLock) { Game.deepWorkActive = false; }
    }
    if (typeof prefs.weather === 'string' && typeof WeatherSystem !== 'undefined') {
        if (prefs.weather === 'auto') {
            WeatherSystem.unlockAuto();
        } else {
            WeatherSystem.setMode(prefs.weather, true);
        }
    }
    if (typeof prefs.season === 'string' && typeof SeasonSystem !== 'undefined') {
        if (prefs.season === 'auto') {
            SeasonSystem.resetAuto();
        } else {
            SeasonSystem.setSeason(prefs.season);
        }
    }
    if (typeof prefs.timeOfDayMode === 'string') {
        timeOverride = prefs.timeOfDayMode;
        if (prefs.timeOfDayMode === 'night') { updateNightOverlay('night', 0.48); }
        else if (prefs.timeOfDayMode === 'day') { updateNightOverlay('day', 0); }
        else { updateNightOverlay(lastAutoDayNight.timeOfDay, lastAutoDayNight.opacity); }
    }
    if (typeof prefs.gameSpeed === 'number' && typeof Game !== 'undefined' && typeof Game.setTimeScale === 'function') {
        Game.setTimeScale(prefs.gameSpeed);
    }
    if (typeof prefs.followCursorMode === 'string' && typeof Game !== 'undefined') {
        Game.followCursorMode = prefs.followCursorMode;
    }
    if (typeof prefs.soundSfx === 'boolean' && typeof SoundFX !== 'undefined' && typeof SoundFX.setEnabled === 'function') {
        SoundFX.setEnabled(prefs.soundSfx);
    }
    if (typeof prefs.loFiBgm === 'boolean' && typeof AmbientMusic !== 'undefined' && typeof AmbientMusic.setEnabled === 'function') {
        AmbientMusic.setEnabled(prefs.loFiBgm);
    }
    if (typeof prefs.graphicsQuality === 'string' && typeof window.PixiStage !== 'undefined') {
        window.PixiStage.setQuality(prefs.graphicsQuality);
    }
}

function showHoverInfoPill(text, clientX, clientY) {
    const pill = document.getElementById('hoverInfoPill');
    if (!pill || !text) { return; }
    pill.innerText = text;
    pill.style.left = `${Math.min(window.innerWidth - 180, Math.max(6, clientX + 10))}px`;
    pill.style.top = `${Math.min(window.innerHeight - 36, Math.max(6, clientY - 26))}px`;
    pill.hidden = false;
    if (hoverHideTimer) { clearTimeout(hoverHideTimer); }
    hoverHideTimer = setTimeout(() => {
        pill.hidden = true;
        hoverHideTimer = null;
    }, 1000);
}

function sendPetIntoHouse(pet, houseObj) {
    if (!pet || !houseObj) { return; }
    const doorPos = new Vec2(
        Util.clamp(houseObj.pos.x, 0, pet.maxPosX),
        Util.clamp(houseObj.pos.y + houseObj.size.y + 4, 0, pet.maxPosY),
    );
    if (typeof pet.ai._navigateTo === 'function') { pet.ai._navigateTo(doorPos, true); }
    else { pet.ai.moveTowards(doorPos); }
    const enterCheck = setInterval(() => {
        if (!pet.active || !houseObj.active) { clearInterval(enterCheck); return; }
        const dist = Math.hypot(pet.pos.x - doorPos.x, pet.pos.y - doorPos.y);
        if (dist <= 16) {
            clearInterval(enterCheck);
            pet.insideHouse = true;
            houseObj.occupiedByPet = true;
            const isNight = Boolean(Game.nightOverlayActive);
            houseObj.occupiedUntilMs = isNight ? 0 : (Date.now() + 60_000);
            if (typeof window.FarmFX !== 'undefined') {
                window.FarmFX.spawnDoorFlash(pet.pos.x + 14, pet.pos.y + 14);
            }
            vscode.postMessage({ type: 'pet_rest_in_house', ownerName: pet.name });
            if (!isNight) {
                setTimeout(() => {
                    if (pet.insideHouse) {
                        pet.insideHouse = false;
                        pet.restedBuff = true;
                        houseObj.occupiedByPet = false;
                        houseObj.occupiedUntilMs = 0;
                        pet.say?.('✨ Rested!', 60);
                    }
                }, 60_000);
            }
        }
    }, 250);
    setTimeout(() => clearInterval(enterCheck), 12_000);
}

function buildOrVisitHouseForPet(pet) {
    if (!pet) { return; }
    const existing = Game.houses.find(h => h.ownerName === pet.name);
    if (existing) {
        if (existing.progress >= 100) {
            sendPetIntoHouse(pet, existing);
        } else {
            const doorPos = new Vec2(Util.clamp(existing.pos.x, 0, pet.maxPosX), Util.clamp(existing.pos.y + existing.size.y + 4, 0, pet.maxPosY));
            if (typeof pet.ai._navigateTo === 'function') { pet.ai._navigateTo(doorPos, true); }
            else { pet.ai.moveTowards(doorPos); }
            Game.showMessage(`${pet.name} is going to build their house!`);
        }
        return;
    }

    const styles = ['wood', 'stone', 'tent'];
    const idx = Math.max(0, Game.pets.indexOf(pet));
    const style = styles[idx % styles.length];
    const obstacles = Game.getObstacles();
    let hx = Math.round(Util.clamp(pet.pos.x, 16, Math.max(16, Game.windowSizeScaled.x - 48)) / 16) * 16;
    let hy = Math.round(Util.clamp(pet.pos.y, 16, Math.max(16, Game.windowSizeScaled.y - 48)) / 16) * 16;
    if (typeof Navigation !== 'undefined') {
        const pt = Navigation.getRandomWalkablePoint(32, 32, Math.max(0, Game.windowSizeScaled.x - 32), Math.max(0, Game.windowSizeScaled.y - 32), obstacles);
        hx = Math.round(pt.x / 16) * 16;
        hy = Math.round(pt.y / 16) * 16;
    }

    vscode.postMessage({
        type: 'add_house',
        x: hx,
        y: hy,
        ownerName: pet.name,
        style,
    });
}

function syncCapturedBalls(list) {
    for (const ball of [...Game.capturedBalls]) {
        ball.remove();
    }
    Game.capturedBalls.length = 0;
    if (!Array.isArray(list)) { return; }
    for (const item of list) {
        const obj = new CapturedPokeball(item);
        Game.capturedBalls.push(obj);
    }
}

function getPetSpriteUrl(pet) {
    const raw = (pet.sprite ?? pet.specie).toString().toLowerCase().replaceAll(' ', '_');
    if (window.__spriteUriOverrides && window.__spriteUriOverrides[raw]) {
        return window.__spriteUriOverrides[raw];
    }
    if (raw.includes('/')) { return `${Game.mediaURI}sprites/${raw}.png`; }
    const folder = (raw === 'meowth' || raw === 'golbat') ? 'wild-pokemons' : 'pokemons';
    return `${Game.mediaURI}sprites/${folder}/${raw}.png`;
}

function openLayoutsMenu(slots) {
    const content = document.getElementById('ballMenuContent');
    const title = document.getElementById('ballMenuTitle');
    if (!content) { return; }

    if (title) { title.innerText = 'Garden Layouts'; }
    content.innerHTML = '';

    const list = Array.isArray(slots) ? slots : [null, null, null];
    for (let i = 0; i < 3; i++) {
        const slot = list[i];
        const row = document.createElement('div');
        row.classList.add('backpackRow');

        const label = document.createElement('div');
        label.classList.add('ballModalInfo');
        label.innerText = slot ? `Slot ${i + 1}: ${slot.name} (${slot.count} items)` : `Slot ${i + 1}: Empty`;
        row.appendChild(label);

        const btnRow = document.createElement('div');
        btnRow.classList.add('backpackSellRow');

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.classList.add('menuButton', 'sellButton');
        saveBtn.innerText = 'Save Current';
        saveBtn.onclick = () => {
            vscode.postMessage({ type: 'save_layout', slot: i, name: `Layout ${i + 1}` });
        };
        btnRow.appendChild(saveBtn);

        if (slot) {
            const loadBtn = document.createElement('button');
            loadBtn.type = 'button';
            loadBtn.classList.add('menuButton', 'sellButton');
            loadBtn.innerText = 'Load';
            loadBtn.onclick = () => {
                Menus.close();
                vscode.postMessage({ type: 'load_layout', slot: i });
            };
            btnRow.appendChild(loadBtn);
        }

        row.appendChild(btnRow);
        content.appendChild(row);
    }

    Menus.toggle('ballMenu', true);
}

function openWeatherPickerMenu() {
    const content = document.getElementById('ballMenuContent');
    const title = document.getElementById('ballMenuTitle');
    if (!content) { return; }
    if (title) { title.innerText = 'Weather Control'; }
    content.innerHTML = '';

    const options = [
        { id: 'auto', label: 'Auto (Rotate)' },
        { id: 'clear', label: 'Clear' },
        { id: 'rain', label: 'Rain' },
        { id: 'snow', label: 'Snow' },
        { id: 'blossom', label: 'Cherry Blossoms' },
    ];
    for (const opt of options) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.classList.add('menuButton');
        btn.innerText = opt.label;
        btn.onclick = () => {
            if (typeof WeatherSystem !== 'undefined') {
                if (opt.id === 'auto') {
                    WeatherSystem.unlockAuto();
                    const lbl = document.getElementById('actionsWeather');
                    if (lbl) { lbl.innerText = 'Weather: Auto'; }
                } else {
                    WeatherSystem.setMode(opt.id, true);
                    const lbl = document.getElementById('actionsWeather');
                    if (lbl) { lbl.innerText = `Weather: ${Util.titleCase(opt.id)}`; }
                }
            }
            Menus.close();
            Game.showMessage(`Weather: ${opt.label}`);
        };
        content.appendChild(btn);
    }
    Menus.toggle('ballMenu', true);
}

function openTimeSettingsMenu() {
    const content = document.getElementById('ballMenuContent');
    const title = document.getElementById('ballMenuTitle');
    if (!content) { return; }
    if (title) { title.innerText = 'Day / Night Control'; }
    content.innerHTML = '';

    const modes = [
        { id: 'auto', label: 'Auto (Clock)' },
        { id: 'day', label: 'Force Day' },
        { id: 'night', label: 'Force Night' },
    ];
    for (const m of modes) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.classList.add('menuButton');
        btn.innerText = m.label;
        btn.onclick = () => {
            timeOverride = m.id;
            const label = document.getElementById('actionsTime');
            if (label) { label.innerText = `Time: ${Util.titleCase(m.id)}`; }
            if (m.id === 'night') { updateNightOverlay('night', 0.48); }
            else if (m.id === 'day') { updateNightOverlay('day', 0); }
            else { updateNightOverlay(lastAutoDayNight.timeOfDay, lastAutoDayNight.opacity); }
            Menus.close();
            Game.showMessage(`Time: ${m.label}`);
        };
        content.appendChild(btn);
    }

    const row = document.createElement('div');
    row.classList.add('ballModalInfo');
    row.style.marginTop = '6px';
    row.innerText = 'Nightfall Hour (0-23):';
    content.appendChild(row);

    const hourInput = document.createElement('input');
    hourInput.type = 'number';
    hourInput.min = '0';
    hourInput.max = '23';
    hourInput.value = '20';
    hourInput.classList.add('menuSearchInput');
    hourInput.style.marginBottom = '6px';
    content.appendChild(hourInput);

    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.classList.add('menuButton');
    applyBtn.innerText = 'Apply Nightfall Hour';
    applyBtn.onclick = () => {
        const val = Math.max(0, Math.min(23, Math.floor(Number(hourInput.value) || 20)));
        timeOverride = 'auto';
        const label = document.getElementById('actionsTime');
        if (label) { label.innerText = 'Time: Auto'; }
        vscode.postMessage({ type: 'set_night_hours', nightStartHour: val });
        Menus.close();
        Game.showMessage(`Nightfall set to ${val}:00`);
    };
    content.appendChild(applyBtn);

    Menus.toggle('ballMenu', true);
}

function renderTrainerCard(card) {
    const content = document.getElementById('ballMenuContent');
    const title = document.getElementById('ballMenuTitle');
    if (!content || !card) { return; }
    if (title) { title.innerText = `Trainer Card · ${card.rank}`; }
    content.innerHTML = '';

    const lines = [
        `🏅 Rank: ${card.rank} (${card.badgesUnlocked} Badges)`,
        `🔥 Daily Streak: ${card.streakDays} day(s)`,
        `🐾 Team: ${card.petsCount} in Garden · ${card.storedCount} in PC Box`,
        `🏠 Houses Built: ${card.housesCount}`,
        `💻 Coding: ${card.saves} saves · ${card.commits} commits · ${card.pushes} pushes`,
        `💰 Total Gold Earned: ${Util.formatNumber(card.goldEarned)}$`,
        `📊 Sessions Played: ${card.sessions}`,
    ];
    for (const line of lines) {
        const row = document.createElement('div');
        row.classList.add('ballModalInfo');
        row.style.marginBottom = '4px';
        row.innerText = line;
        content.appendChild(row);
    }
    Menus.toggle('ballMenu', true);
}

const SPECIES_CRIES = {
    pikachu: 'Pika-pi!', bulbasaur: 'Bulba!', charmander: 'Char-char!',
    squirtle: 'Squirtle!', eevee: 'Vee-vee!', cyndaquil: 'Cynda!',
    totodile: 'Toto!', chikorita: 'Chiko!', gengar: 'Gen-gar!',
    lucario: 'Aura!', garchomp: 'Chomp!', rayquaza: 'Raaay!',
};

function generatePetChatReply(pet, prompt) {
    const msg = (prompt || '').toLowerCase();
    const rawSp = (pet.specie || 'pokemon').toLowerCase();
    const cry = SPECIES_CRIES[rawSp] || `${Util.titleCase(rawSp)}!`;
    const sp = Util.titleCase(pet.specie || 'Pokemon');
    const nature = pet.nature || 'Curious';
    if (/(hello|hi|hola|hey)/.test(msg)) {
        return `${sp}: ${nature === 'Shy' ? '...hi!' : `${cry} Hello!`}`;
    }
    if (/(battle|fight|spar|gym|strong)/.test(msg)) {
        return nature === 'Lazy' ? `${sp}: Maybe after a nap...` : `${sp}: Ready to battle!`;
    }
    if (/(hungry|food|berry|eat|comer)/.test(msg)) {
        return `${sp}: Berries sound yummy!`;
    }
    if (/(sleep|night|tired|dormir)/.test(msg)) {
        return Game.nightOverlayActive ? `${sp}: Cozy night vibes!` : `${sp}: Wide awake!`;
    }
    if (typeof WeatherSystem !== 'undefined' && WeatherSystem.mode === 'rain') {
        return `${sp}: Splish splash rain!`;
    }
    const defaults = {
        Energetic: `${sp}: Let's run around!`,
        Lazy: `${sp}: *yawns happily*`,
        Curious: `${sp}: What are we coding?`,
        Shy: `${sp}: *smiles quietly*`,
        Builder: `${sp}: Let's build more!`,
    };
    return defaults[nature] || `${sp}: Happy to be here!`;
}

function openSignpostMenu(signObj) {
    const content = document.getElementById('ballMenuContent');
    const title = document.getElementById('ballMenuTitle');
    if (!content || !signObj) { return; }

    if (title) { title.innerText = 'Garden Signpost'; }
    content.innerHTML = '';

    const info = document.createElement('div');
    info.classList.add('ballModalInfo');
    info.style.marginBottom = '6px';
    info.innerText = signObj.note ? `Current note: "${signObj.note}"` : 'Leave a custom note in your garden!';
    content.appendChild(info);

    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 48;
    input.placeholder = 'Enter signpost note...';
    input.value = signObj.note || '';
    input.classList.add('menuSearchInput');
    input.style.marginBottom = '6px';
    content.appendChild(input);

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.classList.add('menuButton');
    saveBtn.innerText = 'Save Note';
    saveBtn.onclick = () => {
        const note = input.value.trim().slice(0, 48);
        signObj.note = note;
        const decorIdx = typeof signObj.getDecorIndex === 'function' ? signObj.getDecorIndex() : -1;
        if (decorIdx >= 0) {
            vscode.postMessage({ type: 'update_decor_note', index: decorIdx, note });
        }
        Menus.close();
        if (note) { Game.showMessage(`📌 ${note}`); }
    };
    content.appendChild(saveBtn);

    Menus.toggle('ballMenu', true);
}

function openTournamentMenu() {
    const content = document.getElementById('ballMenuContent');
    const title = document.getElementById('ballMenuTitle');
    if (!content) { return; }

    if (title) { title.innerText = 'Garden Cup Tournament'; }
    content.innerHTML = '';

    const info = document.createElement('div');
    info.classList.add('ballModalInfo');
    info.style.marginBottom = '6px';
    info.innerText = 'Pick a Pokémon to challenge 3 NPC trainers for Gold & XP!';
    content.appendChild(info);

    if (Game.pets.length === 0) {
        const empty = document.createElement('div');
        empty.classList.add('ballModalInfo');
        empty.innerText = 'No Pokémon in your garden yet.';
        content.appendChild(empty);
    } else {
        Game.pets.forEach((pet, idx) => {
            const pd = pokedexData[idx];
            const lv = pd ? pdLevel(pd) : 0;
            const stats = pd && typeof pd.atk === 'number' ? ` · ATK ${pd.atk}/DEF ${pd.def}/SPD ${pd.spd}` : '';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.classList.add('menuButton');
            btn.innerText = `${pet.name} (Lv.${lv}${stats})`;
            btn.onclick = () => {
                vscode.postMessage({ type: 'run_tournament', petIndex: idx });
            };
            content.appendChild(btn);
        });
    }

    Menus.toggle('ballMenu', true);
    vscode.postMessage({ type: 'request_pokedex_silent' });
}

function renderTournamentResult(res) {
    const content = document.getElementById('ballMenuContent');
    const title = document.getElementById('ballMenuTitle');
    if (res.champion) {
        if (typeof SoundFX !== 'undefined') { SoundFX.play('evolve'); }
        if (typeof ParticleSystem !== 'undefined') {
            ParticleSystem.emit('sparkle', Game.windowSizeScaled.x / 2, Game.windowSizeScaled.y / 2, 16);
        }
    }
    if (!content) { return; }
    if (title) { title.innerText = res.champion ? `🏆 ${res.petName} Won the Cup!` : `${res.petName} — ${res.wonRounds}/${res.totalRounds} Wins`; }
    content.innerHTML = '';

    for (const line of (res.log || [])) {
        const row = document.createElement('div');
        row.classList.add('ballModalInfo');
        row.style.marginBottom = '4px';
        row.innerText = line;
        content.appendChild(row);
    }

    const summary = document.createElement('div');
    summary.classList.add('ballModalInfo');
    summary.style.marginTop = '6px';
    summary.innerText = `Rewards: +${res.rewardGold}$ · +${res.xpGained} XP${res.leveledUp ? ` · Level Up -> Lv.${res.newLevel}!` : ''}`;
    content.appendChild(summary);

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.classList.add('menuButton');
    backBtn.innerText = 'Back to Roster';
    backBtn.onclick = () => openTournamentMenu();
    content.appendChild(backBtn);

    Menus.toggle('ballMenu', true);
}

function openGymMenu(gymObj) {
    const content = document.getElementById('ballMenuContent');
    const title = document.getElementById('ballMenuTitle');
    if (!content || !gymObj) { return; }

    if (title) { title.innerText = `🏟 ${gymObj.gymName} (Lv.${gymObj.level})`; }
    content.innerHTML = '';

    const info = document.createElement('div');
    info.classList.add('ballModalInfo');
    info.style.marginBottom = '6px';
    const gcs = Game.gymChargeState || { percent: 0, ready: false, waiting: false, autoAccept: false, history: [] };
    const chargeTxt = gcs.waiting
        ? '⏳ Waiting for another Gym to be ready...'
        : (gcs.ready ? '🔋 Battery 100% — Ready for PvP (2× 💎)!' : `🔋 PvP Battery: ${gcs.percent ?? 0}%`);
    info.innerText = `Prestige: ${gymObj.prestige} · Wins: ${gymObj.wins} · Medals: ${gymObj.medals} 🏅\nDefenders (${gymObj.assignedPets.length}/3): ${gymObj.assignedPets.join(', ') || 'None'}\n${chargeTxt}`;
    content.appendChild(info);

    if (gymObj.assignedPets.length > 0) {
        if (gcs.waiting) {
            const cancelBtn = document.createElement('button');
            cancelBtn.type = 'button';
            cancelBtn.classList.add('menuButton');
            cancelBtn.innerText = '✕ Cancel Gym Wait';
            cancelBtn.onclick = () => {
                Menus.close();
                vscode.postMessage({ type: 'gym_cancel_wait' });
            };
            content.appendChild(cancelBtn);
        } else {
            const pvpBtn = document.createElement('button');
            pvpBtn.type = 'button';
            pvpBtn.classList.add('menuButton');
            pvpBtn.innerText = gcs.ready
                ? '⚔ Retar Gym PvP (Ready · 2× 💎)'
                : `⚔ Retar Gym PvP (${gcs.percent ?? 0}% / 100%)`;
            pvpBtn.onclick = () => {
                Menus.close();
                vscode.postMessage({ type: 'gym_challenge_pvp', gymId: gymObj.gymId });
            };
            content.appendChild(pvpBtn);
        }

        const autoBtn = document.createElement('button');
        autoBtn.type = 'button';
        autoBtn.classList.add('menuButton');
        autoBtn.innerText = gcs.autoAccept ? '🛡️ Auto-Accept at 100%: ON' : '🛡️ Auto-Accept at 100%: OFF';
        autoBtn.onclick = () => {
            Menus.close();
            vscode.postMessage({ type: 'gym_toggle_auto_accept', enabled: !gcs.autoAccept });
        };
        content.appendChild(autoBtn);
    }

    if (uiFlags.enableLocalSpar) {
        const battleBtn = document.createElement('button');
        battleBtn.type = 'button';
        battleBtn.classList.add('menuButton');
        battleBtn.innerText = '⚔ Challenge NPC Challenger';
        battleBtn.onclick = () => {
            Menus.close();
            vscode.postMessage({ type: 'gym_challenge', gymId: gymObj.gymId });
        };
        content.appendChild(battleBtn);
    }

    if (gymObj.level < 3) {
        const upCost = gymObj.level === 1 ? 400 : 800;
        const upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.classList.add('menuButton');
        upBtn.innerText = `⬆ Upgrade to Lv.${gymObj.level + 1} (${upCost}$)`;
        upBtn.onclick = () => {
            Menus.close();
            vscode.postMessage({ type: 'upgrade_gym', gymId: gymObj.gymId });
        };
        content.appendChild(upBtn);
    }

    const rosterHeader = document.createElement('div');
    rosterHeader.classList.add('ballModalInfo');
    rosterHeader.style.marginTop = '6px';
    rosterHeader.innerText = 'Assign / Remove Defenders (Passive XP + Auto-Defense):';
    content.appendChild(rosterHeader);

    const rosterWrap = document.createElement('div');
    if (Game.pets.length > 6) {
        const filterInput = document.createElement('input');
        filterInput.type = 'search';
        filterInput.className = 'menuSearchInput';
        filterInput.placeholder = 'Filter defender...';
        filterInput.style.marginBottom = '6px';
        filterInput.oninput = () => {
            const q = filterInput.value.trim().toLowerCase();
            for (const b of rosterWrap.querySelectorAll('button')) {
                const name = b.dataset.petName || '';
                b.style.display = !q || name.includes(q) ? '' : 'none';
            }
        };
        content.appendChild(filterInput);
    }

    for (const pet of Game.pets) {
        if (!pet || pet.isWild) { continue; }
        const assigned = gymObj.assignedPets.includes(pet.name);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.classList.add('menuButton');
        btn.dataset.petName = String(pet.name || '').toLowerCase();
        btn.innerText = assigned ? `✓ ${pet.name} (Defending - Remove)` : `+ Assign ${pet.name}`;
        btn.onclick = () => {
            Menus.close();
            vscode.postMessage({ type: 'assign_gym_pet', gymId: gymObj.gymId, petName: pet.name });
        };
        rosterWrap.appendChild(btn);
    }
    content.appendChild(rosterWrap);

    if (Array.isArray(gcs.history) && gcs.history.length > 0) {
        const histHeader = document.createElement('div');
        histHeader.classList.add('ballModalInfo');
        histHeader.style.marginTop = '6px';
        const lines = gcs.history.slice(0, 5).map(h =>
            `${h.won ? '🏆' : '🛡️'} vs ${h.opponent}: ${h.won ? `+${h.spriteCoinsDelta}💎` : `${h.goldDelta}G`}`
        );
        histHeader.innerText = `Recent Gym PvP:\n${lines.join('\n')}`;
        content.appendChild(histHeader);
    }

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.classList.add('menuButton');
    removeBtn.innerText = '🗑 Demolish Gym (+250$ Refund)';
    removeBtn.onclick = () => {
        Menus.close();
        vscode.postMessage({ type: 'remove_gym', gymId: gymObj.gymId });
    };
    content.appendChild(removeBtn);

    Menus.toggle('ballMenu', true);
}

function showStealthGymArenaBattle(message) {
    const result = message?.result;
    if (!result || !Array.isArray(result.rounds)) { return; }
    document.querySelectorAll('.gymStealthArenaCard').forEach(el => el.remove());

    const card = document.createElement('div');
    card.className = 'gymStealthArenaCard';
    const rounds = result.rounds;
    let idx = 0;

    const renderRound = () => {
        const r = rounds[idx] || rounds[rounds.length - 1];
        const done = idx >= rounds.length;
        const headerTxt = `[gym-sync] ${result.challengerOwner} (Lv.${result.challengerGymLevel}) vs ${result.defenderOwner} (Lv.${result.defenderGymLevel})`;
        const cName = r ? `${r.challengerFighter.name} (${r.challengerHpPct}%)` : '-';
        const dName = r ? `${r.defenderFighter.name} (${r.defenderHpPct}%)` : '-';
        const iWon = result.winnerSide === message.mySide;
        const footerTxt = done
            ? (iWon
                ? `Result: WIN · +${message.spriteCoinsDelta ?? result.winnerSpriteCoins} 💎${message.goldDelta > 0 ? ` +${message.goldDelta}G` : ''}`
                : `Result: LOSS · ${message.goldDelta ?? 0}G · +${result.loserXpPerDefender} XP`)
            : `Round ${r.round}/${rounds.length}: 🔴 ${cName} vs 🔴 ${dName}`;
        card.innerHTML = `
            <div class="gymStealthHeader">${headerTxt}</div>
            <div class="gymStealthStage">
                <div class="gymStealthSide">
                    <span class="gymStealthBuilding">🏛️</span>
                    <span class="gymStealthOwner">${result.challengerGymName}</span>
                </div>
                <div class="gymStealthBall">${done ? (result.winnerSide === 'challenger' ? '🏆' : '⚔️') : '🔴'}</div>
                <div class="gymStealthSide">
                    <span class="gymStealthBuilding">🏛️</span>
                    <span class="gymStealthOwner">${result.defenderGymName}</span>
                </div>
            </div>
            <div class="gymStealthFooter">${footerTxt}</div>
        `;
    };

    renderRound();
    document.body.appendChild(card);

    const timer = setInterval(() => {
        idx += 1;
        if (!card.isConnected) { clearInterval(timer); return; }
        renderRound();
        if (idx >= rounds.length) {
            clearInterval(timer);
            setTimeout(() => { card.remove(); }, 2800);
        }
    }, 2200);
}

function openHouseMenu(houseObj) {
    const content = document.getElementById('ballMenuContent');
    const title = document.getElementById('ballMenuTitle');
    if (!content || !houseObj) { return; }

    const level = houseObj.level ?? 1;
    if (title) { title.innerText = `${houseObj.ownerName}'s House (Lv.${level})`; }
    content.innerHTML = '';

    const info = document.createElement('div');
    info.classList.add('ballModalInfo');
    info.style.marginBottom = '6px';
    info.innerText = `Style: ${Util.titleCase(houseObj.style)} · Rest bonus: +${15 * level} HP / +${20 * level} STA`;
    content.appendChild(info);

    const restBtn = document.createElement('button');
    restBtn.type = 'button';
    restBtn.classList.add('menuButton');
    const owner = Game.pets.find(p => p.name === houseObj.ownerName);
    const isInside = Boolean(houseObj.occupiedByPet || owner?.insideHouse);
    restBtn.innerText = isInside ? '🚪 Call Out Pokémon' : '🏠 Call Pokémon Home';
    restBtn.onclick = () => {
        Menus.close();
        if (owner) {
            if (isInside) {
                owner.insideHouse = false;
                owner.restedBuff = true;
                houseObj.occupiedByPet = false;
                houseObj.occupiedUntilMs = 0;
                owner.say?.('✨ Ready!', 60);
            } else {
                sendPetIntoHouse(owner, houseObj);
            }
        }
    };
    content.appendChild(restBtn);

    const neighbors = Game.pets.filter(p => p && p.name !== houseObj.ownerName);
    if (neighbors.length > 0) {
        const inviteBtn = document.createElement('button');
        inviteBtn.type = 'button';
        inviteBtn.classList.add('menuButton');
        inviteBtn.innerText = 'Invite Neighbor to Visit';
        inviteBtn.onclick = () => {
            Menus.close();
            const visitor = neighbors[Util.randomExclusive(neighbors.length)];
            const doorPos = new Vec2(houseObj.pos.x, Math.min(visitor.maxPosY, houseObj.pos.y + houseObj.size.y + 4));
            if (typeof visitor.ai._navigateTo === 'function') { visitor.ai._navigateTo(doorPos, true); }
            else { visitor.ai.moveTowards(doorPos); }
            visitor.ai.showMood();
            const visitorIndex = Game.pets.indexOf(visitor);
            if (visitorIndex >= 0) {
                vscode.postMessage({ type: 'house_neighbor_visit', visitorIndex, ownerName: houseObj.ownerName });
            }
        };
        content.appendChild(inviteBtn);
    }

    if (level < 3) {
        const cost = level === 1 ? 200 : 400;
        const upgBtn = document.createElement('button');
        upgBtn.type = 'button';
        upgBtn.classList.add('menuButton');
        upgBtn.innerText = `Upgrade to Lv.${level + 1} (${cost}$)`;
        upgBtn.onclick = () => {
            Menus.close();
            vscode.postMessage({ type: 'upgrade_house', id: houseObj.houseId });
        };
        content.appendChild(upgBtn);
    }

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.classList.add('menuButton');
    removeBtn.innerText = '🗑 Demolish House';
    removeBtn.onclick = () => {
        Menus.close();
        if (owner && owner.insideHouse) {
            owner.insideHouse = false;
        }
        vscode.postMessage({ type: 'remove_house', id: houseObj.houseId });
    };
    content.appendChild(removeBtn);

    Menus.toggle('ballMenu', true);
}

function openCapturedBallMenu(ballObj) {
    const content = document.getElementById('ballMenuContent');
    const title = document.getElementById('ballMenuTitle');
    if (!content || !ballObj?.petData) { return; }

    const pet = ballObj.petData;
    const level = Math.min(pet.candyFed ?? 0, 100);
    if (title) { title.innerText = `${pet.name} (Lv. ${level})`; }
    content.innerHTML = '';

    const preview = document.createElement('div');
    preview.classList.add('ballModalPreview');
    const spriteSize = pet.spriteSize === 48 ? 48 : 32;
    const img = document.createElement('img');
    img.src = getPetSpriteUrl(pet);
    img.alt = pet.name;
    img.classList.add('pokedexSprite');
    img.style.width = `${spriteSize}px`;
    img.style.height = `${spriteSize}px`;
    preview.appendChild(img);

    const info = document.createElement('div');
    info.classList.add('ballModalInfo');
    info.innerText = `${pet.specie} · Lv. ${level}${pet.heldItem ? ' · Holding item' : ''}`;
    preview.appendChild(info);
    content.appendChild(preview);

    const summonBtn = document.createElement('button');
    summonBtn.type = 'button';
    summonBtn.classList.add('menuButton');
    summonBtn.innerText = `Summon ${pet.name}`;
    summonBtn.onclick = () => {
        Menus.close();
        if (typeof window.FarmFX !== 'undefined' && ballObj?.pos) {
            window.FarmFX.triggerPokeballBeam(ballObj.pos.x + 8, ballObj.pos.y + 8, false);
        }
        vscode.postMessage({ type: 'summon_captured_ball', id: ballObj.ballId });
    };
    content.appendChild(summonBtn);

    const pickupBtn = document.createElement('button');
    pickupBtn.type = 'button';
    pickupBtn.classList.add('menuButton');
    pickupBtn.innerText = 'Pick Up & Store Poké Ball';
    pickupBtn.onclick = () => {
        Menus.close();
        if (typeof window.FarmFX !== 'undefined' && ballObj?.pos) {
            window.FarmFX.triggerPokeballBeam(ballObj.pos.x + 8, ballObj.pos.y + 8, true);
        }
        vscode.postMessage({ type: 'pickup_captured_ball', id: ballObj.ballId });
    };
    content.appendChild(pickupBtn);

    Menus.toggle('ballMenu', true);
}

function selectConsumable(id) {
    //Check if player has this item
    if (Game.getItemCount(id) <= 0) {
        Game.showMessage('None left!');
        return;
    }

    //Close menus
    Menus.close();

    //Set selected consumable and toggle candy action
    Game.setSelectedConsumable(id);
    Game.setAction(Action.CANDY);

    //Update cursor to show the selected consumable sprite
    const info = ConsumableCatalogMap.get(id);
    if (info) {
        const el = document.getElementById('cursor');
        el.style.setProperty('--consumable-x', `${-info.cursorOffset.x}px`);
        el.style.setProperty('--consumable-y', `${-info.cursorOffset.y}px`);
    }
}

let pcBoxPage = 0;
const PC_BOX_SIZE = 6;

function openBackpack() {
    //Get content container
    const content = document.getElementById('backpackContent');
    content.innerHTML = '';
    const query = (document.getElementById('backpackSearch')?.value ?? '').trim().toLowerCase();

    //Get owned items
    const inv = Game.inventory;
    const ownedIds = Object.keys(inv).filter(id => inv[id] > 0).filter(id => {
        if (!query) { return true; }
        const info = ConsumableCatalogMap.get(id);
        const name = (info ? info.name : id).toLowerCase();
        return name.includes(query) || id.includes(query);
    });
    const allStoredBalls = Game.storedBalls ?? [];
    const filteredBalls = allStoredBalls
        .map((pet, idx) => ({ pet, idx }))
        .filter(({ pet }) => !query || pet.name.toLowerCase().includes(query) || pet.specie.toLowerCase().includes(query));

    if (filteredBalls.length > 0) {
        const totalBoxes = Math.max(1, Math.ceil(filteredBalls.length / PC_BOX_SIZE));
        if (pcBoxPage >= totalBoxes) { pcBoxPage = totalBoxes - 1; }
        const start = pcBoxPage * PC_BOX_SIZE;
        const pageBalls = filteredBalls.slice(start, start + PC_BOX_SIZE);

        const header = document.createElement('div');
        header.classList.add('backpackSectionHeader');
        header.innerText = `PC Box ${pcBoxPage + 1}/${totalBoxes} (${filteredBalls.length} stored)`;
        content.appendChild(header);

        if (totalBoxes > 1) {
            const pager = document.createElement('div');
            pager.classList.add('pcBoxPager');
            const prevBtn = document.createElement('button');
            prevBtn.type = 'button';
            prevBtn.classList.add('menuButton', 'sellButton');
            prevBtn.innerText = '< Prev';
            prevBtn.disabled = pcBoxPage === 0;
            prevBtn.onclick = () => { pcBoxPage = Math.max(0, pcBoxPage - 1); openBackpack(); };
            const nextBtn = document.createElement('button');
            nextBtn.type = 'button';
            nextBtn.classList.add('menuButton', 'sellButton');
            nextBtn.innerText = 'Next >';
            nextBtn.disabled = pcBoxPage >= totalBoxes - 1;
            nextBtn.onclick = () => { pcBoxPage = Math.min(totalBoxes - 1, pcBoxPage + 1); openBackpack(); };
            pager.appendChild(prevBtn);
            pager.appendChild(nextBtn);
            content.appendChild(pager);
        }

        pageBalls.forEach(({ pet, idx }) => {
            const row = document.createElement('div');
            row.classList.add('backpackRow');

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.classList.add('menuButton', 'storeButton');

            const img = document.createElement('img');
            img.src = getPetSpriteUrl(pet);
            img.alt = pet.name;
            img.classList.add('pokedexSprite');
            img.style.width = '32px';
            img.style.height = '32px';
            btn.appendChild(img);

            const label = document.createElement('span');
            const lv = Math.min(pet.candyFed ?? 0, 100);
            label.innerText = `${pet.name} (Lv. ${lv}) · Summon`;
            btn.appendChild(label);
            btn.onclick = () => {
                Menus.close();
                vscode.postMessage({ type: 'summon_stored_ball', index: idx });
            };
            row.appendChild(btn);
            content.appendChild(row);
        });
    }

    if (ownedIds.length === 0 && filteredBalls.length === 0) {
        //Empty backpack
        const empty = document.createElement('span');
        empty.classList.add('menuButton');
        empty.innerText = 'Empty';
        empty.style.textAlign = 'center';
        empty.style.cursor = 'default';
        content.appendChild(empty);
    } else {
        //List owned consumables
        for (const id of ownedIds) {
            const info = ConsumableCatalogMap.get(id);
            const name = info ? info.name : Util.titleCase(id.replaceAll('_', ' '));
            const count = inv[id];
            const sellPrice = info ? Math.floor(info.price * 0.7) : 0;

            //Row container
            const row = document.createElement('div');
            row.classList.add('backpackRow');

            const element = document.createElement('button');
            element.type = 'button';
            element.classList.add('menuButton', 'storeButton');

            //Consumables sprites
            if (info) {
                const imgBox = document.createElement('div');
                const img = document.createElement('div');
                img.style.setProperty('--image', `url('./sprites/consumables.png')`);
                img.style.setProperty('--width', '32px');
                img.style.setProperty('--height', '32px');
                img.style.setProperty('--scale', `${50 / 32}`);
                img.style.setProperty('--spriteOffset', `${-info.spriteOffset.x}px ${-info.spriteOffset.y}px`);
                imgBox.prepend(img);
                element.appendChild(imgBox);
            }

            const text = document.createElement('span');
            text.innerText = `${name} x${count}`;
            if (info?.stat) {
                text.appendChild(document.createElement('br'));
                const statSpan = document.createElement('span');
                statSpan.classList.add('storeButtonStat');
                statSpan.innerText = info.stat;
                text.appendChild(statSpan);
            }
            element.appendChild(text);

            element.onclick = () => selectConsumable(id);
            if (info && (info.category === 'stone' || info.category === 'held' || info.category === 'candy')) {
                element.draggable = true;
                element.title = 'Click to use, or drag onto a Pokémon in the garden';
                element.addEventListener('dragstart', (e) => {
                    draggedConsumableId = id;
                    if (e.dataTransfer) {
                        e.dataTransfer.setData('text/plain', id);
                        e.dataTransfer.effectAllowed = 'copy';
                    }
                    setTimeout(() => {
                        const menusEl = document.getElementById('menus');
                        if (menusEl) { menusEl.classList.add('draggingToCanvas'); }
                    }, 0);
                });
                element.addEventListener('dragend', () => {
                    draggedConsumableId = null;
                    const menusEl = document.getElementById('menus');
                    if (menusEl) { menusEl.classList.remove('draggingToCanvas'); }
                });
            }
            row.appendChild(element);

            //Sell buttons
            if (sellPrice > 0) {
                const sellRow = document.createElement('div');
                sellRow.classList.add('backpackSellRow');

                const sellOne = document.createElement('button');
                sellOne.type = 'button';
                sellOne.classList.add('menuButton', 'sellButton');
                sellOne.innerText = `Sell 1 · ${sellPrice}$`;
                sellOne.onclick = (e) => {
                    e.stopPropagation();
                    vscode.postMessage({ type: 'sell_consumable', consumableId: id, quantity: 1 });
                };
                sellRow.appendChild(sellOne);

                if (count > 1) {
                    const sellAll = document.createElement('button');
                    sellAll.type = 'button';
                    sellAll.classList.add('menuButton', 'sellButton');
                    sellAll.innerText = `Sell All · ${sellPrice * count}$`;
                    sellAll.onclick = (e) => {
                        e.stopPropagation();
                        vscode.postMessage({ type: 'sell_consumable', consumableId: id, quantity: count });
                    };
                    sellRow.appendChild(sellAll);
                }

                row.appendChild(sellRow);
            }

            content.appendChild(row);
        }
    }

    //Show backpack
    content.scrollTop = 0;
    Menus.toggle('backpack', true);
}

//Pokédex
let pokedexData = [];
let draggedConsumableId = null;
let inspectedPetIndex = -1;

function openPokedex() {
    //Request fresh pet data from extension
    vscode.postMessage({ type: 'request_pokedex' });
}

/** Dynamic HP bar color: green >50%, orange ≤50%, red ≤25%. */
function applyHpBarColor(fill, hpPercent) {
    if (hpPercent <= 25) {
        fill.style.background = '#e44';
    } else if (hpPercent <= 50) {
        fill.style.background = '#e98a2a';
    } else {
        fill.style.background = '';
    }
}

/**
 * Updates the open pokédex's HP/stamina bars in place from pokedexData -
 * avoids a full rebuild (and the sprite reload flicker) on every stat tick.
 */
function updatePokedexStats() {
    const entries = document.querySelectorAll('#pokedexContent .pokedexEntry');
    if (entries.length !== pokedexData.length) {
        renderPokedex(true);
        return;
    }
    entries.forEach((entry, i) => {
        const pet = pokedexData[i];
        const bars = entry.querySelectorAll('.pokedexBar');
        if (bars.length < 2) { return; }

        const hp = pet.hp ?? 0;
        const maxHp = pet.maxHp ?? 50;
        const hpPercent = maxHp > 0 ? (hp / maxHp) * 100 : 0;
        const hpFill = bars[0].querySelector('.pokedexBarFill');
        const hpLabel = bars[0].querySelector('.pokedexBarLabel');
        if (hpFill) {
            hpFill.style.width = `${hpPercent}%`;
            applyHpBarColor(hpFill, hpPercent);
        }
        if (hpLabel) { hpLabel.innerText = `HP ${hp}/${maxHp}`; }

        const stamina = pet.stamina ?? 0;
        const maxStamina = pet.maxStamina ?? 50;
        const staFill = bars[1].querySelector('.pokedexBarFill');
        const staLabel = bars[1].querySelector('.pokedexBarLabel');
        if (staFill) { staFill.style.width = `${maxStamina > 0 ? (stamina / maxStamina) * 100 : 0}%`; }
        if (staLabel) { staLabel.innerText = `STA ${stamina}/${maxStamina}`; }
    });
}

function renderPokedex(preserveScroll) {
    const content = document.getElementById('pokedexContent');
    const prevScroll = preserveScroll ? content.scrollTop : 0;
    content.innerHTML = '';

    // Draggable evolution stones & Everstone tray
    const stoneItems = ConsumableCatalog.filter(c => (c.category === 'stone' || c.category === 'held') && Game.getItemCount(c.id) > 0);
    if (stoneItems.length > 0 && pokedexData.length > 0) {
        const tray = document.createElement('div');
        tray.classList.add('pokedexStoneTray');

        const trayLabel = document.createElement('div');
        trayLabel.classList.add('pokedexStoneTrayLabel');
        trayLabel.innerText = 'Drag stone / Everstone onto a Pokémon:';
        tray.appendChild(trayLabel);

        const trayList = document.createElement('div');
        trayList.classList.add('pokedexStoneList');
        for (const stone of stoneItems) {
            const chip = document.createElement('div');
            chip.classList.add('pokedexStoneChip');
            chip.draggable = true;
            chip.title = `${stone.name} (x${Game.getItemCount(stone.id)}) - Drag onto a Pokémon`;

            const icon = document.createElement('div');
            icon.classList.add('pokedexStoneChipIcon');
            icon.style.backgroundPosition = `${-stone.cursorOffset.x / 2}px ${-stone.cursorOffset.y / 2}px`;
            chip.appendChild(icon);

            const countSpan = document.createElement('span');
            countSpan.innerText = `${stone.name.replace(' Stone', '')} x${Game.getItemCount(stone.id)}`;
            chip.appendChild(countSpan);

            chip.addEventListener('dragstart', (e) => {
                draggedConsumableId = stone.id;
                if (e.dataTransfer) {
                    e.dataTransfer.setData('text/plain', stone.id);
                    e.dataTransfer.effectAllowed = 'copy';
                }
            });
            chip.addEventListener('dragend', () => {
                draggedConsumableId = null;
            });

            trayList.appendChild(chip);
        }
        tray.appendChild(trayList);
        content.appendChild(tray);
    }

    const query = (document.getElementById('pokedexSearch')?.value ?? '').trim().toLowerCase();
    const visiblePets = pokedexData.filter(pet => {
        if (!query) { return true; }
        if (query === 'shiny') { return Boolean(pet.isShiny); }
        return pet.name.toLowerCase().includes(query)
            || pet.specie.toLowerCase().includes(query)
            || (pet.nature && pet.nature.toLowerCase().includes(query));
    });

    if (visiblePets.length === 0) {
        const empty = document.createElement('span');
        empty.classList.add('pokedexEntry');
        empty.innerText = pokedexData.length === 0 ? 'No Pokémon yet' : 'No matching Pokémon';
        empty.style.textAlign = 'center';
        content.appendChild(empty);
    } else {
        for (const pet of visiblePets) {
            const entry = document.createElement('div');
            entry.classList.add('pokedexEntry');

            // Accept dropped evolution stones / Everstone
            entry.addEventListener('dragover', (e) => {
                if (!draggedConsumableId) { return; }
                e.preventDefault();
                entry.classList.add('dragOver');
            });
            entry.addEventListener('dragleave', () => {
                entry.classList.remove('dragOver');
            });
            entry.addEventListener('drop', (e) => {
                e.preventDefault();
                entry.classList.remove('dragOver');
                const itemId = draggedConsumableId || e.dataTransfer?.getData('text/plain');
                draggedConsumableId = null;
                if (!itemId) { return; }
                const petIndex = pokedexData.indexOf(pet);
                if (petIndex < 0) { return; }
                vscode.postMessage({ type: 'use_consumable', consumableId: itemId, index: petIndex });
            });

            //Sprite column (pokemon + held item slot)
            const spriteCol = document.createElement('div');
            spriteCol.classList.add('pokedexSpriteCol');

            //Sprite (sized per pokemon, vec 0,0)
            const spriteSize = pet.spriteSize === 48 ? 48 : 32;
            const sprite = document.createElement('img');
            sprite.src = getPetSpriteUrl(pet);
            sprite.alt = pet.name;
            sprite.classList.add('pokedexSprite');
            sprite.style.width = `${spriteSize}px`;
            sprite.style.height = `${spriteSize}px`;
            spriteCol.appendChild(sprite);

            //Held item slot
            const heldSlot = document.createElement('div');
            heldSlot.classList.add('pokedexHeldSlot');
            if (pet.heldItem) {
                const itemInfo = ConsumableCatalogMap.get(pet.heldItem);
                if (itemInfo) {
                    const itemIcon = document.createElement('div');
                    itemIcon.classList.add('pokedexHeldIcon');
                    itemIcon.style.backgroundPosition = `${-itemInfo.cursorOffset.x}px ${-itemInfo.cursorOffset.y}px`;
                    itemIcon.title = `${itemInfo.name} (click to remove)`;
                    itemIcon.onclick = (e) => {
                        e.stopPropagation();
                        const petIndex = pokedexData.indexOf(pet);
                        if (petIndex < 0) { return; }
                        vscode.postMessage({ type: 'unequip_item', index: petIndex });
                    };
                    heldSlot.appendChild(itemIcon);

                    const removeBtn = document.createElement('button');
                    removeBtn.type = 'button';
                    removeBtn.classList.add('pokedexRemoveStoneBtn');
                    removeBtn.innerText = 'Remove';
                    removeBtn.title = `Remove ${itemInfo.name}`;
                    removeBtn.onclick = (e) => {
                        e.stopPropagation();
                        const petIndex = pokedexData.indexOf(pet);
                        if (petIndex < 0) { return; }
                        vscode.postMessage({ type: 'unequip_item', index: petIndex });
                    };
                    spriteCol.appendChild(heldSlot);
                    spriteCol.appendChild(removeBtn);
                } else {
                    spriteCol.appendChild(heldSlot);
                }
            } else {
                spriteCol.appendChild(heldSlot);
            }
            entry.appendChild(spriteCol);

            //Info column
            const info = document.createElement('div');
            info.classList.add('pokedexInfo');

            const nameEl = document.createElement('span');
            nameEl.classList.add('pokedexName');
            nameEl.innerText = pet.isShiny ? `✨ ${pet.name}` : pet.name;
            nameEl.title = 'Click to rename';
            nameEl.onclick = (e) => {
                e.stopPropagation();
                const petIndex = pokedexData.indexOf(pet);
                if (petIndex < 0) {return;}
                vscode.postMessage({ type: 'request_rename_specific_pet', index: petIndex });
            };
            info.appendChild(nameEl);

            // Level + friendship row
            const levelRow = document.createElement('div');
            levelRow.classList.add('pokedexLevelRow');

            const level = pdLevel(pet);
            const levelEl = document.createElement('span');
            levelEl.classList.add('pokedexLevel');
            const statsLabel = (typeof pet.atk === 'number') ? ` · ATK ${pet.atk} DEF ${pet.def} SPD ${pet.spd}` : '';
            levelEl.innerText = pet.nature ? `Lv. ${level} (${pet.xp ?? 0}/100 XP) · ${pet.nature}${statsLabel}` : `Lv. ${level}${statsLabel}`;
            levelRow.appendChild(levelEl);

            // Friendship message
            const friendship = pet.friendship ?? 0;
            let friendshipMsg;
            if (friendship >= 255) {friendshipMsg = 'Perfect Bond';}
            else if (friendship >= 200) {friendshipMsg = 'Strong Bond';}
            else if (friendship >= 150) {friendshipMsg = 'Very Friendly';}
            else if (friendship >= 100) {friendshipMsg = 'Becoming Friendly';}
            else if (friendship >= 50) {friendshipMsg = 'Neutral';}
            else {friendshipMsg = 'Dislikes Trainer';}
            const friendshipEl = document.createElement('span');
            friendshipEl.classList.add('pokedexFriendship');
            friendshipEl.innerText = friendshipMsg;
            levelRow.appendChild(friendshipEl);

            info.appendChild(levelRow);

            if (pet.evolutionHint) {
                const evoEl = document.createElement('div');
                evoEl.classList.add('pokedexEvoHint');
                evoEl.innerText = pet.evolutionHint;
                info.appendChild(evoEl);
            }

            // HP bar
            const hp = pet.hp ?? 0;
            const maxHp = pet.maxHp ?? 50;
            const hpPercent = maxHp > 0 ? (hp / maxHp) * 100 : 0;
            const hpBar = document.createElement('div');
            hpBar.classList.add('pokedexBar');
            const hpFill = document.createElement('div');
            hpFill.classList.add('pokedexBarFill', 'hp');
            hpFill.style.width = `${hpPercent}%`;
            applyHpBarColor(hpFill, hpPercent);
            hpBar.appendChild(hpFill);
            const hpLabel = document.createElement('span');
            hpLabel.classList.add('pokedexBarLabel');
            hpLabel.innerText = `HP ${hp}/${maxHp}`;
            hpBar.appendChild(hpLabel);
            info.appendChild(hpBar);

            // Stamina bar
            const stamina = pet.stamina ?? 0;
            const maxStamina = pet.maxStamina ?? 50;
            const staminaBar = document.createElement('div');
            staminaBar.classList.add('pokedexBar');
            const staminaFill = document.createElement('div');
            staminaFill.classList.add('pokedexBarFill', 'stamina');
            staminaFill.style.width = `${maxStamina > 0 ? (stamina / maxStamina) * 100 : 0}%`;
            staminaBar.appendChild(staminaFill);
            const staminaLabel = document.createElement('span');
            staminaLabel.classList.add('pokedexBarLabel');
            staminaLabel.innerText = `STA ${stamina}/${maxStamina}`;
            staminaBar.appendChild(staminaLabel);
            info.appendChild(staminaBar);

            // Action buttons row
            const actions = document.createElement('div');
            actions.classList.add('pokedexActions');

            // Feed Candy button
            const candyCount = Game.inventory?.['candy'] || 0;
            const candyBtn = document.createElement('button');
            candyBtn.type = 'button';
            candyBtn.classList.add('pokedexFeedBtn');
            candyBtn.innerText = `Feed Candy x1`;
            candyBtn.disabled = candyCount <= 0;
            candyBtn.onclick = (e) => {
                e.stopPropagation();
                const petIndex = pokedexData.indexOf(pet);
                if (petIndex < 0) {return;}
                vscode.postMessage({ type: 'use_consumable', consumableId: 'candy', index: petIndex });
            };
            actions.appendChild(candyBtn);

            // Feed Food button - find first food/potion that restores stamina in inventory
            const bestFood = ConsumableCatalog.find(c =>
                (c.category === 'food' || c.category === 'potion')
                && Game.inventory?.[c.id] > 0
            );
            const foodBtn = document.createElement('button');
            foodBtn.type = 'button';
            foodBtn.classList.add('pokedexFeedBtn');
            foodBtn.innerText = bestFood ? `Feed ${bestFood.name}` : 'No food';
            foodBtn.disabled = !bestFood;
            foodBtn.onclick = (e) => {
                e.stopPropagation();
                if (!bestFood) {return;}
                const petIndex = pokedexData.indexOf(pet);
                if (petIndex < 0) {return;}
                vscode.postMessage({ type: 'use_consumable', consumableId: bestFood.id, index: petIndex });
            };
            actions.appendChild(foodBtn);

            info.appendChild(actions);

            entry.appendChild(info);
            content.appendChild(entry);
        }
    }

    content.scrollTop = prevScroll;
    Menus.toggle('pokedex', true);
}

function toggleActionDecor() {
    //Close actions menu
    Menus.close();

    //Toggle decor mode
    DecorMode.toggle();
}

//Badges & daily reward calendar
let badgesData = null;      //Last payload from the extension
let badgesRequested = false; //True while waiting for data to open the menu
let badgesRequestedAt = 0;   //Auto-open only honored shortly after the click
let badgeTab = 'badges';    //'badges' | 'calendar'
let selectedBadgeId = null;

const BADGES_REQUEST_WINDOW_MS = 3000;

function openBadges() {
    badgesRequested = true;
    badgesRequestedAt = Date.now();
    vscode.postMessage({ type: 'request_badges' });
}

function setBadgeTab(tab) {
    badgeTab = tab;
    //Switching tabs starts fresh: no lingering selection or scroll position
    selectedBadgeId = null;
    document.getElementById('badgeTabBadges').toggleAttribute('active', tab === 'badges');
    document.getElementById('badgeTabCalendar').toggleAttribute('active', tab === 'calendar');
    renderBadgesMenu();
    document.getElementById('badgesContent').scrollTop = 0;
}

/** Resets the badges view to its default state (badge tab, nothing selected). */
function resetBadgesView() {
    badgeTab = 'badges';
    selectedBadgeId = null;
    document.getElementById('badgeTabBadges').toggleAttribute('active', true);
    document.getElementById('badgeTabCalendar').toggleAttribute('active', false);
    document.getElementById('badgesContent').scrollTop = 0;
}

function handleBadgesData(value) {
    if (typeof value !== 'object' || value === null) { return; }
    badgesData = value;
    if (Menus.current === 'badgesMenu') {
        renderBadgesMenu();
    } else if (badgesRequested) {
        badgesRequested = false;
        // Open when the reply arrives promptly after the click and the user
        // hasn't navigated elsewhere - a stale flag must never let a later
        // unsolicited refresh (e.g. a badge unlock) hijack the screen.
        const promptReply = Date.now() - badgesRequestedAt < BADGES_REQUEST_WINDOW_MS;
        if (promptReply && (!Menus.current || Menus.current === 'actions')) {
            renderBadgesMenu();
            Menus.toggle('badgesMenu', true);
        }
    }
}

function renderBadgesMenu() {
    if (!badgesData) { return; }
    const content = document.getElementById('badgesContent');
    const dock = document.getElementById('badgeDetailDock');
    // Preserve the scroll position across re-renders (selecting a badge or a
    // background data refresh must not jump the list back to the top)
    const prevScroll = content.scrollTop;
    content.innerHTML = '';
    dock.innerHTML = '';
    dock.hidden = true;
    if (badgeTab === 'calendar') {
        renderCalendarTab(content);
    } else {
        renderBadgeTab(content);
        renderBadgeDetailDock(dock);
    }
    content.scrollTop = prevScroll;
}

function applyBadgeSprite(el, achievement) {
    // Inline background-image URLs resolve against the DOCUMENT base (not the
    // stylesheet), so they must be absolute webview URIs via Game.mediaURI.
    const sheet = achievement.unlocked ? 'badges.png' : 'badges_locked.png';
    el.style.backgroundImage = `url('${Game.mediaURI}sprites/${sheet}')`;
    el.style.backgroundPosition = `${-achievement.col * 32}px ${-achievement.row * 32}px`;
}

function renderBadgeTab(content) {
    const achievements = Array.isArray(badgesData.achievements) ? badgesData.achievements : [];
    const unlockedCount = achievements.filter(a => a.unlocked).length;

    const summary = document.createElement('div');
    summary.classList.add('badgeSummary');
    summary.innerText = `Badges ${unlockedCount}/${achievements.length}`;
    content.appendChild(summary);

    const grid = document.createElement('div');
    grid.classList.add('badgeGrid');
    for (const achievement of achievements) {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.classList.add('badgeCell');
        cell.title = achievement.unlocked ? achievement.name : `${achievement.name} (locked)`;
        if (!achievement.unlocked) { cell.setAttribute('locked', ''); }
        if (achievement.id === selectedBadgeId) { cell.setAttribute('selected', ''); }

        const sprite = document.createElement('span');
        sprite.classList.add('badgeSprite');
        applyBadgeSprite(sprite, achievement);
        cell.appendChild(sprite);

        cell.onclick = () => {
            selectedBadgeId = achievement.id === selectedBadgeId ? null : achievement.id;
            renderBadgesMenu();
        };
        grid.appendChild(cell);
    }
    content.appendChild(grid);
}

/** Renders the selected badge's details into the fixed dock below the grid. */
function renderBadgeDetailDock(dock) {
    const achievements = Array.isArray(badgesData.achievements) ? badgesData.achievements : [];
    const selected = achievements.find(a => a.id === selectedBadgeId);
    if (!selected) { return; }

    dock.hidden = false;
    const detail = document.createElement('div');
    detail.classList.add('badgeDetail');
    {
        const name = document.createElement('span');
        name.classList.add('badgeDetailName');
        name.innerText = selected.name;
        detail.appendChild(name);

        const title = document.createElement('span');
        title.classList.add('badgeDetailTitle');
        title.innerText = selected.unlocked ? `✓ ${selected.title}` : selected.title;
        detail.appendChild(title);

        const desc = document.createElement('span');
        desc.classList.add('badgeDetailDesc');
        desc.innerText = selected.description;
        detail.appendChild(desc);

        if (selected.rewardText) {
            const reward = document.createElement('span');
            reward.classList.add('badgeDetailReward');
            reward.innerText = `Reward: ${selected.rewardText}`;
            detail.appendChild(reward);
        }

        if (selected.unlocked) {
            const when = document.createElement('span');
            when.classList.add('badgeDetailDesc');
            const date = selected.unlockedAt ? new Date(selected.unlockedAt) : null;
            when.innerText = date && !Number.isNaN(date.getTime())
                ? `Earned on ${date.toLocaleDateString()}`
                : 'Earned';
            detail.appendChild(when);
        } else {
            const bar = document.createElement('div');
            bar.classList.add('badgeProgressBar');
            const fill = document.createElement('div');
            fill.classList.add('badgeProgressFill');
            const pct = selected.target > 0 ? (selected.current / selected.target) * 100 : 0;
            fill.style.width = `${Math.min(100, pct)}%`;
            bar.appendChild(fill);
            const label = document.createElement('span');
            label.classList.add('badgeProgressLabel');
            label.innerText = `${selected.current}/${selected.target}`;
            bar.appendChild(label);
            detail.appendChild(bar);
        }
    }
    dock.appendChild(detail);
}

function renderCalendarTab(content) {
    const calendar = badgesData.calendar;
    if (!calendar) { return; }

    const header = document.createElement('div');
    header.classList.add('calendarHeader');
    const [yearStr, monthStr] = String(calendar.month).split('-');
    const monthDate = new Date(Number(yearStr), Number(monthStr) - 1, 1);
    header.innerText = Number.isNaN(monthDate.getTime())
        ? 'Daily Rewards'
        : monthDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    content.appendChild(header);

    //Hint only while today's reward is still unclaimed
    if (!calendar.claimedDays.includes(calendar.today)) {
        const hint = document.createElement('div');
        hint.classList.add('calendarHint');
        hint.innerText = "Click today's glowing day to claim your reward!";
        content.appendChild(hint);
    }

    const grid = document.createElement('div');
    grid.classList.add('calendarGrid');
    for (let day = 1; day <= calendar.daysInMonth; day++) {
        const reward = calendar.rewards?.[day - 1] ?? {};
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.classList.add('calendarCell');
        cell.title = `Day ${day}: ${reward.text ?? ''}`;

        //Day number + the reward shown right in the cell
        const dayLabel = document.createElement('span');
        dayLabel.classList.add('calendarDay');
        dayLabel.innerText = `${day}`;
        cell.appendChild(dayLabel);

        const rewardLabel = document.createElement('span');
        rewardLabel.classList.add('calendarReward');
        //Keep it short - the cells are ~27px wide ("+" marks item days;
        //the tooltip carries the full reward text)
        rewardLabel.innerText = `${reward.gold ?? 0}g${reward.hasItems ? '+' : ''}`;
        cell.appendChild(rewardLabel);

        if (calendar.claimedDays.includes(day)) {
            cell.setAttribute('claimed', '');
        } else if (day === calendar.today) {
            cell.setAttribute('today', '');
            cell.onclick = () => vscode.postMessage({ type: 'claim_calendar_day', day });
        } else if (day < calendar.today) {
            cell.setAttribute('missed', '');
        }
        grid.appendChild(cell);
    }
    content.appendChild(grid);
}

//Store menu
let lastStoreView = { type: 'root' };
const BUILD_SHORTCUT_LIMIT = 3;
const recentBuildItems = [];

function getBuildShortcutKey(item) {
    return item.kind === 'decoration'
        ? `decoration:${item.category}:${item.name}`
        : `seed:${item.plantId}`;
}

function resolveBuildShortcut(item) {
    if (item?.kind === 'decoration') {
        const preset = DecorationPreset[item.category]?.[item.name];
        if (!preset) { return null; }
        return {
            label: preset.name,
            image: 'decoration.png',
            width: preset.size.x,
            height: preset.size.y,
            offsetX: preset.spriteOffset.x,
            offsetY: preset.spriteOffset.y,
        };
    }

    if (item?.kind === 'seed') {
        const seed = PlantCatalog.find(entry => entry.id === item.plantId);
        if (!seed) { return null; }
        const ripePhase = seed.growthHours.length;
        return {
            label: seed.name,
            image: 'plants.png',
            width: seed.size[0],
            height: seed.size[1],
            offsetX: seed.spriteOffset[0] + seed.phaseStep[0] * ripePhase,
            offsetY: seed.spriteOffset[1] + seed.phaseStep[1] * ripePhase,
        };
    }

    return null;
}

function renderBuildShortcuts() {
    const slots = document.querySelectorAll('.buildShortcutSlot');
    slots.forEach((slot, index) => {
        const item = recentBuildItems[index];
        const details = item ? resolveBuildShortcut(item) : null;
        slot.replaceChildren();

        if (!details) {
            slot.disabled = true;
            slot.title = '';
            slot.setAttribute('aria-label', 'Empty recent build slot');
            return;
        }

        const preview = document.createElement('span');
        preview.classList.add('buildShortcutSprite');
        preview.style.setProperty('--shortcut-image', `url('./sprites/${details.image}')`);
        preview.style.setProperty('--shortcut-width', `${details.width}px`);
        preview.style.setProperty('--shortcut-height', `${details.height}px`);
        preview.style.setProperty('--shortcut-offset', `${-details.offsetX}px ${-details.offsetY}px`);
        preview.style.setProperty('--shortcut-scale', `${28 / Math.max(details.width, details.height)}`);
        slot.appendChild(preview);
        slot.disabled = false;
        slot.title = details.label;
        slot.setAttribute('aria-label', `Place ${details.label} again`);
    });
}

function rememberBuildShortcut(item) {
    if (!resolveBuildShortcut(item)) { return; }
    const key = getBuildShortcutKey(item);
    const previousIndex = recentBuildItems.findIndex(entry => getBuildShortcutKey(entry) === key);
    if (previousIndex >= 0) { recentBuildItems.splice(previousIndex, 1); }
    recentBuildItems.unshift(item);
    recentBuildItems.splice(BUILD_SHORTCUT_LIMIT);
    renderBuildShortcuts();
}

function clearBuildShortcuts() {
    recentBuildItems.length = 0;
    renderBuildShortcuts();
}

function hasPendingBuildPurchase() {
    return Game.decoration.some(item => item.isPendingPurchase);
}

function beginDecorationPlacement(category, name) {
    const preset = DecorationPreset[category]?.[name];
    if (!preset || typeof preset.price !== 'number') { return; }
    if (hasPendingBuildPurchase()) {
        Game.showMessage('Place the current item first!', true);
        return;
    }
    if (Game.money < preset.price) {
        Game.showMessage('Not enough gold!');
        return;
    }

    Menus.close();
    const decor = new Decoration(preset);
    decor.setPendingPurchase(category, name);
    DecorMode.toggle(true);

    const decorCenterRelativePos = decor.size.mult(0.5);
    decor.moveTo(decor.snapPos(Cursor.posScaled.sub(decorCenterRelativePos)));
    decor.startDragging(decorCenterRelativePos);
}

function beginSeedPlacement(seedOrId) {
    const seed = typeof seedOrId === 'string'
        ? PlantCatalog.find(entry => entry.id === seedOrId)
        : seedOrId;
    if (!seed) { return; }
    if (hasPendingBuildPurchase()) {
        Game.showMessage('Place the current item first!', true);
        return;
    }
    if (Game.money < seed.price) {
        Game.showMessage('Not enough gold!');
        return;
    }

    Menus.close();
    const plant = new Plant({
        plantId: seed.id,
        index: Game.plants.length,
        phase: 0,
        size: seed.size,
        spriteOffset: seed.spriteOffset,
        phaseStep: seed.phaseStep,
        price: seed.price,
        totalPhases: seed.growthHours.length + 1,
    });
    plant.setPendingPurchase();
    DecorMode.toggle(true);

    const plantCenterRelativePos = plant.size.mult(0.5);
    plant.moveTo(plant.snapPos(Cursor.posScaled.sub(plantCenterRelativePos)));
    plant.startDragging(plantCenterRelativePos);
}

function activateBuildShortcut(index) {
    const item = recentBuildItems[index];
    if (!item) { return; }
    if (item.kind === 'decoration') {
        beginDecorationPlacement(item.category, item.name);
    } else if (item.kind === 'seed') {
        beginSeedPlacement(item.plantId);
    }
}

renderBuildShortcuts();

/** Finalizes Build Mode and reopens the last visited shop page. */
function toggleActionStore() {
    // The + button explicitly FINALIZES any pending purchase (unlike Close,
    // which cancels it) before leaving Build Mode.
    for (const decoration of Game.decoration) {
        if (decoration.isPendingPurchase) { decoration.stopDragging(); }
    }
    DecorMode.toggle(false);

    // Game.setAction() closes menus, so reopen after that transition completes.
    setTimeout(() => {
        switch (lastStoreView.type) {
            case 'seeds':
                openStoreSeedsMenu();
                break;
            case 'consumables':
                openStoreConsumablesMenu();
                break;
            case 'category':
                openStoreCategoryMenu(lastStoreView.category);
                break;
            case 'root':
            default:
                openStoreMenu();
                break;
        }
    }, 0);
}

/** Resets a menu's scroll now and after layout (elements render on a timer). */
function resetMenuScroll(content) {
    content.scrollTop = 0;
    setTimeout(() => { content.scrollTop = 0; }, 0);
}

function createStoreItem(name, price, stat) {
    //Item element (a real button so store items are keyboard-accessible)
    const element = document.createElement('button');
    element.type = 'button';
    element.classList.add('menuButton', 'storeButton');

    //Name text element
    const text = document.createElement('span');
    text.innerText = Util.titleCase(name.toLowerCase().replaceAll('_', ' '));
    element.append(text);

    //Add stat label
    if (stat) {
        text.appendChild(document.createElement('br'));
        const statSpan = document.createElement('span');
        statSpan.classList.add('storeButtonStat');
        statSpan.innerText = stat;
        text.appendChild(statSpan);
    }

    //Add price to text
    if (typeof price === 'number') {
        text.appendChild(document.createElement('br'));
        const priceSpan = document.createElement('span');
        priceSpan.classList.add('storeButtonMoney');
        if (price > 0 && price > Game.money) { priceSpan.setAttribute('expensive', ''); }
        priceSpan.innerText = price === 0 ? 'Free' : `${price}$`;
        text.appendChild(priceSpan);
    }

    //Return element
    return element;
}

const extShopState = {
    species: [],
    unlocked: new Set(),
    spriteCoins: 0,
    petCount: 0,
    maxPokemon: 6,
    page: 0,
    pageSize: 24,
    filtersReady: false,
};

function openExtendedShop() {
    Menus.toggle('extendedShop', true);
    vscode.postMessage({ type: 'request_extended_catalog' });
}

function populateExtendedShopFilters() {
    if (extShopState.filtersReady || extShopState.species.length === 0) { return; }
    extShopState.filtersReady = true;

    const typeSel = document.getElementById('extShopType');
    if (typeSel) {
        const types = new Set();
        for (const sp of extShopState.species) {
            for (const t of (sp.types || [])) { types.add(String(t)); }
        }
        for (const t of [...types].sort()) {
            const opt = document.createElement('option');
            opt.value = t.toLowerCase();
            opt.textContent = t.charAt(0).toUpperCase() + t.slice(1);
            typeSel.appendChild(opt);
        }
    }

    const genSel = document.getElementById('extShopGen');
    if (genSel) {
        const gens = [...new Set(extShopState.species.map(sp => Number(sp.generation)).filter(Boolean))].sort((a, b) => a - b);
        for (const g of gens) {
            const opt = document.createElement('option');
            opt.value = String(g);
            opt.textContent = `Gen ${g}`;
            genSel.appendChild(opt);
        }
    }
}

function getExtendedPreviewUrl(sp) {
    const baseForm = Array.isArray(sp.forms) ? sp.forms[0] : null;
    const spriteKey = baseForm?.sprite ?? sp.name.toLowerCase().replaceAll(' ', '_');
    if (window.__spriteUriOverrides && window.__spriteUriOverrides[spriteKey]) {
        return window.__spriteUriOverrides[spriteKey];
    }
    if (baseForm?.pmdId) {
        return `https://raw.githubusercontent.com/PMDCollab/SpriteCollab/master/portrait/${baseForm.pmdId}/Normal.png`;
    }
    return `${Game.mediaURI}sprites/ui/pokedex.png`;
}

function renderExtendedShop() {
    const grid = document.getElementById('extendedShopGrid');
    const coinsEl = document.getElementById('extendedShopCoins');
    const pageInfo = document.getElementById('extShopPageInfo');
    const prevBtn = document.getElementById('extShopPrevBtn');
    const nextBtn = document.getElementById('extShopNextBtn');
    if (!grid) { return; }

    if (coinsEl) {
        coinsEl.textContent = `💎 ${extShopState.spriteCoins} · ${extShopState.petCount}/${extShopState.maxPokemon}`;
    }

    const query = (document.getElementById('extShopSearch')?.value ?? '').trim().toLowerCase();
    const typeFilter = (document.getElementById('extShopType')?.value ?? '').trim().toLowerCase();
    const rarityFilter = (document.getElementById('extShopRarity')?.value ?? '').trim().toLowerCase();
    const genFilter = (document.getElementById('extShopGen')?.value ?? '').trim();
    const unlockedOnly = Boolean(document.getElementById('extShopUnlockedOnly')?.checked);

    const rarityRank = { common: 1, uncommon: 2, rare: 3, legendary: 4 };
    const filtered = extShopState.species.filter(sp => {
        const isUnlocked = extShopState.unlocked.has(String(sp.name).toLowerCase());
        if (unlockedOnly && !isUnlocked) { return false; }
        if (query && !String(sp.name).toLowerCase().includes(query)) { return false; }
        if (rarityFilter && String(sp.rarityTier).toLowerCase() !== rarityFilter) { return false; }
        if (genFilter && String(sp.generation) !== genFilter) { return false; }
        if (typeFilter && !(sp.types || []).some(t => String(t).toLowerCase() === typeFilter)) { return false; }
        return true;
    }).sort((a, b) => {
        const ra = rarityRank[String(a.rarityTier).toLowerCase()] ?? 99;
        const rb = rarityRank[String(b.rarityTier).toLowerCase()] ?? 99;
        if (ra !== rb) { return ra - rb; }
        return Number(a.id ?? 0) - Number(b.id ?? 0);
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / extShopState.pageSize));
    if (extShopState.page >= totalPages) { extShopState.page = totalPages - 1; }
    if (extShopState.page < 0) { extShopState.page = 0; }

    const start = extShopState.page * extShopState.pageSize;
    const pageItems = filtered.slice(start, start + extShopState.pageSize);

    grid.innerHTML = '';
    if (extShopState.goldExchange) {
        const ge = extShopState.goldExchange;
        const exRow = document.createElement('div');
        exRow.className = 'extShopCard';
        exRow.style.gridColumn = '1 / -1';
        exRow.style.display = 'flex';
        exRow.style.flexDirection = 'row';
        exRow.style.alignItems = 'center';
        exRow.style.justifyContent = 'space-between';
        exRow.style.gap = '6px';
        exRow.style.padding = '6px 8px';

        const infoDiv = document.createElement('div');
        infoDiv.style.fontSize = '9px';
        infoDiv.style.lineHeight = '1.3';
        const discTxt = ge.discountRemaining > 0 ? ` · -80% Newcomer (${ge.discountRemaining} left)` : '';
        infoDiv.textContent = `💱 Gold → 1 💎 · Daily ${ge.dailyCount}/${ge.dailyLimit}${discTxt}`;
        exRow.appendChild(infoDiv);

        const exBtn = document.createElement('button');
        exBtn.type = 'button';
        exBtn.className = 'extShopActionBtn';
        exBtn.style.width = 'auto';
        exBtn.style.padding = '4px 8px';
        exBtn.disabled = Boolean(ge.limitReached);
        exBtn.textContent = ge.limitReached ? 'Daily Limit (5/5)' : `Exchange ${Number(ge.finalPrice).toLocaleString()}G`;
        exBtn.onclick = () => { vscode.postMessage({ type: 'exchange_gold_for_coin' }); };
        exRow.appendChild(exBtn);
        grid.appendChild(exRow);
    }
    if (pageItems.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'extShopCardMeta';
        empty.style.gridColumn = '1 / -1';
        empty.style.padding = '16px';
        empty.textContent = 'No Pokémon match these filters.';
        grid.appendChild(empty);
    } else {
        const rarityBonusText = {
            common: ' · +5% Arena',
            uncommon: ' · +15% Arena',
            rare: ' · +25% Arena',
            legendary: ' · +40% Arena',
        };
        const gardenFull = extShopState.petCount >= extShopState.maxPokemon;
        const inGardenCounts = new Map();
        if (typeof Game !== 'undefined' && Array.isArray(Game.pets)) {
            for (const p of Game.pets) {
                const key = String(p?.specie || '').toLowerCase();
                if (key) { inGardenCounts.set(key, (inGardenCounts.get(key) || 0) + 1); }
            }
        }
        const fragment = document.createDocumentFragment();
        for (const sp of pageItems) {
            const isUnlocked = extShopState.unlocked.has(String(sp.name).toLowerCase());
            const inGarden = inGardenCounts.get(String(sp.name).toLowerCase()) || 0;
            const card = document.createElement('div');
            card.className = `extShopCard${isUnlocked ? ' unlocked' : ''}`;

            const img = document.createElement('img');
            img.className = 'extShopCardImg';
            img.loading = 'lazy';
            img.alt = sp.name;
            img.src = getExtendedPreviewUrl(sp);
            const pmdId = sp.forms?.[0]?.pmdId;
            img.onerror = () => {
                if (pmdId && !img.dataset.fallbackTried) {
                    img.dataset.fallbackTried = '1';
                    img.src = `https://raw.githubusercontent.com/PMDCollab/SpriteCollab/master/sprite/${pmdId}/Walk-Anim.png`;
                } else {
                    img.src = `${Game.mediaURI}sprites/ui/pokedex.png`;
                }
            };

            const nameEl = document.createElement('div');
            nameEl.className = 'extShopCardName';
            nameEl.textContent = sp.name;

            const rarityEl = document.createElement('span');
            const rTier = String(sp.rarityTier || 'common').toLowerCase();
            rarityEl.className = `extShopRarity ${rTier}`;
            rarityEl.textContent = `${rTier}${rarityBonusText[rTier] ?? ''}`;

            const metaEl = document.createElement('div');
            metaEl.className = 'extShopCardMeta';
            metaEl.textContent = `Gen ${sp.generation} · ${(sp.types || []).join('/')}`;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `extShopActionBtn${isUnlocked ? ' unlocked' : ''}`;
            const canAfford = isUnlocked || extShopState.spriteCoins >= Number(sp.spriteCoinCost ?? 0);
            btn.disabled = gardenFull || !canAfford;
            if (gardenFull) {
                btn.textContent = isUnlocked ? '✅ Garden Full' : `🔒 ${sp.spriteCoinCost} 💎`;
            } else if (isUnlocked) {
                btn.textContent = '✅ Summon';
            } else {
                btn.textContent = `🔒 ${sp.spriteCoinCost} 💎`;
            }
            btn.onclick = () => {
                btn.disabled = true;
                btn.textContent = 'Loading...';
                vscode.postMessage({ type: 'unlock_or_summon_extended', specieName: sp.name });
            };

            card.append(img, nameEl, rarityEl, metaEl);
            if (inGarden > 0) {
                const gardenBadge = document.createElement('span');
                gardenBadge.className = 'extShopInGarden';
                gardenBadge.textContent = `In Garden ×${inGarden}`;
                card.appendChild(gardenBadge);
            }
            card.appendChild(btn);
            fragment.appendChild(card);
        }
        grid.appendChild(fragment);
    }

    if (pageInfo) {
        pageInfo.textContent = `Page ${extShopState.page + 1} / ${totalPages} (${filtered.length})`;
    }
    if (prevBtn) { prevBtn.disabled = extShopState.page <= 0; }
    if (nextBtn) { nextBtn.disabled = extShopState.page >= totalPages - 1; }

    // Prefetch next page thumbnails silently for instant pagination
    if (extShopState.page + 1 < totalPages) {
        const nextStart = (extShopState.page + 1) * extShopState.pageSize;
        const nextItems = filtered.slice(nextStart, nextStart + extShopState.pageSize);
        for (const sp of nextItems) {
            const url = getExtendedPreviewUrl(sp);
            if (url && /^https:/i.test(url)) {
                const pre = new Image();
                pre.src = url;
            }
        }
    }
}

function openStoreMenu() {
    lastStoreView = { type: 'root' };
    //Empty list
    const content = document.getElementById('storeContent');
    content.innerHTML = '';
    content.classList.add('storeGrid');
    content.classList.remove('groundTilesGrid');

    //Top left back button goes to actions menu on root store
    const backButton = document.getElementById('storeBackBtn');
    if (backButton) {
        backButton.innerText = 'Back';
        backButton.onclick = () => Menus.toggle('actions', true);
    }

    //Build all categories into a fragment (single DOM insertion)
    const fragment = document.createDocumentFragment();

    //Create Daily Deals category
    const dealsElement = createStoreItem('Daily Deals (-30%)');
    dealsElement.classList.add('storeCategoryButton');
    const dealsIcon = document.createElement('img');
    dealsIcon.src = `${Game.mediaURI}sprites/ui/gold.png`;
    dealsIcon.alt = 'Daily Deals';
    dealsElement.prepend(dealsIcon);
    dealsElement.onclick = () => {
        vscode.postMessage({ type: 'request_daily_deals' });
        openStoreDailyDealsMenu();
    };
    fragment.appendChild(dealsElement);

    //Create consumables category
    const consumablesElement = createStoreItem('Consumables');
    consumablesElement.classList.add('storeCategoryButton');
    const consumablesIcon = document.createElement('img');
    consumablesIcon.src = `${Game.mediaURI}sprites/ui/consumables.png`;
    consumablesIcon.alt = 'Consumables';
    consumablesElement.prepend(consumablesIcon);
    consumablesElement.onclick = () => openStoreConsumablesMenu();
    fragment.appendChild(consumablesElement);

    //Create seeds category
    const seedsElement = createStoreItem('Seeds');
    seedsElement.classList.add('storeCategoryButton');
    const seedsIcon = document.createElement('img');
    seedsIcon.src = `${Game.mediaURI}sprites/ui/seeds.png`;
    seedsIcon.alt = 'Seeds';
    seedsElement.prepend(seedsIcon);
    seedsElement.onclick = () => openStoreSeedsMenu();
    fragment.appendChild(seedsElement);

    //Create decoration categories
    for (const category of Object.keys(DecorationPreset)) {
        //Create item element
        const element = createStoreItem(category);
        element.classList.add('storeCategoryButton');
        const icon = document.createElement('img');
        const iconName = category === 'GROUND_TILES' ? 'tiles' : category.toLowerCase();
        icon.src = `${Game.mediaURI}sprites/ui/${iconName}.png`;
        icon.alt = category;
        element.prepend(icon);
        element.onclick = () => openStoreCategoryMenu(category);
        fragment.appendChild(element);
    }
    content.appendChild(fragment);

    resetMenuScroll(content);

    //Show store menu
    Menus.toggle('store', true);
}

function openStoreCategoryMenu(category) {
    if (!DecorationPreset[category]) {
        openStoreMenu();
        return;
    }
    lastStoreView = { type: 'category', category };
    //Empty list
    const content = document.getElementById('storeContent');
    content.innerHTML = '';
    content.classList.add('storeGrid');
    content.classList.toggle('groundTilesGrid', category === 'GROUND_TILES');

    //Top left back button goes to categories list
    const backButton = document.getElementById('storeBackBtn');
    if (backButton) {
        backButton.innerText = 'Back';
        backButton.onclick = openStoreMenu;
    }

    //Create category items (built into a fragment - some categories have 50+ items)
    const fragment = document.createDocumentFragment();
    for (const name of Object.keys(DecorationPreset[category])) {
        //Get decoration preset
        const preset = DecorationPreset[category][name];
        const isGroundTile = category === 'GROUND_TILES';

        //Create item element
        const element = createStoreItem(preset.name, preset.price);
        if (isGroundTile) {
            const text = element.querySelector(':scope > span');
            if (text) { text.remove(); }
            element.title = preset.name;
            element.setAttribute('aria-label', preset.name);
        }
        fragment.appendChild(element);

        //Add image to element
        const imgBox = document.createElement('div');
        const img = document.createElement('div');
        img.style.setProperty('--image', `url('./sprites/decoration.png')`);
        img.style.setProperty('--width', `${preset.size.x}px`);
        img.style.setProperty('--height', `${preset.size.y}px`);
        img.style.setProperty('--scale', `${50 / Math.max(preset.size.x, preset.size.y)}`);
        img.style.setProperty('--spriteOffset', `${-preset.spriteOffset.x}px ${-preset.spriteOffset.y}px`);
        imgBox.prepend(img);
        element.prepend(imgBox);

        //Add buy function
        element.onclick = () => beginDecorationPlacement(category, name);
    }
    content.appendChild(fragment);

    resetMenuScroll(content);
    Menus.toggle('store', true);
}

let dailyDealsCache = [];

function openStoreDailyDealsMenu() {
    lastStoreView = { type: 'daily_deals' };
    const content = document.getElementById('storeContent');
    content.innerHTML = '';
    content.classList.add('storeGrid');
    content.classList.remove('groundTilesGrid');

    const backButton = document.getElementById('storeBackBtn');
    if (backButton) {
        backButton.innerText = 'Back';
        backButton.onclick = openStoreMenu;
    }

    const fragment = document.createDocumentFragment();
    for (const deal of dailyDealsCache) {
        const item = ConsumableCatalogMap.get(deal.id);
        if (!item) { continue; }
        const element = createStoreItem(`${item.name} (-30%)`, deal.discountPrice, `Was ${deal.originalPrice}$ · ${item.stat}`);
        const imgBox = document.createElement('div');
        const img = document.createElement('div');
        img.style.setProperty('--image', `url('./sprites/consumables.png')`);
        img.style.setProperty('--width', '32px');
        img.style.setProperty('--height', '32px');
        img.style.setProperty('--scale', `${50 / 32}`);
        img.style.setProperty('--spriteOffset', `${-item.spriteOffset.x}px ${-item.spriteOffset.y}px`);
        imgBox.prepend(img);
        element.prepend(imgBox);
        element.onclick = () => {
            if (Game.money < deal.discountPrice) {
                Game.showMessage('Not enough gold!');
                return;
            }
            vscode.postMessage({ type: 'buy_consumable', consumableId: item.id, quantity: 1, dailyDeal: true });
            Game.showMessage(`Bought ${item.name} (Daily Deal)!`);
        };
        fragment.appendChild(element);
    }
    content.appendChild(fragment);
    resetMenuScroll(content);
    Menus.toggle('store', true);
}

function openStoreConsumablesMenu() {
    lastStoreView = { type: 'consumables' };
    //Empty list
    const content = document.getElementById('storeContent');
    content.innerHTML = '';
    content.classList.add('storeGrid');
    content.classList.remove('groundTilesGrid');

    //Top left back button goes to categories list
    const backButton = document.getElementById('storeBackBtn');
    if (backButton) {
        backButton.innerText = 'Back';
        backButton.onclick = openStoreMenu;
    }

    //Create consumable items from catalog (styled like decoration presets)
    const fragment = document.createDocumentFragment();
    for (const item of ConsumableCatalog) {
        const element = createStoreItem(item.name, item.price, item.stat);

        //Add sprite image (using decoration sprite sheet temporarily)
        const imgBox = document.createElement('div');
        const img = document.createElement('div');
        img.style.setProperty('--image', `url('./sprites/consumables.png')`);
        img.style.setProperty('--width', '32px');
        img.style.setProperty('--height', '32px');
        img.style.setProperty('--scale', `${50 / 32}`);
        img.style.setProperty('--spriteOffset', `${-item.spriteOffset.x}px ${-item.spriteOffset.y}px`);
        imgBox.prepend(img);
        element.prepend(imgBox);

        //Add buy function
        element.onclick = () => {
            if (Game.money < item.price) {
                Game.showMessage('Not enough gold!');
                return;
            }
            vscode.postMessage({ type: 'buy_consumable', consumableId: item.id, quantity: 1 });
            Game.showMessage(`Bought ${item.name}!`);
        };
        fragment.appendChild(element);
    }
    content.appendChild(fragment);

    resetMenuScroll(content);
    Menus.toggle('store', true);
}

function openStoreSeedsMenu() {
    lastStoreView = { type: 'seeds' };
    //Empty list
    const content = document.getElementById('storeContent');
    content.innerHTML = '';
    content.classList.add('storeGrid');
    content.classList.remove('groundTilesGrid');

    //Top left back button goes to categories list
    const backButton = document.getElementById('storeBackBtn');
    if (backButton) {
        backButton.innerText = 'Back';
        backButton.onclick = openStoreMenu;
    }

    //Create seed items from catalog
    for (const seed of PlantCatalog) {
        const typeLabel = seed.harvestType === 'single' ? 'One-time' : 'Regrows';
        const stat = `${typeLabel} · Ripe: ${seed.growthHours.reduce((a, b) => a + b, 0)}h`;
        const element = createStoreItem(seed.name, seed.price, stat);

        //Add sprite preview (last phase = ripe)
        // Seed sprites in the shop
        const maxPhase = seed.growthHours.length;
        const ripeX = seed.spriteOffset[0] + seed.phaseStep[0] * maxPhase;
        const ripeY = seed.spriteOffset[1] + seed.phaseStep[1] * maxPhase;
        const imgBox = document.createElement('div');
        const img = document.createElement('div');
        img.style.setProperty('--image', `url('./sprites/plants.png')`);
        img.style.setProperty('--width', `16px`);
        img.style.setProperty('--height', `16px`);
        img.style.setProperty('--scale', `${50 / Math.max(seed.size[0], seed.size[1])}`);
        img.style.setProperty('--spriteOffset', `${-ripeX}px ${-ripeY}px`);
        imgBox.prepend(img);
        element.prepend(imgBox);

        //Add buy function
        element.onclick = () => beginSeedPlacement(seed);
        content.appendChild(element);
    }

    resetMenuScroll(content);
    Menus.toggle('store', true);
}

function refreshStorePrices() {
    const priceElements = document.querySelectorAll('#storeContent .storeButtonMoney');
    for (const el of priceElements) {
        const price = Number.parseInt(el.innerText);
        if (!Number.isNaN(price)) {
            if (price > Game.money) {
                el.setAttribute('expensive', '');
            } else {
                el.removeAttribute('expensive');
            }
        }
    }
}

// Evolution messages can arrive faster than the canvas animation completes (for
// example, when two candies are fed in quick succession). Keep a queue per pet
// index so each swap starts from the form produced by the previous animation.
const evolutionMessageQueues = new Map();
// Pet index → active blink/continue timeout, so in-flight animations can be
// cancelled when pets are removed or the game resets.
const evolutionTimers = new Map();
// Pet index → pet currently frozen (update shadowed / possibly hidden) by an
// in-flight blink animation, so cancellation can restore it.
const evolutionFrozenPets = new Map();

/** Cancels every queued and in-flight evolution animation. */
function cancelAllEvolutions() {
    for (const timer of evolutionTimers.values()) { clearTimeout(timer); }
    evolutionTimers.clear();
    // Restore pets caught mid-blink - otherwise they stay frozen (no-op
    // update) and possibly invisible (setActive(false) from a blink step)
    for (const pet of evolutionFrozenPets.values()) {
        delete pet.update;
        pet.setActive(true);
    }
    evolutionFrozenPets.clear();
    evolutionMessageQueues.clear();
}

function enqueueEvolution(message) {
    const idx = message.index;
    if (!Number.isInteger(idx) || idx < 0) { return; }

    let queue = evolutionMessageQueues.get(idx);
    if (!queue) {
        queue = [];
        evolutionMessageQueues.set(idx, queue);
    }

    queue.push(message);
    if (queue.length === 1) { playNextEvolution(idx, queue); }
}

function playNextEvolution(idx, queue) {
    if (evolutionMessageQueues.get(idx) !== queue || queue.length === 0) { return; }

    const message = queue[0];
    const oldPet = Game.pets[idx];
    if (!oldPet) {
        evolutionMessageQueues.delete(idx);
        return;
    }

    let completed = false;
    function completeEvolution() {
        if (completed) { return; }
        completed = true;
        evolutionTimers.delete(idx);

        // Reset/removal may have cancelled this queue while the animation ran.
        if (evolutionMessageQueues.get(idx) !== queue) { return; }
        queue.shift();
        if (queue.length === 0) {
            evolutionMessageQueues.delete(idx);
        } else {
            // Give the newly-created form a moment to appear before evolving it.
            evolutionTimers.set(idx, setTimeout(() => playNextEvolution(idx, queue), 300));
        }
    }

    // Freeze the pet at idle during evolution and prevent AI movement by
    // shadowing update() on the instance; deleting the own property restores
    // the prototype's update, so the pet can never stay frozen.
    oldPet.animate('idle', true);
    oldPet.update = function () {
        // Skip AI updates (no movement), only run base rendering.
    };
    evolutionFrozenPets.set(idx, oldPet);
    function unfreeze() {
        delete oldPet.update;
        if (evolutionFrozenPets.get(idx) === oldPet) { evolutionFrozenPets.delete(idx); }
    }

    const blinkPhases = [
        { count: 3, interval: 300 },
        { count: 4, interval: 200 },
        { count: 5, interval: 140 },
        { count: 6, interval: 100 },
        { count: 8, interval: 70 },
        { count: 12, interval: 40 },
        { count: 16, interval: 25 },
    ];
    let phaseIdx = 0;
    let phaseStep = 0;

    function doBlink() {
        // Abort if the pet was removed or replaced during animation.
        if (Game.pets[idx] !== oldPet) {
            unfreeze();
            oldPet.setActive(true);
            completeEvolution();
            return;
        }
        if (phaseIdx >= blinkPhases.length) {
            unfreeze();
            oldPet.setActive(true);
            performEvolutionSwap();
            return;
        }

        const phase = blinkPhases[phaseIdx];
        phaseStep++;
        oldPet.setActive(phaseStep % 2 === 0);
        if (phaseStep >= phase.count) {
            phaseIdx++;
            phaseStep = 0;
        }

        const nextInterval = blinkPhases[Math.min(phaseIdx, blinkPhases.length - 1)].interval;
        evolutionTimers.set(idx, setTimeout(doBlink, nextInterval));
    }

    function performEvolutionSwap() {
        const preservedPos = oldPet.pos;
        oldPet.ai?.dispose();
        Game.objects.removeItem(oldPet);
        Game.pets.splice(idx, 1);

        const specie = message.specie.toLowerCase();
        const generation = (message.color ?? 'generation 1').toString();
        const form = (message.form ?? message.specie).toString();
        const sprite = (message.sprite ?? form).toString().toLowerCase().replaceAll(' ', '_');
        const spriteSize = message.spriteSize === 48 ? 48 : 32;
        const newPet = new Pokemon(message.name, specie, generation, form, sprite, spriteSize);

        if (preservedPos) {
            newPet.moveTo(preservedPos);
            if (typeof ParticleSystem !== 'undefined') {
                ParticleSystem.emit('smoke', preservedPos.x + 16, preservedPos.y + 16, 14);
                ParticleSystem.emit('sparkle', preservedPos.x + 16, preservedPos.y + 16, 12);
            }
        }
        newPet.animate('special', true);

        // Pokemon's constructor appends it; put it back at the original index.
        Game.pets.removeItem(newPet);
        Game.pets.splice(idx, 0, newPet);
        completeEvolution();
    }

    evolutionTimers.set(idx, setTimeout(doBlink, 200));
}

//Messages from VSCode
function handleGameMessage(message) {
    switch (message.type.toLowerCase()) {
        case 'session_state':
            document.getElementById('sessionNotice').hidden = !message.readOnly;
            if (message.readOnly) {
                Menus.close();
                DecorMode.toggle(false);
                stopPetPlay();
            }
            break;
        case 'init':
            if (message.uiFlags) { applyUiFlags(message.uiFlags); }
            if (message.preferences) { applyPreferences(message.preferences); }
            document.body.removeAttribute('hide');
            document.body.style.display = '';
            break;
        case 'reset':
            cancelAllEvolutions();
            stopPetPlay();
            clearBuildShortcuts();
            //Remove via remove() paths so AI timers are disposed - but pets
            //and decorations are already gone host-side, so strip the lists
            //first and only detach the objects locally
            for (const pet of [...Game.pets]) {
                pet.ai?.dispose();
                Game.objects.removeItem(pet);
            }
            Game.pets = [];
            for (const decor of Game.decoration) { Game.objects.removeItem(decor); }
            Game.decoration = [];
            Game.plants.length = 0;
            Menus.close();
            DecorMode.toggle(false);
            break;
        case 'catalog':
            applyCatalog(message);
            break;
        case 'sprite_uri_overrides':
            if (message.overrides && typeof message.overrides === 'object') {
                window.__spriteUriOverrides = Object.assign(window.__spriteUriOverrides || {}, message.overrides);
            }
            break;

        case 'money':
            Game.setMoney(message.value);
            {
                const hudMoneyEl = document.getElementById('hudMoneyText');
                if (hudMoneyEl) { hudMoneyEl.innerText = Util.formatNumber(Math.max(0, Number(message.value) || 0)); }
            }
            // Show reward message if amount is included (e.g. wild catch)
            if (typeof message.reward === 'number' && message.reward !== 0) {
                const formatted = Util.formatNumber(Math.abs(message.reward));
                Game.showMessage(`${message.reward >= 0 ? '+' : '-'}${formatted}$`);
            }
            // Refresh store price indicators if store is open
            if (Menus.current === 'store') { refreshStorePrices(); }
            break;
        case 'inventory':
            if (typeof message.value === 'object') {
                Game.setInventory(message.value);
            }
            // Re-render backpack if open so owned counts stay fresh
            if (Menus.current === 'backpack') { openBackpack(); }
            // Refresh pokédex if open (candy counts, food availability may have changed)
            if (Menus.current === 'pokedex') { vscode.postMessage({ type: 'request_pokedex' }); }
            break;
        case 'tournament_result':
            renderTournamentResult(message);
            break;
        case 'daily_deals':
            dailyDealsCache = Array.isArray(message.deals) ? message.deals : [];
            if (Menus.current === 'store' && lastStoreView?.type === 'daily_deals') {
                openStoreDailyDealsMenu();
            }
            break;
        case 'trainer_card':
            renderTrainerCard(message.card);
            break;
        case 'day_night':
            lastAutoDayNight = { timeOfDay: message.timeOfDay, opacity: message.opacity };
            if (timeOverride === 'auto') {
                updateNightOverlay(message.timeOfDay, message.opacity);
            }
            break;
        case 'evolution':
            enqueueEvolution(message);
            break;
        case 'pokedex':
            pokedexData = Array.isArray(message.value) ? message.value : [];
            renderPokedex(Menus.current === 'pokedex');
            if (inspectedPetIndex >= 0 && !document.getElementById('petInspectHud')?.hidden) {
                openPetInspectHud(inspectedPetIndex);
            }
            break;
        case 'pokedex_silent':
            pokedexData = Array.isArray(message.value) ? message.value : [];
            if (inspectedPetIndex >= 0 && !document.getElementById('petInspectHud')?.hidden) {
                const pet = Game.pets[inspectedPetIndex];
                const pd = pokedexData[inspectedPetIndex];
                const metaEl = document.getElementById('petHudMeta');
                const unequipBtn = document.getElementById('petHudUnequipBtn');
                if (pd && metaEl) {
                    const lv = pdLevel(pd);
                    const itemInfo = pd.heldItem ? ConsumableCatalogMap.get(pd.heldItem) : null;
                    const combatText = (typeof pd.atk === 'number') ? ` · ATK ${pd.atk}/DEF ${pd.def}/SPD ${pd.spd}` : '';
                    metaEl.innerText = `Lv.${lv} (${pd.xp ?? 0}/100 XP) · ${pd.nature ?? pet?.nature ?? 'Curious'} · HP ${pd.hp ?? 50}/${pd.maxHp ?? 50}${combatText}${pet?.isNocturnal ? ' · 🌙 Nocturnal' : ''}${itemInfo ? ` · Holding ${itemInfo.name}` : ''}`;
                    if (unequipBtn) {
                        unequipBtn.hidden = !pd.heldItem;
                        if (itemInfo) { unequipBtn.innerText = `Remove ${itemInfo.name}`; }
                    }
                }
            }
            break;
        case 'pet_stats':
            // Update cached pokedex data with fresh stats
            if (Array.isArray(message.value) && pokedexData.length > 0) {
                // A length mismatch means a pet was added/removed since the
                // last pokédex fetch - zipping by index would attribute stats
                // to the wrong Pokémon, so fetch a fresh snapshot instead
                if (message.value.length !== pokedexData.length) {
                    if (Menus.current === 'pokedex') { vscode.postMessage({ type: 'request_pokedex' }); }
                    break;
                }
                for (let i = 0; i < message.value.length; i++) {
                    pokedexData[i].hp = message.value[i].hp;
                    pokedexData[i].stamina = message.value[i].stamina;
                    pokedexData[i].maxHp = message.value[i].maxHp;
                    pokedexData[i].maxStamina = message.value[i].maxStamina;
                }
                // Update the open pokédex's bars in place (no full rebuild)
                if (Menus.current === 'pokedex') { updatePokedexStats(); }
            }
            break;
        case 'badges_data':
            handleBadgesData(message.value);
            break;
        case 'consumable_failed':
            Game.showMessage('It had no effect!');
            break;
        case 'rename_pet':
            if (typeof message.index === 'number' && Game.pets[message.index]) {
                Game.pets[message.index].name = message.name;
                if (inspectedPetIndex === message.index) {
                    const nameEl = document.getElementById('petHudName');
                    if (nameEl) { nameEl.innerText = message.name; }
                }
            }
            break;
        case 'harvest_result':
            if (typeof window.FarmFX !== 'undefined') {
                window.FarmFX.spawnWalletCoins((Game.windowSizeScaled?.x || 240) * 0.5, (Game.windowSizeScaled?.y || 140) * 0.6, 5);
            }
            Game.showMessage(`Harvested ${message.count}x ${message.name}!`, true);
            break;
        case 'show_message':
            Game.showMessage(message.text, true);
            if (typeof window.PixiStage !== 'undefined' && typeof message.text === 'string') {
                const t = message.text.toLowerCase();
                if (t.includes('flow')) { window.PixiStage.triggerCelebration('flow'); }
                else if (t.includes('ai ') || t.includes('token')) { window.PixiStage.triggerCelebration('ai'); }
                else if (t.includes('commit') || t.includes('auto-duel')) { window.PixiStage.triggerCelebration('commit'); }
            }
            break;
        default:
            break;
    }
}

function handleSettingsMessage(message) {
    switch (message.type.toLowerCase()) {
        case 'background':
            if (typeof message.value !== 'string') { break; }
            Game.background.setAttribute('background', message.value.toLowerCase());
            break;
        case 'scale':
            if (typeof message.value !== 'string') { break; }
            switch (message.value.toLowerCase()) {
                case 'small':
                    Game.setScale(1);
                    break;
                case 'big':
                    Game.setScale(3);
                    break;
                case 'medium':
                default:
                    Game.setScale(2);
                    break;
            }
            document.body.style.setProperty('--scale', Game.scale);
            break;
        case 'menu_scale': {
            const menuScale = typeof message.value === 'string' ? message.value.toLowerCase() : 'default';
            const scaleValue = menuScale === 'small' ? 0.75 : menuScale === 'large' ? 1.25 : 1;
            document.body.style.setProperty('--menu-scale', scaleValue);
            break;
        }
        case 'filter':
            Game.background.removeAttribute('filter');
            if (typeof message.value === 'string' && message.value.toLowerCase() !== 'none') {
                Game.background.setAttribute('filter', message.value.toLowerCase().replaceAll(' ', '-'));
            }
            break;
        case 'wild_pokemons':
            //Iterate a copy - remove() splices Game.wildPokemons, and
            //iterating the live array would skip every second Pokémon
            for (const wildPokemon of [...Game.wildPokemons]) { wildPokemon.remove(); }
            if (message.value) {
                Game.wildPokemonSpawner.wait(WILD_SPAWN_INITIAL_MS);
            } else {
                Game.wildPokemonSpawner.stop();
            }
            break;
        default:
            break;
    }
}

function handleSpawnMessage(message) {
    switch (message.type.toLowerCase()) {
        case 'spawn_pokemon':
        case 'spawn_pet': {
            const name = message.name;
            const specie = message.specie.toLowerCase();
            const generation = (message.color ?? 'generation 1').toString();
            const form = (message.form ?? message.specie).toString();
            const sprite = (message.sprite ?? form).toString().toLowerCase().replaceAll(' ', '_');
            const spriteSize = message.spriteSize === 48 ? 48 : 32;
            const nature = typeof message.nature === 'string' ? message.nature : 'Curious';
            const isShiny = Boolean(message.isShiny);
            const pet = new Pokemon(name, specie, generation, form, sprite, spriteSize, nature, isShiny); // NOSONAR - constructor registers in Game.pets
            if (message.isRaider) {
                for (const existing of Game.pets) {
                    if (existing && existing !== pet) {
                        existing.isRaider = false;
                        existing.raiderLabel = '';
                    }
                }
                pet.isRaider = true;
                pet.raiderLabel = '★';
                Game.leaderPet = pet;
            } else {
                pet.isRaider = false;
                pet.raiderLabel = '';
            }
            pet.isBossSlayer = Boolean(message.isBossSlayer);
            syncPetRoleBadges();
            if (typeof message.x === 'number' && typeof message.y === 'number') {
                pet.moveTo(new Vec2(message.x, message.y));
            }
            break;
        }
        case 'captured_balls':
            syncCapturedBalls(message.value);
            break;
        case 'houses':
            syncHouses(message.value);
            break;
        case 'gyms':
            syncGyms(message.value);
            break;
        case 'gym_defense_event': {
            if (message.text) { Game.showMessage(message.text); }
            const targetGym = Game.gyms.find(g => g.gymId === message.gymId);
            if (targetGym && typeof ParticleSystem !== 'undefined') {
                ParticleSystem.emit(message.won ? 'heart' : 'dust', targetGym.pos.x + 20, targetGym.pos.y + 12, 8);
            }
            break;
        }
        case 'raider_updated': {
            Game.leaderPet = null;
            for (let i = 0; i < Game.pets.length; i++) {
                const p = Game.pets[i];
                if (!p) { continue; }
                p.isRaider = (i === message.petIndex) ? Boolean(message.isRaider) : false;
                p.raiderLabel = p.isRaider ? '★' : '';
                if (p.isRaider) {
                    p.isBossSlayer = false;
                    Game.leaderPet = p;
                }
            }
            syncPetRoleBadges();
            if (inspectedPetIndex >= 0) { openPetInspectHud(inspectedPetIndex); }
            break;
        }
        case 'boss_slayer_updated': {
            for (let i = 0; i < Game.pets.length; i++) {
                const p = Game.pets[i];
                if (!p) { continue; }
                if (i === message.petIndex) {
                    p.isBossSlayer = Boolean(message.isBossSlayer);
                    if (p.isBossSlayer) {
                        p.isRaider = false;
                        p.raiderLabel = '';
                    }
                }
            }
            syncPetRoleBadges();
            if (inspectedPetIndex >= 0) { openPetInspectHud(inspectedPetIndex); }
            break;
        }
        case 'boss_raid_state': {
            window._wpBossState = message;
            const badge = document.getElementById('bossMicroBadge');
            const hpFill = document.getElementById('bossMicroHpFill');
            const enFill = document.getElementById('bossMicroEnergyFill');
            const titleEl = document.getElementById('bossHoverTitle');
            const detailEl = document.getElementById('bossHoverDetail');
            if (badge) {
                badge.hidden = !message.active;
            }
            if (hpFill) {
                const hp = Math.max(0, Math.min(100, Number(message.hpPct ?? 100)));
                hpFill.style.width = `${hp}%`;
            }
            if (enFill) {
                const charge = Math.max(0, Math.min(100, Number(message.bossCharge ?? 0)));
                enFill.style.width = `${charge}%`;
            }
            if (titleEl) {
                const portalNote = message.hasPortal ? '' : ' · Need ⚡ Portal!';
                titleEl.innerText = `⚡ ${message.bossName ?? 'Mewtwo-X'} (${message.bossCharge ?? 0}%${portalNote})`;
            }
            if (detailEl) {
                const slayerList = Array.isArray(message.slayers) && message.slayers.length > 0
                    ? message.slayers.join(', ')
                    : 'No ⚡ Slayers assigned';
                detailEl.innerText = message.hasPortal
                    ? `Slayers ready: ${slayerList}`
                    : `Slayers: ${slayerList} · Build ⚡ Boss Portal (5,000$) to fight!`;
            }
            break;
        }
        case 'team_sync_state':
            openTeamSyncModal(message);
            break;
        case 'team_search_results':
            renderTeamSearchResults(message.teams);
            break;
        case 'raider_departed':
            handleRaiderDeparted(message);
            break;
        case 'raider_returned':
            handleRaiderReturned(message);
            break;
        case 'sendero_state':
            handleSenderoState(message);
            break;
        case 'incoming_raider':
            if (!Game.isArenaMode) { spawnIncomingRaider(message); }
            break;
        case 'gym_charge_state':
            Game.gymChargeState = {
                charge: Number(message.charge ?? 0),
                percent: Number(message.percent ?? 0),
                ready: Boolean(message.ready),
                waiting: Boolean(message.waiting),
                autoAccept: Boolean(message.autoAccept),
                history: Array.isArray(message.history) ? message.history : [],
            };
            break;
        case 'gym_pvp_battle':
            showStealthGymArenaBattle(message);
            break;
        case 'view_mode':
            if (message.mode === 'terminal_arena') {
                document.body.classList.add('terminal-arena');
                if (typeof Game.setArenaMode === 'function') { Game.setArenaMode(true); }
            } else {
                document.body.classList.remove('terminal-arena');
                if (typeof Game.setArenaMode === 'function') { Game.setArenaMode(false); }
            }
            break;
        case 'ui_flags':
            applyUiFlags(message.uiFlags);
            break;
        case 'preferences':
            applyPreferences(message.preferences);
            break;
        case 'toggle_build_mode':
            toggleActionDecor();
            break;
        case 'native_arena_status': {
            window._wpNativeArenaActive = Boolean(message.active);
            window._wpNativeArenaUrl = message.url ?? 'http://127.0.0.1:47840';
            const badge = document.getElementById('nativeArenaBadge');
            if (badge && !window._wpDuelActive) {
                badge.textContent = window._wpNativeArenaActive ? '🟢 Native' : '🌿 Farm';
                badge.classList.toggle('active', window._wpNativeArenaActive);
                badge.title = window._wpNativeArenaActive
                    ? `Native Arena Binary Active (${window._wpNativeArenaUrl})`
                    : 'Arena mode: Farm fallback (click to install/start Native Arena)';
            }
            break;
        }
        case 'patron_sink_state': {
            const txt = document.getElementById('patronCashbackTxt');
            if (txt) {
                const cur = Math.floor((Number(message.cashbackGoldSpent) || 0) / 1000);
                const step = Math.floor((Number(message.cashbackStep) || 75000) / 1000);
                txt.textContent = `Cashback: ${cur}k/${step}k G → +1 💎`;
            }
            break;
        }
        case 'native_led_state': {
            const led = document.getElementById('nativeLedBtn');
            if (led) {
                const st = String(message.state || 'offline');
                led.classList.remove('led-active', 'led-outdated', 'led-offline', 'led-updating', 'led-unsupported');
                led.classList.add(`led-${st}`);
                if (message.tooltip) {
                    led.title = String(message.tooltip);
                }
            }
            break;
        }
        case 'duel_active_state': {
            window._wpDuelActive = Boolean(message.active);
            const badge = document.getElementById('nativeArenaBadge');
            if (badge) {
                if (window._wpDuelActive) {
                    badge.textContent = '👁 Hide Duel';
                    badge.title = 'Click to hide active duel immediately (Ctrl+Alt+H)';
                } else {
                    const isActive = Boolean(window._wpNativeArenaActive);
                    badge.textContent = isActive ? '🟢 Native' : '🌿 Farm';
                    badge.classList.toggle('active', isActive);
                    badge.title = isActive
                        ? `Native Arena Binary Active (${window._wpNativeArenaUrl ?? 'http://127.0.0.1:47840'})`
                        : 'Arena mode: Farm fallback (click to install/start Native Arena)';
                }
            }
            break;
        }
        case 'arena_battle_start':
            if (Game.isArenaMode) {
                startTerminalArenaBattle(message);
            } else {
                startFarmFallbackDuel(message);
            }
            break;
        case 'hide_farm_duel':
            window._wpDuelActive = false;
            farmDuelActive = false;
            document.querySelectorAll('.gymStealthArenaCard').forEach(el => el.remove());
            if (typeof ProjectileSystem !== 'undefined' && typeof ProjectileSystem.clear === 'function') {
                ProjectileSystem.clear();
            }
            if (typeof window.FarmFX !== 'undefined') {
                window.FarmFX.endDuel(null, null);
            }
            for (const p of [...Game.pets]) {
                if (p && p.isWild && p.raiderLabel) {
                    p.active = false;
                    p.remove();
                } else if (p) {
                    p.combatHpPct = null;
                }
            }
            break;
        case 'arena_idle_leader':
            if (Game.isArenaMode) { spawnArenaIdleLeader(message); }
            break;
        case 'flow_state':
            applyFlowState(message);
            break;
        case 'eggs':
            syncEggs(message.value);
            break;
        case 'sprite_coins': {
            const sc = Math.max(0, Math.floor(Number(message.value ?? 0)));
            const formatted = sc >= 1000 ? `${(sc / 1000).toFixed(1)}K` : String(sc);
            const el = document.getElementById('hudSpriteCoinsText');
            if (el) { el.textContent = formatted; }
            const topEl = document.getElementById('topBarSpriteCoinsText');
            if (topEl) { topEl.textContent = formatted; }
            break;
        }
        case 'prismatic_balls': {
            const count = Math.max(0, Math.floor(Number(message.value ?? 0)));
            Game.prismaticBalls = count;
            if (message.select && count > 0) {
                Game.selectedBallTier = 'prismatic';
            }
            const lbl = document.getElementById('prismaticBallBtnLabel');
            if (lbl) {
                lbl.textContent = count > 0 ? `Buy Prismatic Ball (25 🪙 · Owned: ${count})` : 'Buy Prismatic Ball (25 🪙)';
            }
            break;
        }
        case 'request_garden_snapshot': {
            if (typeof Game !== 'undefined' && Game.canvas) {
                const dataUrl = Game.canvas.toDataURL('image/png');
                vscode.postMessage({ type: 'garden_snapshot_data', dataUrl });
            }
            break;
        }
        case 'layouts':
            openLayoutsMenu(message.value);
            break;
        case 'extended_catalog':
            extShopState.species = Array.isArray(message.species) ? message.species : [];
            extShopState.unlocked = new Set((Array.isArray(message.unlocked) ? message.unlocked : []).map(s => String(s).toLowerCase()));
            extShopState.spriteCoins = Math.max(0, Math.floor(Number(message.spriteCoins ?? 0)));
            extShopState.petCount = Math.max(0, Math.floor(Number(message.petCount ?? 0)));
            extShopState.maxPokemon = Math.max(1, Math.floor(Number(message.maxPokemon ?? 6)));
            extShopState.goldExchange = message.goldExchange ?? null;
            populateExtendedShopFilters();
            renderExtendedShop();
            break;
        case 'open_extended_shop':
            openExtendedShop();
            break;
        case 'virtual_fence': {
            Game.virtualFence = message.fence ?? null;
            const clrBtn = document.getElementById('actionsClearFenceBtn');
            if (clrBtn) { clrBtn.hidden = !Game.virtualFence; }
            if (typeof WeatherSystem !== 'undefined' && WeatherSystem.mode !== 'clear') {
                WeatherSystem.setMode(WeatherSystem.mode, WeatherSystem.isLocked);
            }
            break;
        }
        case 'replace_decor': {
            for (const d of [...Game.decoration]) {
                if (typeof d.removeLocal === 'function') { d.removeLocal(); }
            }
            if (Array.isArray(message.value)) {
                for (const item of message.value) {
                    const pos = new Vec2(item.x, item.y);
                    const category = item.category.toUpperCase().replaceAll(' ', '_');
                    const name = item.name.toUpperCase().replaceAll(' ', '_');
                    if (DecorationPreset[category]?.[name]) {
                        new Decoration(DecorationPreset[category][name], { pos, note: item.note }); // NOSONAR - constructor registers in Game.decoration
                    }
                }
            }
            if (typeof Game.invalidateObstacles === 'function') { Game.invalidateObstacles(); }
            break;
        }
        case 'stored_balls':
            Game.storedBalls = message.value;
            if (Menus.current === 'backpack') { openBackpack(); }
            break;
        case 'spawn_decor': {
            const pos = new Vec2(message.x, message.y);
            const category = message.category.toUpperCase().replaceAll(' ', '_');
            const name = message.name.toUpperCase().replaceAll(' ', '_');
            if (name === 'BOSS_PORTAL' && typeof BossPortalObject === 'function') {
                new BossPortalObject({ x: message.x, y: message.y }); // NOSONAR
                break;
            }
            if (DecorationPreset[category]?.[name]) {
                new Decoration(DecorationPreset[category][name], { pos: pos, note: message.note }); // NOSONAR - constructor registers in Game.decoration
            }
            break;
        }
        case 'spawn_wild_pokemon': {
            const specie = message.specie.toLowerCase();
            new WildPokemon(specie, {
                isEpicLegendary: Boolean(message.isEpicLegendary),
                isShiny: Boolean(message.isShiny),
            }); // NOSONAR - constructor registers in Game.wildPokemons
            break;
        }
        case 'spawn_plant': {
            const plantInfo = PlantCatalog.find(p => p.id === message.plantId);
            new Plant({ // NOSONAR - constructor registers in Game.plants & Game.decoration
                plantId: message.plantId,
                index: message.index,
                phase: message.phase ?? 0,
                size: message.size ?? (plantInfo ? plantInfo.size : [16, 32]),
                spriteOffset: message.spriteOffset ?? (plantInfo ? plantInfo.spriteOffset : [0, 0]),
                phaseStep: message.phaseStep ?? (plantInfo ? plantInfo.phaseStep : [0, 16]),
                price: plantInfo ? plantInfo.price : 0,
                pos: new Vec2(message.x, message.y),
                mulch: message.mulch ?? null,
            });
            break;
        }
        case 'update_plant': {
            const plant = Game.plants[message.index];
            if (plant) { plant.setPhase(message.phase); }
            break;
        }
        case 'set_mulch': {
            const mulchPlant = Game.plants[message.index];
            if (mulchPlant) { mulchPlant.setMulch(message.mulch); }
            break;
        }
        case 'clear_mulch': {
            const clearPlant = Game.plants[message.index];
            if (clearPlant) { clearPlant.clearMulch(); }
            break;
        }
        case 'destroy_plant': {
            // Server-initiated removal (e.g. single-harvest plant after
            // harvesting, or a rejected placement)
            const plantToRemove = Game.plants[message.index];
            if (plantToRemove) {
                plantToRemove.removeLocal();
                if (Game.decoration.isEmpty() && Game.houses.isEmpty() && Game.gyms.isEmpty() && Game.isAction(Action.DECOR)) {DecorMode.toggle(false);}
            }
            break;
        }
        case 'destroy_decor': {
            // Server-initiated removal of a rejected decoration placement.
            // The index counts decorations only (plants excluded).
            let decorOnlyIdx = -1;
            for (const item of Game.decoration) {
                if (item.isPlant) { continue; }
                decorOnlyIdx++;
                if (decorOnlyIdx === message.index) {
                    item.removeLocal();
                    break;
                }
            }
            if (Game.decoration.isEmpty() && Game.houses.isEmpty() && Game.gyms.isEmpty() && Game.isAction(Action.DECOR)) {DecorMode.toggle(false);}
            break;
        }

        case 'retry_wild_spawn':
            Game.wildPokemonSpawner.wait(WILD_SPAWN_RESPAWN_MS);
            break;
        case 'remove_pokemon':
        case 'remove_pet':
            // Pet indices may shift after removal; cancel pending visual swaps
            // (including any in-flight blink timers) and any play session.
            cancelAllEvolutions();
            stopPetPlay();
            if (Game.pets[message.index]) { Game.pets[message.index].remove(); }
            break;
        default:
            break;
    }
}

function handleMenuMessage(message) {
    switch (message.type.toLowerCase()) {
        case 'actions':
            if (Game.isAction(Action.BALL) || Game.isAction(Action.CANDY)) { Game.setAction(Action.NONE); }
            // Sync decor mode button text with actual state
            document.getElementById('actionsDecor').innerText = Game.isAction(Action.DECOR) ? 'Exit Build Mode' : 'Enter Build Mode';
            Menus.toggle('actions');
            document.getElementById('actionsContent').scrollTop = 0;
            break;
        case 'toggle_topbar':
            setTopBarVisible(!topBarVisible);
            break;
        case 'show_topbar':
            if (!topBarVisible) { showTopBarTemporary(); }
            break;
    }
}

const gameMessageHandlers = [handleGameMessage, handleSettingsMessage, handleSpawnMessage, handleMenuMessage];

window.addEventListener('message', event => { // NOSONAR - VS Code webview; extension host origin differs from webview origin
    const message = event.data;
    if (typeof message?.type !== 'string') { return; }
    //Isolate handlers from each other - one handler throwing must not stop
    //the rest of this message (or leave init half-applied)
    for (const handler of gameMessageHandlers) {
        try {
            handler(message);
        } catch (err) {
            console.error(`[Pokemon Pets] Error handling '${message.type}':`, err);
        }
    }
});

//Night overlay & lamp lighting (cached DOM elements)
//Vertical fine-tune applied to lamp light centers (matches the sprite art)
const LAMP_LIGHT_Y_OFFSET = 8;
const nightOverlayEl = document.getElementById('night-overlay');
const lampGlowEl = document.getElementById('lamp-glow');
let timeOverride = 'auto';
let lastAutoDayNight = { timeOfDay: 'day', opacity: 0 };

function updateNightOverlay(timeOfDay, opacity) {
    Game.nightOverlayActive = timeOfDay === 'night';
    nightOverlayEl.style.opacity = opacity;
    lampGlowEl.style.opacity = Game.nightOverlayActive ? 1 : 0;

    //Switch lamp sprites (day = off, night = on)
    for (const decor of Game.decoration) {
        if (!decor.isLamp) { continue; }
        decor.spriteOffset.y = Game.nightOverlayActive ? decor.nightSpriteY : decor.daySpriteY;
    }

    if (Game.nightOverlayActive) {
        Game.lampMaskDirty = true;
        updateLampMasks();
    } else {
        nightOverlayEl.style.maskImage = '';
        nightOverlayEl.style.webkitMaskImage = '';
        lampGlowEl.style.background = '';
    }
}

function buildLampMask(lamps, scale) {
    if (lamps.length === 0) { return ''; }
    return lamps.map(l => {
        const cx = (l.x + l.halfW) * scale;
        const cy = (l.y + l.halfH + LAMP_LIGHT_Y_OFFSET) * scale;
        const r = l.radius * scale;
        return `radial-gradient(circle ${r}px at ${cx}px ${cy}px, rgba(0,0,0,0) 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0.4) 60%, rgba(0,0,0,1) 100%)`;
    }).join(', ');
}

function buildLampGlow(lamps, scale) {
    if (lamps.length === 0) { return 'transparent'; }
    const gradients = lamps.map(l => {
        const cx = (l.x + l.halfW) * scale;
        const cy = (l.y + l.halfH + LAMP_LIGHT_Y_OFFSET) * scale;
        const r = l.radius * scale;
        return `radial-gradient(circle ${r}px at ${cx}px ${cy}px, rgba(255,200,80,0.18) 0%, rgba(255,180,60,0.08) 40%, transparent 100%)`;
    }).join(', ');
    return gradients;
}

function updateLampMasks() {
    if (!Game.nightOverlayActive) { return; }

    //Collect all lamp decorations
    const lamps = [];
    for (const decor of Game.decoration) {
        if (!decor.isLamp) { continue; }
        lamps.push({
            x: decor.pos.x,
            y: decor.pos.y,
            halfW: decor.size.x / 2,
            halfH: decor.size.y / 2,
            radius: decor.lightRadius || 60,
        });
    }

    //Dark overlay mask (punch transparent holes where lamps are)
    const mask = buildLampMask(lamps, Game.scale);
    nightOverlayEl.style.maskImage = mask;
    nightOverlayEl.style.webkitMaskImage = mask;
    if (mask) {
        nightOverlayEl.style.maskComposite = 'intersect';
        nightOverlayEl.style.webkitMaskComposite = 'source-in';
    } else {
        nightOverlayEl.style.maskComposite = '';
        nightOverlayEl.style.webkitMaskComposite = '';
    }

    //Warm glow layer (additive warm light where lamps are)
    lampGlowEl.style.background = buildLampGlow(lamps, Game.scale);
}

//Pet-to-pet play sessions: occasionally two pets walk toward each other,
//meet in the middle, and celebrate - the extension grants both a little
//friendship via the 'pets_played' message.
const PET_PLAY_CHECK_MS = 45 * 1000;   //How often we roll for a playdate
const PET_PLAY_CHANCE = 0.35;          //Chance per roll
const PET_PLAY_TIMEOUT_MS = 25 * 1000; //Give up if they can't meet in time
const PET_PLAY_MEET_DIST = 24;         //Center distance (px) that counts as met
const PET_PLAY_STEER_MS = 800;         //How often both pets are re-aimed

let petPlaySession = null;

function stopPetPlay() {
    if (!petPlaySession) { return; }
    clearInterval(petPlaySession.steerInterval);
    clearTimeout(petPlaySession.giveUpTimer);
    petPlaySession = null;
}

/** True when the pet can join/continue a play session. */
function isPetPlayable(pet) {
    return Game.pets.includes(pet)
        && pet.active
        && !Object.hasOwn(pet, 'update')            //not frozen mid-evolution
        && pet.ai.state !== PetAI.MOVE_BALL;        //not chasing the ball
}

function sendPetTowards(pet, pointX, pointY) {
    pet.ai.moveTowards(new Vec2(
        Util.clamp(Math.round(pointX - pet.size.x / 2), 0, pet.maxPosX),
        Util.clamp(Math.round(pointY - pet.size.y / 2), 0, pet.maxPosY)
    ));
}

function steerPetPlay() {
    const session = petPlaySession;
    if (!session) { return; }
    const { petA, petB } = session;
    if (!isPetPlayable(petA) || !isPetPlayable(petB)) {
        stopPetPlay();
        return;
    }

    const ax = petA.pos.x + petA.size.x / 2;
    const ay = petA.pos.y + petA.size.y / 2;
    const bx = petB.pos.x + petB.size.x / 2;
    const by = petB.pos.y + petB.size.y / 2;

    if (Math.hypot(ax - bx, ay - by) <= PET_PLAY_MEET_DIST) {
        //They met - celebrate and tell the extension (friendship for both).
        //Both pets show the SAME random emote, like they're reacting to
        //each other.
        const sharedMood = PetMoods.RANDOM;
        const indexA = Game.pets.indexOf(petA);
        const indexB = Game.pets.indexOf(petB);
        petA.ai.playWithFriend(sharedMood);
        petB.ai.playWithFriend(sharedMood);
        if (indexA >= 0 && indexB >= 0 && indexA !== indexB) {
            vscode.postMessage({ type: 'pets_played', indexA, indexB });
        }
        stopPetPlay();
        return;
    }

    //Keep both walking toward the midpoint between them
    const midX = (ax + bx) / 2;
    const midY = (ay + by) / 2;
    sendPetTowards(petA, midX, midY);
    sendPetTowards(petB, midX, midY);
}

function tryStartPetPlay() {
    if (petPlaySession) { return; }
    if (!Game.isAction(Action.NONE) || Menus.current) { return; }
    if (Math.random() >= PET_PLAY_CHANCE) { return; }

    const candidates = Game.pets.filter(isPetPlayable);
    if (candidates.length < 2) { return; }

    //Pick two distinct random pets
    const first = Util.randomExclusive(candidates.length);
    let second = Util.randomExclusive(candidates.length - 1);
    if (second >= first) { second++; }

    petPlaySession = { petA: candidates[first], petB: candidates[second] };
    petPlaySession.steerInterval = setInterval(steerPetPlay, PET_PLAY_STEER_MS);
    petPlaySession.giveUpTimer = setTimeout(stopPetPlay, PET_PLAY_TIMEOUT_MS);
    steerPetPlay();
}

setInterval(tryStartPetPlay, PET_PLAY_CHECK_MS);

//Cursor events
let chainBuildState = null;
let mapPanState = null;

function computeAreaGridPoints(startPos, endPos, stepX, stepY) {
    const points = [];
    const sx = Math.round(startPos.x / stepX) * stepX;
    const sy = Math.round(startPos.y / stepY) * stepY;
    const ex = Math.round(endPos.x / stepX) * stepX;
    const ey = Math.round(endPos.y / stepY) * stepY;
    const minX = Math.min(sx, ex);
    const maxX = Math.max(sx, ex);
    const minY = Math.min(sy, ey);
    const maxY = Math.max(sy, ey);
    for (let y = minY; y <= maxY; y += stepY) {
        for (let x = minX; x <= maxX; x += stepX) {
            points.push(new Vec2(x, y));
            if (points.length >= 36) { return points; }
        }
    }
    return points;
}

function computeChainGridPoints(startPos, endPos, stepX, stepY) {
    const points = [];
    const sx = Math.round(startPos.x / stepX) * stepX;
    const sy = Math.round(startPos.y / stepY) * stepY;
    const ex = Math.round(endPos.x / stepX) * stepX;
    const ey = Math.round(endPos.y / stepY) * stepY;
    const dx = Math.abs(ex - sx);
    const dy = Math.abs(ey - sy);
    const steps = Math.max(1, Math.round(Math.max(dx / stepX, dy / stepY)));
    const seen = new Set();
    for (let i = 0; i <= Math.min(steps, 25); i++) {
        const t = i / steps;
        const px = Math.round((sx + (ex - sx) * t) / stepX) * stepX;
        const py = Math.round((sy + (ey - sy) * t) / stepY) * stepY;
        const key = `${px},${py}`;
        if (!seen.has(key)) {
            seen.add(key);
            points.push(new Vec2(px, py));
        }
    }
    return points;
}

function handleDecorMouseDown(pos) {
    // Chain build when a pending purchase is held
    const pending = Game.decoration.find(d => d && d.isPendingPurchase);
    if (pending && DecorMode.action === DecorMode.ACTION_MOVE) {
        const stepX = Math.max(16, pending.size.x);
        const stepY = Math.max(16, pending.size.y);
        const start = pending.snapPos(pos);
        chainBuildState = {
            pending,
            info: pending.pendingPurchase,
            stepX,
            stepY,
            start,
            points: [start],
        };
        return;
    }
    //Check to drag boss portals, gyms, houses or decoration from nearest to farthest object
    for (let i = (Game.bossPortals || []).length - 1; i >= 0; i--) {
        const bp = Game.bossPortals[i];
        if (bp && typeof bp.checkMouseDown === 'function' && bp.checkMouseDown(pos)) { return; }
    }
    for (let i = Game.gyms.length - 1; i >= 0; i--) {
        const g = Game.gyms[i];
        if (g && typeof g.checkMouseDown === 'function' && g.checkMouseDown(pos)) { return; }
    }
    for (let i = Game.houses.length - 1; i >= 0; i--) {
        const h = Game.houses[i];
        if (h && typeof h.checkMouseDown === 'function' && h.checkMouseDown(pos)) { return; }
    }
    Game.sortObjects();
    for (let i = Game.objects.length - 1; i >= 0; i--) {
        const obj = Game.objects[i];
        if (!obj.isDecoration) { continue; }
        if (obj.checkMouseDown(pos)) { break; }
    }
}

document.body.addEventListener('dblclick', (e) => {
    if (Menus.current || Game.isArenaMode) { return; }
    const pos = Cursor.posScaled;
    for (let i = Game.pets.length - 1; i >= 0; i--) {
        const pet = Game.pets[i];
        if (pet && !pet.insideHouse && !pet.awayRaiding && !pet.awayInSendero && pet.isPosInBounds(pos)) {
            e.preventDefault();
            vscode.postMessage({ type: 'toggle_raider', petIndex: i });
            if (typeof pet.say === 'function') { pet.say('★ Leader!', 40); }
            if (typeof window.FarmFX !== 'undefined') { window.FarmFX.spawnEmote(pet.pos.x + 14, pet.pos.y, 'spark'); }
            return;
        }
    }
});

document.body.addEventListener('contextmenu', (e) => {
    if (mapPanState?.moved) { e.preventDefault(); return; }
    if (Menus.current || Game.isArenaMode) { return; }
    const pos = Cursor.posScaled;
    for (let i = Game.pets.length - 1; i >= 0; i--) {
        const pet = Game.pets[i];
        if (pet && !pet.insideHouse && !pet.awayRaiding && !pet.awayInSendero && pet.isPosInBounds(pos)) {
            e.preventDefault();
            openPetInspectHud(i);
            return;
        }
    }
    for (let i = Game.houses.length - 1; i >= 0; i--) {
        const h = Game.houses[i];
        if (h && h.isPosInBounds(pos)) {
            e.preventDefault();
            openHouseMenu(h);
            return;
        }
    }
});

document.body.addEventListener('auxclick', (e) => {
    if (e.button === 1) { e.preventDefault(); }
});

document.body.addEventListener('mousemove', (event) => {
    if (mapPanState) {
        if (!(event.buttons & 4)) {
            mapPanState = null;
        } else {
            const dx = event.clientX - mapPanState.lastX;
            const dy = event.clientY - mapPanState.lastY;
            if (Math.abs(dx) > 1 || Math.abs(dy) > 1) { mapPanState.moved = true; }
            mapPanState.lastX = event.clientX;
            mapPanState.lastY = event.clientY;
            const effScale = Game.scale * (Game.zoom || 1);
            Game.panBy(-dx / effScale, -dy / effScale);
            return;
        }
    }
    if (chainBuildState) {
        const { pending, stepX, stepY, start } = chainBuildState;
        const pts = event.shiftKey
            ? computeAreaGridPoints(start, Cursor.posScaled, stepX, stepY)
            : computeChainGridPoints(start, Cursor.posScaled, stepX, stepY);
        chainBuildState.points = pts;
        const totalCost = (pending.price || 0) * pts.length;
        Game.chainBuildPreview = pts.length > 1
            ? { points: pts, size: pending.size, affordable: Game.money >= totalCost }
            : null;
        return;
    }
    if (!Menus.current && !Game.isArenaMode) {
        const pos = Cursor.posScaled;
        for (let i = Game.pets.length - 1; i >= 0; i--) {
            const pet = Game.pets[i];
            if (pet && !pet.insideHouse && pet.isPosInBounds(pos)) {
                const pd = pokedexData[i];
                const lv = pd ? pdLevel(pd) : (pet.petLevel ?? 1);
                pet.petLevel = lv;
                const xpTxt = pd ? ` · ${pd.xp ?? 0}/100 XP` : '';
                showHoverInfoPill(`${pet.name} · Lv.${lv} · ${Util.titleCase(pet.specie)}${xpTxt}`, event.clientX, event.clientY);
                return;
            }
        }
        for (let i = Game.houses.length - 1; i >= 0; i--) {
            const h = Game.houses[i];
            if (h && h.isPosInBounds(pos)) {
                const restTxt = h.occupiedByPet
                    ? (h.occupiedUntilMs > Date.now() ? `Resting ${Math.ceil((h.occupiedUntilMs - Date.now()) / 1000)}s` : 'Sleeping')
                    : 'Empty';
                showHoverInfoPill(`🏠 ${h.ownerName}'s House · Lv.${h.level} · ${restTxt}`, event.clientX, event.clientY);
                return;
            }
        }
    }
});

let virtualFenceDrawing = false;
let virtualFenceStart = null;

document.body.onmousedown = event => {
    if (event.button === 1) {
        event.preventDefault();
        mapPanState = { lastX: event.clientX, lastY: event.clientY, moved: false };
        return;
    }
    //Menu open -> Ignore click
    if (Menus.current) { return; }

    //Get scaled mouse position
    const pos = Cursor.posScaled;

    if (virtualFenceDrawing) {
        virtualFenceStart = new Vec2(pos.x, pos.y);
        Game.virtualFencePreview = { x: pos.x, y: pos.y, w: 0, h: 0 };
        return;
    }

    //Perform action
    if (Game.action === Action.DECOR) {
        handleDecorMouseDown(pos);
    } else if (Game.action === Action.NONE) {
        Game.sortObjects();
        for (let i = Game.objects.length - 1; i >= 0; i--) {
            const obj = Game.objects[i];
            if (!obj.isCharacter && !obj.isCapturedBall) { continue; }
            if (obj.checkMouseDown(pos)) { break; }
        }
    }
};

function handleDecorMouseUp(pos) {
    if (chainBuildState) {
        const { pending, info, points } = chainBuildState;
        chainBuildState = null;
        Game.chainBuildPreview = null;
        if (points.length > 1 && info) {
            const preset = DecorationPreset[info.category]?.[info.name];
            const unitPrice = preset?.price ?? 0;
            const maxAffordable = unitPrice > 0 ? Math.floor(Game.money / unitPrice) : points.length;
            const toPlace = points.slice(0, Math.min(points.length, maxAffordable));
            if (toPlace.length > 0) {
                pending.cancelPendingPurchase();
                const totalCost = unitPrice * toPlace.length;
                if (totalCost > 0) { Game.setMoney(Game.money - totalCost); }
                for (const pt of toPlace) {
                    new Decoration(preset, { pos: pt }); // NOSONAR
                    vscode.postMessage({
                        type: 'add_decor',
                        x: pt.x,
                        y: pt.y,
                        category: info.category,
                        name: info.name,
                        price: unitPrice,
                    });
                }
                Game.showMessage(`Placed ${toPlace.length}x ${preset?.name ?? info.name}!`);
                return;
            }
        }
    }
    switch (DecorMode.action) {
        case DecorMode.ACTION_MOVE:
            for (const p of (Game.bossPortals || [])) { if (p && typeof p.stopDragging === 'function') { p.stopDragging(); } }
            for (const g of Game.gyms) { if (g && typeof g.stopDragging === 'function') { g.stopDragging(); } }
            for (const h of Game.houses) { if (h && typeof h.stopDragging === 'function') { h.stopDragging(); } }
            for (const decoration of Game.decoration) { decoration.stopDragging(); }
            break;
        case DecorMode.ACTION_SELL:
            for (let i = (Game.bossPortals || []).length - 1; i >= 0; i--) {
                const p = Game.bossPortals[i];
                if (p && p.isPosInBounds(pos)) {
                    p.remove();
                    vscode.postMessage({ type: 'remove_boss_portal' });
                    return;
                }
            }
            for (let i = Game.gyms.length - 1; i >= 0; i--) {
                const g = Game.gyms[i];
                if (g && g.isPosInBounds(pos)) {
                    vscode.postMessage({ type: 'remove_gym', gymId: g.gymId });
                    return;
                }
            }
            for (let i = Game.houses.length - 1; i >= 0; i--) {
                const h = Game.houses[i];
                if (h && h.isPosInBounds(pos)) {
                    const owner = Game.pets.find(p => p.name === h.ownerName);
                    if (owner && owner.insideHouse) { owner.insideHouse = false; }
                    vscode.postMessage({ type: 'remove_house', id: h.houseId });
                    return;
                }
            }
            Game.sortObjects();
            for (let i = Game.objects.length - 1; i >= 0; i--) {
                const obj = Game.objects[i];
                if (!obj.isDecoration) { continue; }
                if (obj.checkMouseUp(pos)) { break; }
            }
            break;
    }
}

function handleBallMouseUp(pos) {
    //No pets to fetch - the ball would just sit on the field forever
    if (Game.pets.length === 0) {
        Game.showMessage('No Pokémon to play fetch!');
        Game.setAction(Action.NONE);
        return;
    }
    //Center the ball horizontally on the click point (x only)
    Game.ball.moveTo(pos.sub(new Vec2(Math.floor(Game.ball.size.x / 2), 0)), { ignoreWalls: true });
    Game.ball.setActive(true);
    for (const pokemon of Game.pets) {
        if (typeof pokemon.moveTowardsBall === 'function') {
            pokemon.moveTowardsBall(pos);
        } else if (pokemon.ai && typeof pokemon.ai.moveTowards === 'function') {
            pokemon.ai.moveTowards(pos, true);
        }
    }
    Game.setAction(Action.NONE);
}

function handleDefaultMouseUp(pos) {
    Game.sortObjects();
    let consumed = false;
    for (let i = Game.objects.length - 1; i >= 0; i--) {
        const obj = Game.objects[i];
        //Outside Build Mode, plain decorations never react to clicks - skip
        //them before the expensive pixel-perfect test (a getImageData GPU
        //readback per object; dozens of ground tiles would make clicks crawl)
        if (obj.isDecoration && !obj.isPlant && !obj.quickAction && !obj.isGate && !obj.toyType && !obj.shrineType && !obj.isGreenhousePot && !obj.isSignpost && !obj.isBossPortal) { continue; }
        if (obj.isBossPortal && obj.checkMouseUp(pos)) {
            const st = window._wpBossState || { bossName: 'Mewtwo-X', bossCharge: 0, slayers: [] };
            const slayersTxt = Array.isArray(st.slayers) && st.slayers.length ? st.slayers.join(', ') : 'None (assign ⚡ on a Pokémon)';
            Game.showMessage(`⚡ Boss Portal — ${st.bossName}: Charge ${st.bossCharge}% · Slayers: ${slayersTxt}`);
            consumed = true;
            break;
        }
        if (obj.checkMouseUp(pos)) { consumed = true; break; }
    }
    if (!consumed) { Game.setAction(Action.NONE); }
}

document.body.onmouseup = event => {
    if (mapPanState) {
        const wasMoved = mapPanState.moved;
        mapPanState = null;
        if (wasMoved) { return; }
    }
    if (virtualFenceDrawing && virtualFenceStart) {
        const pos = Cursor.posScaled;
        const x = Math.max(0, Math.round(Math.min(virtualFenceStart.x, pos.x)));
        const y = Math.max(0, Math.round(Math.min(virtualFenceStart.y, pos.y)));
        const w = Math.round(Math.abs(pos.x - virtualFenceStart.x));
        const h = Math.round(Math.abs(pos.y - virtualFenceStart.y));
        virtualFenceStart = null;
        Game.virtualFencePreview = null;
        if (w >= 32 && h >= 32) {
            virtualFenceDrawing = false;
            const fence = { x, y, w, h };
            Game.virtualFence = fence;
            vscode.postMessage({ type: 'set_virtual_fence', fence });
            for (const p of [...(Game.pets || []), ...(Game.wildPokemons || [])]) {
                if (p && p.ai && typeof p.ai.moveTowardsRandom === 'function') {
                    p.ai.moveTowardsRandom();
                }
            }
            Game.showMessage(`📐 Virtual Fence set (${w}×${h})!`);
        } else {
            Game.showMessage('📐 Drag a larger area (at least 32×32) or press Esc to cancel.');
        }
        return;
    }
    //Menu open -> Ignore click
    if (Menus.current) { return; }

    //Get scaled mouse position
    const pos = Cursor.posScaled;

    //Perform action
    switch (Game.action) {
        case Action.DECOR:
            handleDecorMouseUp(pos);
            break;
        case Action.BALL:
            handleBallMouseUp(pos);
            break;
        default:
            handleDefaultMouseUp(pos);
            break;
    }
};

let _lastFollowCursorMs = 0;

document.onmousemove = event => {
    //Mouse moved -> Update cursor position (reuse pos object to avoid GC)
    Cursor.moveToXY(event.clientX, event.clientY);
    if (Game.followCursorMode === 'chase' || Game.followCursorMode === 'ride') {
        const now = Date.now();
        if (now - _lastFollowCursorMs >= 180) {
            _lastFollowCursorMs = now;
            const follower = Game.leaderPet || (Game.pets || []).find(p => p && p.active && !p.awayRaiding && !p.awayInSendero);
            if (follower && follower.ai && typeof follower.ai.moveTowards === 'function') {
                const offsetX = Game.followCursorMode === 'ride' ? 12 : 0;
                const pos = Cursor.posScaled;
                const target = new Vec2(
                    Util.clamp(Math.round(pos.x + offsetX - follower.size.x / 2), 0, follower.maxPosX ?? 300),
                    Util.clamp(Math.round(pos.y - follower.size.y / 2), 0, follower.maxPosY ?? 200),
                );
                follower.ai.moveTowards(target, true);
            }
        }
    }
    if (virtualFenceDrawing && virtualFenceStart) {
        const pos = Cursor.posScaled;
        Game.virtualFencePreview = {
            x: Math.max(0, Math.min(virtualFenceStart.x, pos.x)),
            y: Math.max(0, Math.min(virtualFenceStart.y, pos.y)),
            w: Math.abs(pos.x - virtualFenceStart.x),
            h: Math.abs(pos.y - virtualFenceStart.y),
        };
    }
};

document.onmouseenter = event => {
    //Mouse entered screen -> Show cursor
    Cursor.setIcon(Game.action);
};

document.onmouseleave = event => {
    //Mouse left screen -> Hide cursor
    Cursor.setIcon(Action.NONE);
};

function closePetInspectHud() {
    inspectedPetIndex = -1;
    const hud = document.getElementById('petInspectHud');
    const renameRow = document.getElementById('petInspectHud') ? document.getElementById('petHudRenameRow') : null;
    if (hud) { hud.hidden = true; }
    if (renameRow) { renameRow.hidden = true; }
    document.getElementById('flowXpHud')?.classList.remove('hudHiddenByInspect');
}

function pdLevel(pd) {
    return Math.min(100, Math.max(pd.level ?? 0, pd.candyFed ?? 0));
}

if (document.body?.dataset?.mode === 'terminal_arena') {
    document.body.classList.add('terminal-arena');
    document.body.removeAttribute('hide');
    document.body.style.display = '';
    if (typeof Game.setArenaMode === 'function') { Game.setArenaMode(true); }
}

const pokeApiCache = new Map();

async function fetchPokeApiInfo(specie) {
    const key = String(specie ?? '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!key) { return null; }
    if (pokeApiCache.has(key)) { return pokeApiCache.get(key); }
    try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 2500);
        const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(key)}`, { signal: ctrl.signal });
        clearTimeout(timer);
        if (!res.ok) { pokeApiCache.set(key, null); return null; }
        const json = await res.json();
        const types = Array.isArray(json.types) ? json.types.map(t => t?.type?.name).filter(Boolean) : [];
        const artwork = json?.sprites?.other?.['official-artwork']?.front_default ?? null;
        const info = { types, artwork };
        pokeApiCache.set(key, info);
        return info;
    } catch {
        pokeApiCache.set(key, null);
        return null;
    }
}

function openPetInspectHud(petIndex) {
    const pet = Game.pets[petIndex];
    if (!pet) { closePetInspectHud(); return; }
    inspectedPetIndex = petIndex;

    const hud = document.getElementById('petInspectHud');
    const nameEl = document.getElementById('petHudName');
    const metaEl = document.getElementById('petHudMeta');
    const unequipBtn = document.getElementById('petHudUnequipBtn');
    const leaderBtn = document.getElementById('petHudLeaderBtn');
    const forceRaidBtn = document.getElementById('petHudForceRaidBtn');
    const renameRow = document.getElementById('petHudRenameRow');
    const talkRow = document.getElementById('petHudTalkRow');
    if (!hud || !nameEl || !metaEl) { return; }

    applyUiFlags(uiFlags);
    nameEl.innerText = pet.isShiny ? `✨ ${pet.name}` : pet.name;
    if (renameRow) { renameRow.hidden = true; }
    if (talkRow) { talkRow.hidden = true; }
    if (leaderBtn) {
        const isLeader = Game.leaderPet === pet || pet.isRaider;
        leaderBtn.title = isLeader ? '★ Arena Leader Active' : 'Set as ★ Arena Leader';
        leaderBtn.style.opacity = isLeader ? '1' : '0.75';
    }
    const bossSlayerBtn = document.getElementById('petHudBossSlayerBtn');
    if (bossSlayerBtn) {
        const isSlayer = Boolean(pet.isBossSlayer);
        bossSlayerBtn.title = isSlayer ? '⚡ Boss Slayer Active (click to remove)' : 'Set as ⚡ Boss Slayer (max 3)';
        bossSlayerBtn.style.opacity = isSlayer ? '1' : '0.75';
    }
    if (forceRaidBtn) { forceRaidBtn.hidden = !uiFlags.enableLocalSpar; }

    const pd = pokedexData[petIndex];
    if (pd) {
        const lv = pdLevel(pd);
        const itemInfo = pd.heldItem ? ConsumableCatalogMap.get(pd.heldItem) : null;
        const combatText = (typeof pd.atk === 'number') ? ` · ATK ${pd.atk}/DEF ${pd.def}/SPD ${pd.spd}` : '';
        const arenaText = pd.arenaBonusSummary ? ` · ${pd.arenaBonusSummary}` : '';
        metaEl.innerText = `Lv.${lv} (${pd.xp ?? 0}/100 XP) · ${pd.nature ?? pet.nature ?? 'Curious'} · HP ${pd.hp ?? 50}/${pd.maxHp ?? 50}${combatText}${arenaText}${pet.isNocturnal ? ' · 🌙 Nocturnal' : ''}${itemInfo ? ` · Holding ${itemInfo.name}` : ''}`;
        if (unequipBtn) {
            unequipBtn.hidden = !pd.heldItem;
            if (itemInfo) { unequipBtn.innerText = `Remove ${itemInfo.name}`; }
        }
    } else {
        metaEl.innerText = `${Util.titleCase(pet.specie)}`;
        if (unequipBtn) { unequipBtn.hidden = true; }
    }

    hud.hidden = false;
    document.getElementById('flowXpHud')?.classList.add('hudHiddenByInspect');
    vscode.postMessage({ type: 'request_pokedex_silent' });

    void fetchPokeApiInfo(pet.specie).then(info => {
        if (!info || inspectedPetIndex !== petIndex || hud.hidden) { return; }
        if (info.types.length > 0 && !metaEl.innerText.includes('[')) {
            metaEl.innerText += ` · [${info.types.map(t => t.toUpperCase()).join('/')}]`;
        }
    });
}

document.body.addEventListener('dragover', (e) => {
    if (!draggedConsumableId) { return; }
    e.preventDefault();
});

document.body.addEventListener('drop', (e) => {
    if (!draggedConsumableId) { return; }
    e.preventDefault();
    const itemId = draggedConsumableId;
    draggedConsumableId = null;
    const menusEl = document.getElementById('menus');
    if (menusEl) { menusEl.classList.remove('draggingToCanvas'); }

    const dropPos = new Vec2(
        Math.floor(e.clientX / Game.scale),
        Math.floor(e.clientY / Game.scale)
    );
    // Find nearest pet whose bounds contain dropPos (or within 20px)
    let targetIndex = -1;
    let bestDist = Infinity;
    Game.pets.forEach((pet, idx) => {
        if (pet.isPosInBounds(dropPos)) {
            targetIndex = idx;
            bestDist = 0;
        } else if (bestDist > 0) {
            const cx = pet.pos.x + pet.size.x / 2;
            const cy = pet.pos.y + pet.size.y / 2;
            const d = Math.hypot(dropPos.x - cx, dropPos.y - cy);
            if (d < 28 && d < bestDist) {
                bestDist = d;
                targetIndex = idx;
            }
        }
    });

    if (targetIndex >= 0) {
        Menus.close();
        vscode.postMessage({ type: 'use_consumable', consumableId: itemId, index: targetIndex });
    } else {
        Game.showMessage('Drop onto a Pokémon!');
    }
});

//Static UI events - wired here instead of inline on* attributes so the
//Content-Security-Policy can disallow inline script entirely
function wireStaticUiEvents() {
    const on = (id, fn) => {
        const el = document.getElementById(id);
        if (el) { el.addEventListener('click', fn); }
    };
    const stopMouse = (el) => {
        if (!el) { return; }
        el.addEventListener('mousedown', e => e.stopPropagation());
        el.addEventListener('mouseup', e => e.stopPropagation());
    };

    //Build mode controls
    stopMouse(document.getElementById('buildShortcuts'));
    document.querySelectorAll('.buildShortcutSlot').forEach((slot, index) => {
        slot.addEventListener('click', () => activateBuildShortcut(index));
    });
    stopMouse(document.getElementById('decorButtons'));
    on('decorActionBtn', () => DecorMode.toggleAction());
    on('decorShopBtn', () => toggleActionStore());
    on('decorCloseBtn', () => DecorMode.toggle(false));

    //Menus backdrop (click outside closes; Escape closes)
    const menus = document.getElementById('menus');
    stopMouse(menus);
    menus.addEventListener('click', () => Menus.close());
    menus.addEventListener('keydown', e => { if (e.key === 'Escape') { Menus.close(); } });
    for (const id of ['actions', 'store', 'backpack', 'pokedex', 'badgesMenu', 'ballMenu', 'extendedShop']) {
        const menu = document.getElementById(id);
        if (!menu) { continue; }
        menu.addEventListener('click', e => e.stopPropagation());
        menu.addEventListener('keydown', e => e.stopPropagation());
    }

    let focusInterval = null;
let focusRemainingSec = 0;

function stopFocusTimer() {
    if (focusInterval) {
        clearInterval(focusInterval);
        focusInterval = null;
    }
    focusRemainingSec = 0;
    const badge = document.getElementById('focusTimerBadge');
    const label = document.getElementById('actionsFocusLabel');
    if (badge) { badge.hidden = true; }
    if (label) { label.innerText = 'Focus Timer (25m)'; }
    if (typeof Game !== 'undefined') { Game.deepWorkActive = false; }
}

function toggleFocusTimer() {
    if (focusInterval) {
        stopFocusTimer();
        Game.showMessage('Focus Timer stopped.');
        return;
    }
    focusRemainingSec = 25 * 60;
    const badge = document.getElementById('focusTimerBadge');
    const label = document.getElementById('actionsFocusLabel');
    const renderTimer = () => {
        const mins = String(Math.floor(focusRemainingSec / 60)).padStart(2, '0');
        const secs = String(focusRemainingSec % 60).padStart(2, '0');
        if (badge) {
            badge.innerText = `⏱ ${mins}:${secs}`;
            badge.hidden = false;
        }
    };
    renderTimer();
    if (label) { label.innerText = 'Stop Focus Timer'; }
    if (typeof Game !== 'undefined') { Game.deepWorkActive = Game.deepWorkLock !== false; }
    Game.showMessage(Game.deepWorkActive ? 'Focus session started (25m · Deep Work Lock ON)!' : 'Focus session started (25m)!');

    focusInterval = setInterval(() => {
        focusRemainingSec -= 1;
        if (focusRemainingSec <= 0) {
            stopFocusTimer();
            if (typeof ParticleSystem !== 'undefined') {
                for (const p of Game.pets) {
                    ParticleSystem.emit('sparkle', p.pos.x + p.size.x / 2, p.pos.y + 4, 6);
                }
            }
            vscode.postMessage({ type: 'pomodoro_complete' });
            return;
        }
        renderTimer();
    }, 1000);
}

//Actions menu
    on('actionsCloseBtn', () => Menus.close());
    on('actionsBallBtn', () => toggleActionBall());
    on('actionsCaptureBallBtn', () => toggleActionCaptureBall());
    on('ballCloseBtn', () => Menus.close());
    on('actionsPokedexBtn', () => openPokedex());
    on('actionsBackpackBtn', () => openBackpack());
    on('actionsStoreBtn', () => openStoreMenu());
    on('actionsExtendedShopBtn', () => openExtendedShop());
    on('extendedShopBackBtn', () => Menus.toggle('actions', true));
    on('extendedShopCloseBtn', () => Menus.close());
    on('extShopPrevBtn', () => {
        if (extShopState.page > 0) {
            extShopState.page -= 1;
            renderExtendedShop();
        }
    });
    on('extShopNextBtn', () => {
        extShopState.page += 1;
        renderExtendedShop();
    });
    ['extShopSearch', 'extShopType', 'extShopRarity', 'extShopGen', 'extShopUnlockedOnly'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) { return; }
        const evt = id === 'extShopSearch' ? 'input' : 'change';
        el.addEventListener(evt, () => {
            extShopState.page = 0;
            renderExtendedShop();
        });
    });
    on('actionsBadgesBtn', () => openBadges());
    on('actionsTrainerCardBtn', () => {
        vscode.postMessage({ type: 'request_trainer_card' });
    });
    on('actionsDecorBtn', () => toggleActionDecor());
    on('actionsLayoutsBtn', () => {
        vscode.postMessage({ type: 'request_layouts' });
    });
    on('actionsTournamentBtn', () => openTournamentMenu());
    on('actionsGymBtn', () => {
        Menus.close();
        const x = Math.round((Game.camera?.x ?? 0) + 110 + Game.gyms.length * 64);
        const y = Math.round((Game.camera?.y ?? 0) + 64);
        vscode.postMessage({ type: 'place_gym', x, y });
    });
    on('actionsBossPortalBtn', () => {
        Menus.close();
        const x = Math.round((Game.camera?.x ?? 0) + 180);
        const y = Math.round((Game.camera?.y ?? 0) + 68);
        vscode.postMessage({ type: 'place_boss_portal', x, y });
    });
    on('actionsTeamBtn', () => {
        Menus.close();
        vscode.postMessage({ type: 'request_team_sync' });
    });
    on('actionsNativeBinaryBtn', () => {
        Menus.close();
        vscode.postMessage({ type: 'install_native_arena' });
    });
    on('hudWalletBtn', () => {
        setTopBarVisible(!topBarVisible);
    });
    on('hudSpriteCoinBadge', () => openExtendedShop());
    const bossBadgeEl = document.getElementById('bossMicroBadge');
    if (bossBadgeEl) {
        bossBadgeEl.addEventListener('mouseenter', () => {
            vscode.postMessage({ type: 'boss_hover_inspect', show: true });
        });
        bossBadgeEl.addEventListener('mouseleave', () => {
            vscode.postMessage({ type: 'boss_hover_inspect', show: false });
        });
    }
    on('actionsForceRaidBtn', () => {
        Menus.close();
        vscode.postMessage({ type: 'force_raid' });
    });
    on('actionsFullscreenBtn', () => {
        Menus.close();
        vscode.postMessage({ type: 'open_fullscreen_tab' });
    });
    on('actionsEggBtn', () => {
        Menus.close();
        vscode.postMessage({ type: 'buy_mystery_egg' });
    });
    on('actionsPrismaticBallBtn', () => {
        Menus.close();
        vscode.postMessage({ type: 'buy_prismatic_ball' });
    });
    on('actionsWaterBtn', () => {
        Menus.close();
        Game.setAction(Game.isAction(Action.WATER) ? Action.NONE : Action.WATER);
    });
    on('actionsFocusBtn', () => {
        Menus.close();
        toggleFocusTimer();
    });
    on('actionsVirtualFenceBtn', () => {
        Menus.close();
        virtualFenceDrawing = true;
        virtualFenceStart = null;
        Game.virtualFencePreview = null;
        Game.showMessage('📐 Drag on the garden to draw the Virtual Fence (Esc to cancel)');
    });
    on('actionsFitFenceBtn', () => {
        Menus.close();
        const z = Math.max(0.4, Number(Game.zoom) || 1);
        const fence = {
            x: Math.max(0, Math.round(Game.camera?.x || 0)),
            y: Math.max(0, Math.round(Game.camera?.y || 0)),
            w: Math.max(64, Math.round((Game.windowSizeScaled?.x || 240) / z)),
            h: Math.max(64, Math.round((Game.windowSizeScaled?.y || 140) / z)),
        };
        virtualFenceDrawing = false;
        virtualFenceStart = null;
        Game.virtualFencePreview = null;
        Game.virtualFence = fence;
        vscode.postMessage({ type: 'set_virtual_fence', fence });
        for (const p of [...(Game.pets || []), ...(Game.wildPokemons || [])]) {
            if (p && p.ai && typeof p.ai.moveTowardsRandom === 'function') {
                p.ai.moveTowardsRandom();
            }
        }
        Game.showMessage(`📐 Virtual Fence fitted to view (${fence.w}×${fence.h})!`);
    });
    on('actionsClearFenceBtn', () => {
        Menus.close();
        virtualFenceDrawing = false;
        virtualFenceStart = null;
        Game.virtualFencePreview = null;
        Game.virtualFence = null;
        vscode.postMessage({ type: 'set_virtual_fence', fence: null });
        Game.showMessage('🗑 Virtual Fence cleared!');
    });
    on('focusTimerBadge', () => stopFocusTimer());

    //Badges menu
    on('badgesBackBtn', () => Menus.toggle('actions', true));
    on('badgesCloseBtn', () => Menus.close());
    on('badgeTabBadges', () => setBadgeTab('badges'));
    on('badgeTabCalendar', () => setBadgeTab('calendar'));

    //Store / backpack / pokédex top bars. (The store back button's handler is
    //reassigned per page whenever a store page opens.)
    on('storeCloseBtn', () => Menus.close());
    on('backpackBackBtn', () => Menus.toggle('actions', true));
    on('backpackCloseBtn', () => Menus.close());
    on('pokedexBackBtn', () => Menus.toggle('actions', true));
    on('pokedexCloseBtn', () => Menus.close());

    const pokedexSearch = document.getElementById('pokedexSearch');
    if (pokedexSearch) {
        pokedexSearch.addEventListener('input', () => renderPokedex(false));
        pokedexSearch.addEventListener('keydown', e => e.stopPropagation());
    }
    const backpackSearch = document.getElementById('backpackSearch');
    if (backpackSearch) {
        backpackSearch.addEventListener('input', () => { pcBoxPage = 0; openBackpack(); });
        backpackSearch.addEventListener('keydown', e => e.stopPropagation());
    }

    //Top bar
    on('pokedexBtn', () => openPokedex());
    on('backpackBtn', () => openBackpack());
    on('candyBtn', () => selectConsumable('candy'));

    //Pet Inspect HUD
    const hud = document.getElementById('petInspectHud');
    stopMouse(hud);
    if (hud) {
        hud.addEventListener('click', e => e.stopPropagation());
    }
    on('petHudCloseBtn', () => closePetInspectHud());
    on('petHudRenameBtn', () => {
        const row = document.getElementById('petHudRenameRow');
        const input = document.getElementById('petHudRenameInput');
        const pet = Game.pets[inspectedPetIndex];
        if (!row || !input || !pet) { return; }
        row.hidden = !row.hidden;
        if (!row.hidden) {
            input.value = pet.name;
            input.focus();
            input.select();
        }
    });
    const saveInlineRename = () => {
        const input = document.getElementById('petHudRenameInput');
        if (!input || inspectedPetIndex < 0) { return; }
        const newName = input.value.trim().slice(0, 20);
        if (!newName) { return; }
        vscode.postMessage({ type: 'rename_pet_inline', index: inspectedPetIndex, name: newName });
        const row = document.getElementById('petHudRenameRow');
        if (row) { row.hidden = true; }
    };
    on('petHudRenameSaveBtn', saveInlineRename);
    const renameInput = document.getElementById('petHudRenameInput');
    if (renameInput) {
        renameInput.addEventListener('keydown', e => {
            e.stopPropagation();
            if (e.key === 'Enter') { saveInlineRename(); }
            if (e.key === 'Escape') {
                const row = document.getElementById('petHudRenameRow');
                if (row) { row.hidden = true; }
            }
        });
    }
    on('petHudPetBtn', () => {
        if (inspectedPetIndex < 0) { return; }
        const pet = Game.pets[inspectedPetIndex];
        if (pet?.ai) {
            pet.ai.playWithFriend(PetMoods.HEART);
            if (typeof ParticleSystem !== 'undefined') {
                ParticleSystem.emit('heart', pet.pos.x + pet.size.x / 2, pet.pos.y + 6, 5);
            }
            if (typeof SoundFX !== 'undefined') { SoundFX.play('heart'); }
        }
        vscode.postMessage({ type: 'pet_affection', index: inspectedPetIndex });
    });
    on('petHudTalkBtn', () => {
        const talkRow = document.getElementById('petHudTalkRow');
        const talkInput = document.getElementById('petHudTalkInput');
        if (talkRow) {
            talkRow.hidden = !talkRow.hidden;
            if (!talkRow.hidden && talkInput) {
                talkInput.value = '';
                talkInput.focus();
            }
        }
    });
    on('petHudTalkSendBtn', () => {
        if (inspectedPetIndex < 0) { return; }
        const p = Game.pets[inspectedPetIndex];
        const talkInput = document.getElementById('petHudTalkInput');
        const talkRow = document.getElementById('petHudTalkRow');
        if (!p || !talkInput) { return; }
        const reply = generatePetChatReply(p, talkInput.value);
        if (typeof p.say === 'function') { p.say(reply, 95); }
        p.ai.playWithFriend(PetMoods.HEART);
        if (typeof ParticleSystem !== 'undefined') {
            ParticleSystem.emit('heart', p.pos.x + p.size.x / 2, p.pos.y + 4, 4);
        }
        if (talkRow) { talkRow.hidden = true; }
        vscode.postMessage({ type: 'pet_affection', index: inspectedPetIndex });
    });
    on('petHudSparBtn', () => {
        if (inspectedPetIndex < 0) { return; }
        if (Game.pets.length < 2) {
            Game.showMessage('Need at least 2 Pokémon to spar!');
            return;
        }
        const petA = Game.pets[inspectedPetIndex];
        const others = Game.pets.filter((_, i) => i !== inspectedPetIndex);
        const petB = others[Util.randomExclusive(others.length)];
        if (!petA || !petB) { return; }
        const idxB = Game.pets.indexOf(petB);
        const midX = Math.round((petA.pos.x + petB.pos.x) / 2);
        const midY = Math.round((petA.pos.y + petB.pos.y) / 2);
        petA.ai.moveTowards(new Vec2(Math.max(0, midX - 10), midY));
        petB.ai.moveTowards(new Vec2(Math.min(petB.maxPosX, midX + 10), midY));
        const moveA = typeof ProjectileSystem !== 'undefined' ? ProjectileSystem.getMoveForSpecies(petA.specie) : { element: 'normal', name: 'Quick Attack' };
        const moveB = typeof ProjectileSystem !== 'undefined' ? ProjectileSystem.getMoveForSpecies(petB.specie) : { element: 'normal', name: 'Quick Attack' };
        setTimeout(() => {
            if (petA.active && petB.active && typeof ProjectileSystem !== 'undefined') {
                ProjectileSystem.launch(petA.pos.x + petA.size.x / 2, petA.pos.y + petA.size.y / 2, petB.pos.x + petB.size.x / 2, petB.pos.y + petB.size.y / 2, moveA.element);
            }
        }, 550);
        setTimeout(() => {
            if (petA.active && petB.active && typeof ProjectileSystem !== 'undefined') {
                ProjectileSystem.launch(petB.pos.x + petB.size.x / 2, petB.pos.y + petB.size.y / 2, petA.pos.x + petA.size.x / 2, petA.pos.y + petA.size.y / 2, moveB.element);
            }
        }, 900);
        setTimeout(() => {
            if (petA.active && petB.active) {
                petA.ai.playWithFriend(PetMoods.MAD);
                petB.ai.playWithFriend(PetMoods.MAD);
                Game.showMessage(`${petA.name} used ${moveA.name}! ${petB.name} used ${moveB.name}!`);
                vscode.postMessage({ type: 'sparring_complete', indexA: inspectedPetIndex, indexB: idxB });
            }
        }, 1250);
        closePetInspectHud();
    });
    on('petHudCaptureBtn', () => {
        if (inspectedPetIndex < 0) { return; }
        const pet = Game.pets[inspectedPetIndex];
        if (!pet) { return; }
        const bx = Math.max(0, Math.round(pet.pos.x + pet.size.x / 2 - 5));
        const by = Math.max(0, Math.round(pet.pos.y + pet.size.y - 14));
        const idx = inspectedPetIndex;
        closePetInspectHud();
        pet.remove();
        vscode.postMessage({ type: 'capture_pet', index: idx, x: bx, y: by });
    });
    on('petHudUnequipBtn', () => {
        if (inspectedPetIndex < 0) { return; }
        vscode.postMessage({ type: 'unequip_item', index: inspectedPetIndex });
    });
    on('petHudEquipBtn', () => {
        if (inspectedPetIndex < 0) { return; }
        const pet = Game.pets[inspectedPetIndex];
        const content = document.getElementById('ballMenuContent');
        const title = document.getElementById('ballMenuTitle');
        if (!pet || !content) { return; }
        if (title) { title.innerText = `🎒 Equip on ${pet.name}`; }
        content.innerHTML = '';
        const inv = Game.inventory || {};
        const equipables = [];
        for (const [id, item] of ConsumableCatalogMap.entries()) {
            const count = Number(inv[id] || 0);
            if (count > 0 && (item.category === 'stone' || item.category === 'held')) {
                equipables.push({ id, item, count });
            }
        }
        if (equipables.length === 0) {
            const empty = document.createElement('div');
            empty.classList.add('ballModalInfo');
            empty.innerText = 'No stones or held items in Backpack.\nBuy them in Item Shop first!';
            content.appendChild(empty);
        } else {
            for (const entry of equipables) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.classList.add('menuButton');
                btn.innerText = `${entry.item.name} (×${entry.count})${entry.item.stat ? ` · ${entry.item.stat}` : ''}`;
                btn.onclick = () => {
                    Menus.close();
                    vscode.postMessage({ type: 'equip_item_direct', petIndex: inspectedPetIndex, itemId: entry.id });
                };
                content.appendChild(btn);
            }
        }
        Menus.toggle('ballMenu', true);
    });
    on('petHudHouseBtn', () => {
        if (inspectedPetIndex < 0) { return; }
        const pet = Game.pets[inspectedPetIndex];
        if (!pet) { return; }
        if (typeof buildOrVisitHouseForPet === 'function') {
            buildOrVisitHouseForPet(pet);
        }
    });
    on('petHudLeaderBtn', () => {
        if (inspectedPetIndex < 0) { return; }
        const pet = Game.pets[inspectedPetIndex];
        if (!pet) { return; }
        if (Game.leaderPet === pet && pet.isRaider) {
            Game.leaderPet = null;
            Game.showMessage('Leader cleared.');
        } else {
            Game.leaderPet = pet;
            Game.showMessage(`★ ${pet.name} is now your Leader & Raider!`);
        }
        vscode.postMessage({ type: 'toggle_raider', petIndex: inspectedPetIndex });
        openPetInspectHud(inspectedPetIndex);
    });
    on('petHudBossSlayerBtn', () => {
        if (inspectedPetIndex < 0) { return; }
        vscode.postMessage({ type: 'toggle_boss_slayer', petIndex: inspectedPetIndex });
    });
    on('petHudForceRaidBtn', () => {
        vscode.postMessage({ type: 'force_raid' });
    });
    on('nativeArenaBadge', () => {
        if (window._wpDuelActive || (typeof farmDuelActive !== 'undefined' && farmDuelActive)) {
            vscode.postMessage({ type: 'hide_arena' });
            return;
        }
        vscode.postMessage({ type: 'install_native_arena' });
    });
    on('nativeLedBtn', () => {
        vscode.postMessage({ type: 'native_led_click' });
    });
    on('patronCapNormalBtn', () => vscode.postMessage({ type: 'open_mystery_capsule', tier: 'normal', count: 1 }));
    on('patronCapNormal5Btn', () => vscode.postMessage({ type: 'open_mystery_capsule', tier: 'normal', count: 5 }));
    on('patronCapGoldBtn', () => vscode.postMessage({ type: 'open_mystery_capsule', tier: 'golden', count: 1 }));
    on('patronCapGold5Btn', () => vscode.postMessage({ type: 'open_mystery_capsule', tier: 'golden', count: 5 }));
    on('patronAutoHarvestBtn', () => vscode.postMessage({ type: 'buy_auto_harvest_pack' }));
    on('patronTeamBoostBtn', () => vscode.postMessage({ type: 'sponsor_team_boost', kind: 'xp' }));
    on('patronPrestigeBtn', () => vscode.postMessage({ type: 'claim_golden_prestige' }));
}

const raiderFallbackTimers = new Map();

let activeRaidFlag = null;
let raiderDepartedAtMs = 0;
let raiderExpectedDurationMs = 20_000;

function handleRaiderDeparted(msg) {
    const raider = Game.pets.find(p => p && (p.name === msg.petName || p.isRaider));
    if (!raider) { return; }
    const now = Date.now();
    const expectedMs = Math.max(5000, Number(msg.durationMs) || 20_000);
    raiderDepartedAtMs = now;
    raiderExpectedDurationMs = expectedMs;
    raider._departedAtMs = now;
    raider._expectedDurationMs = expectedMs;
    if (activeRaidFlag) {
        activeRaidFlag.remove();
        activeRaidFlag = null;
    }
    const flagX = raider.pos.x;
    const flagY = raider.pos.y;
    if (typeof RaidFlagObject !== 'undefined') {
        activeRaidFlag = new RaidFlagObject(flagX, flagY, raider.name, msg.targetName ?? 'Team');
    }
    raider.active = false;
    raider.awayRaiding = true;
    const prevTimer = raiderFallbackTimers.get(raider);
    if (prevTimer) { clearTimeout(prevTimer); }
    const timer = setTimeout(() => {
        raiderFallbackTimers.delete(raider);
        if (raider.awayRaiding) {
            handleRaiderReturned({ petName: raider.name, fromFallback: true, won: false, summary: `${raider.name} returned from ${msg.targetName ?? 'raid'}!` });
        }
    }, expectedMs + 8000);
    raiderFallbackTimers.set(raider, timer);
}

function applyFlowState(msg) {
    const hud = document.getElementById('flowXpHud');
    const xpText = document.getElementById('hudXpText');
    const xpFill = document.getElementById('hudXpFill');
    const flowBadge = document.getElementById('hudFlowBadge');
    if (hud && typeof msg.showHud === 'boolean') {
        hud.hidden = !msg.showHud;
    }
    if (xpText && typeof msg.xp === 'number') {
        const label = msg.petName ? `${msg.petName} Lv.${msg.level ?? 1}` : 'XP';
        xpText.innerText = `${label} (${msg.xp}/100)`;
    }
    if (xpFill && typeof msg.xp === 'number') {
        xpFill.style.width = `${Math.max(0, Math.min(100, msg.xp))}%`;
    }
    if (flowBadge) {
        flowBadge.hidden = !msg.active;
    }
    if (msg.active) {
        const until = Date.now() + 14_000;
        for (const p of Game.pets) {
            if (p) { p.flowBuffUntilMs = until; }
        }
    }
}

function updateHudClock() {
    const el = document.getElementById('hudClockText');
    if (!el) { return; }
    const now = new Date();
    let hours = now.getHours();
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    const hh = String(hours).padStart(2, '0');
    const night = Game.nightOverlayActive || document.body.classList.contains('night') || document.getElementById('night-overlay')?.classList.contains('night');
    const wMode = typeof WeatherSystem !== 'undefined' ? WeatherSystem.mode : 'clear';
    const wIcon = wMode === 'rain' ? '🌧' : wMode === 'snow' ? '❄' : wMode === 'blossom' ? '🌸' : (night ? '🌙' : '☀');
    el.innerText = `${hh}:${mm} ${ampm} ${wIcon}`;
}
setInterval(updateHudClock, 5000);
updateHudClock();

let activeSenderoFlag = null;

function handleSenderoState(msg) {
    const active = Boolean(msg && msg.active);
    const targetName = msg && msg.petName ? String(msg.petName) : '';
    for (const p of (Game.pets || [])) {
        if (!p) { continue; }
        const matches = active && targetName && p.name === targetName;
        if (matches) {
            if (!p.awayInSendero && !p.awayRaiding) {
                p.awayInSendero = true;
                p.active = false;
                if (activeSenderoFlag && typeof activeSenderoFlag.remove === 'function') {
                    activeSenderoFlag.remove();
                }
                if (typeof RaidFlagObject !== 'undefined') {
                    activeSenderoFlag = new RaidFlagObject(p.pos.x, p.pos.y, p.name, 'El Sendero');
                }
            }
        } else if (p.awayInSendero) {
            p.awayInSendero = false;
            if (!p.awayRaiding) {
                p.active = true;
            }
        }
    }
    if (!active && activeSenderoFlag) {
        if (typeof activeSenderoFlag.remove === 'function') { activeSenderoFlag.remove(); }
        activeSenderoFlag = null;
    }
}

function handleRaiderReturned(msg) {
    let targets = msg.petName
        ? Game.pets.filter(p => p && p.awayRaiding && p.name === msg.petName)
        : Game.pets.filter(p => p && p.awayRaiding);
    if (targets.length === 0) {
        targets = Game.pets.filter(p => p && (p.awayRaiding || p.isRaider));
    }
    if (targets.length === 0) { return; }

    for (const raider of targets) {
        const depAt = raider._departedAtMs || raiderDepartedAtMs;
        const expMs = raider._expectedDurationMs || raiderExpectedDurationMs;
        const elapsed = Date.now() - depAt;
        if (!msg.fromFallback && depAt > 0 && elapsed < expMs) {
            setTimeout(() => handleRaiderReturned({ ...msg, petName: raider.name, fromFallback: true }), expMs - elapsed);
            continue;
        }
        const t = raiderFallbackTimers.get(raider);
        if (t) {
            clearTimeout(t);
            raiderFallbackTimers.delete(raider);
        }
        raider._departedAtMs = 0;
        raider.active = true;
        raider.awayRaiding = false;
        raider.moveTo(new Vec2(4, Math.max(raider.minPosY ?? 0, 48)));
        raider.ai.moveTowards(new Vec2(96, Math.max(raider.minPosY ?? 0, 64)));
        if (typeof raider.say === 'function') {
            const lvTag = msg.leveledUp ? ` Lv.${msg.newLevel}!` : '';
            raider.say(msg.won ? `⚔ Won ★!${lvTag}` : `⚔ Returned!${lvTag}`, 95);
        }
    }

    if (!Game.pets.some(p => p && p.awayRaiding)) {
        raiderDepartedAtMs = 0;
        if (activeRaidFlag) {
            activeRaidFlag.remove();
            activeRaidFlag = null;
        }
    }
    if (msg.summary) { Game.showMessage(msg.summary); }
}

const spawnedRaidIds = new Set();

let arenaIdleWalker = null;
let arenaBattleActive = false;

let farmDuelActive = false;

function startFarmFallbackDuel(msg) {
    if (farmDuelActive || Game.isArenaMode) { return; }
    if (msg.raidId && spawnedRaidIds.has(msg.raidId)) { return; }
    if (msg.raidId) {
        spawnedRaidIds.add(msg.raidId);
        if (spawnedRaidIds.size > 500) {
            const oldest = spawnedRaidIds.values().next().value;
            if (oldest !== undefined) { spawnedRaidIds.delete(oldest); }
        }
    }
    for (const p of [...Game.pets]) {
        if (p && p.isWild && p.raiderLabel) {
            p.active = false;
            p.remove();
        }
    }
    const isIncoming = msg.defenderOwner === 'You';
    const expectedLocalName = isIncoming ? msg.defenderPetName : msg.attackerPetName;
    const localPet = Game.pets.find(p => p && expectedLocalName && p.name === expectedLocalName)
        ?? Game.pets.find(p => p && p.isRaider)
        ?? Game.pets.find(p => p && !p.insideHouse)
        ?? Game.pets[0];
    if (!localPet) { return; }
    farmDuelActive = true;
    const rivalSpecie = (isIncoming ? msg.attackerSpecie : msg.defenderSpecie) ?? 'pikachu';
    const rivalSprite = (isIncoming ? msg.attackerSprite : msg.defenderSprite) ?? rivalSpecie.toLowerCase().replaceAll(' ', '_');
    const rivalSize = (isIncoming ? msg.attackerSpriteSize : msg.defenderSpriteSize) === 48 ? 48 : 32;
    const rivalLabel = isIncoming ? `⚔ ${msg.attackerOwner ?? 'Rival'}` : `🛡 ${msg.defenderOwner ?? 'Rival'}`;

    const rivalIsShiny = Boolean(isIncoming ? msg.attackerShiny : msg.defenderShiny);
    const rival = new Pokemon(
        (isIncoming ? msg.attackerPetName : msg.defenderPetName) ?? 'Rival',
        rivalSpecie.toLowerCase(),
        'generation 1',
        rivalSpecie.toLowerCase(),
        rivalSprite.toString().toLowerCase().replaceAll(' ', '_'),
        rivalSize,
        'Energetic',
        rivalIsShiny,
    );
    const rIdx = Game.pets.indexOf(rival);
    if (rIdx >= 0) { Game.pets.splice(rIdx, 1); }
    rival.isWild = true;
    rival.raiderLabel = rivalLabel;
    rival.combatHpPct = 100;
    const totalMs = Math.max(4000, Number(msg.durationMs) || 5000);
    rival.raidExpiresAtMs = Date.now() + totalMs + 3000;

    localPet.awayRaiding = false;
    localPet.active = true;
    if (activeRaidFlag) { activeRaidFlag.remove(); activeRaidFlag = null; }
    localPet.combatHpPct = 100;

    const arenaY = Math.max(24, Math.min(localPet.maxPosY, Math.round(Game.windowSizeScaled.y * 0.52)));
    const leftX = Math.max(8, Math.round(Game.windowSizeScaled.x * 0.22));
    const rightX = Math.max(48, Math.round(Game.windowSizeScaled.x * 0.68));
    const leftPet = isIncoming ? rival : localPet;
    const rightPet = isIncoming ? localPet : rival;
    leftPet.moveTo(new Vec2(leftX, arenaY));
    rightPet.moveTo(new Vec2(rightX, arenaY));
    if (typeof window.FarmFX !== 'undefined') {
        window.FarmFX.startDuel(leftPet, rightPet, totalMs);
    }

    const weatherIcons = { sun: '☀', rain: '🌧', storm: '⚡', snow: '❄', clear: '🌤' };
    const weatherBadge = msg.weather && weatherIcons[msg.weather] ? ` · ${weatherIcons[msg.weather]} ${msg.weather}` : '';
    const effBanner = msg.attackerEffectiveness && msg.attackerEffectiveness > 1.1
        ? ` · x${msg.attackerEffectiveness} Adv!`
        : (msg.defenderEffectiveness && msg.defenderEffectiveness > 1.1 ? ` · Def x${msg.defenderEffectiveness}!` : '');
    Game.showMessage(`⚔ ${msg.attackerPetName ?? 'Leader'} VS ${msg.defenderPetName ?? 'Rival'}${effBanner}${weatherBadge}`);

    const rounds = Array.isArray(msg.rounds) && msg.rounds.length > 0 ? msg.rounds : [];
    const stepMs = Math.max(600, Math.floor(totalMs / Math.max(1, rounds.length)));
    const elemIcons = { fire: '🔥', water: '💧', electric: '⚡', grass: '🍃', ice: '❄', psychic: '🔮', dragon: '🐉', dark: '🌑', fighting: '🥊', normal: '💥' };

    rounds.forEach((round, i) => {
        setTimeout(() => {
            if (!farmDuelActive || !leftPet.active || !rightPet.active) { return; }
            const isAtk = round.actor === 'attacker';
            const actor = isAtk ? leftPet : rightPet;
            const target = isAtk ? rightPet : leftPet;
            const el = round.element ?? 'normal';
            const dashDir = actor.pos.x <= target.pos.x ? 1 : -1;
            const actorHomeX = actor.pos.x;
            const targetHomeX = target.pos.x;
            actor.pos.x = Util.clamp(actorHomeX + dashDir * 10, 0, actor.maxPosX);
            setTimeout(() => {
                if (actor.active) { actor.pos.x = actorHomeX; }
            }, 180);

            if (typeof window.FarmFX !== 'undefined') {
                window.FarmFX.launchAttack(actor, target, round);
            } else if (typeof ProjectileSystem !== 'undefined') {
                ProjectileSystem.launch(actor.pos.x + 14, actor.pos.y + 12, target.pos.x + 14, target.pos.y + 12, el);
            }
            if (typeof round.attackerHpPct === 'number') { leftPet.combatHpPct = round.attackerHpPct; }
            if (typeof round.defenderHpPct === 'number') { rightPet.combatHpPct = round.defenderHpPct; }
            if (round.isDodged) {
                target.dodgeOffsetY = -7;
                setTimeout(() => { target.dodgeOffsetY = 0; }, 240);
                target.say?.('💨 Too slow!', 40);
                if (typeof window.FarmFX !== 'undefined') { window.FarmFX.triggerProtect(target); }
            } else {
                target.pos.x = Util.clamp(targetHomeX + dashDir * 4, 0, target.maxPosX);
                target.dodgeOffsetY = -3;
                setTimeout(() => {
                    if (target.active) {
                        target.pos.x = targetHomeX;
                        target.dodgeOffsetY = 0;
                    }
                }, 180);
                if ((round.isCrit || round.isUltimate) && typeof Game.panBy === 'function') {
                    Game.panBy(2, -2);
                    setTimeout(() => { Game.panBy(-2, 2); }, 110);
                }
                const eff = round.effectiveness >= 1.4 ? ' SUPER!' : '';
                const tag = round.isUltimate ? ` 💥${round.ultimateName ?? 'ULT'}!` : (round.isCrit ? ' CRIT!' : '');
                actor.say?.(`${elemIcons[el] ?? '⚔'} -${round.damage} HP${tag}${eff}`, 45);
                if (round.isCrit || round.isUltimate) { target.say?.('Ouch!!', 32); }
            }
        }, 450 + i * stepMs);
    });

    setTimeout(() => {
        if (typeof ProjectileSystem !== 'undefined' && typeof ProjectileSystem.clear === 'function') {
            ProjectileSystem.clear();
        }
        const wager = Math.max(500, Number(msg.wagerCoins) || 500);
        const winner = msg.defenderWon ? rightPet : leftPet;
        const loser = msg.defenderWon ? leftPet : rightPet;
        winner.say?.(`🏆 +${wager}$!`, 70);
        loser.say?.('💫 KO (-500$)', 60);
        if (typeof window.FarmFX !== 'undefined') {
            window.FarmFX.endDuel(winner, loser);
        }
        localPet.combatHpPct = null;
        rival.combatHpPct = null;
        rival.active = false;
        rival.remove();
        farmDuelActive = false;
    }, totalMs + 600);
}

function spawnArenaIdleLeader(msg) {
    if (arenaBattleActive) { return; }
    if (arenaIdleWalker) {
        arenaIdleWalker.active = false;
        arenaIdleWalker.remove();
        arenaIdleWalker = null;
    }
    Game.camera.x = 0;
    Game.camera.y = 0;
    const w = Math.max(240, Game.canvasBuffer?.width ?? Game.canvas?.width ?? 480);
    const h = Math.max(80, Game.canvasBuffer?.height ?? Game.canvas?.height ?? 152);
    const sz = msg.spriteSize === 48 ? 48 : 32;
    const floorTop = Math.max(24, h - 46);
    const floorY = Math.max(8, floorTop - sz + 18);
    const sp = (msg.specie ?? 'pikachu').toLowerCase();
    const spr = (msg.sprite ?? sp).toString().toLowerCase().replaceAll(' ', '_');
    const walker = new Pokemon(
        msg.name ?? 'Leader',
        sp,
        'generation 1',
        sp,
        spr,
        sz,
        'Curious',
        Boolean(msg.isShiny),
    );
    const idx = Game.pets.indexOf(walker);
    if (idx >= 0) { Game.pets.splice(idx, 1); }
    walker.isWild = true;
    walker.raiderLabel = `★ ${msg.name ?? 'Leader'}`;
    walker.moveTo(new Vec2(Math.round(w * 0.25), floorY));
    walker.ai?.moveTowards(new Vec2(Math.round(w * 0.72), floorY));
    arenaIdleWalker = walker;
}

function startTerminalArenaBattle(msg) {
    if (msg.raidId && spawnedRaidIds.has(`arena_${msg.raidId}`)) { return; }
    if (msg.raidId) { spawnedRaidIds.add(`arena_${msg.raidId}`); }
    arenaBattleActive = true;
    if (arenaIdleWalker) {
        arenaIdleWalker.active = false;
        arenaIdleWalker.remove();
        arenaIdleWalker = null;
    }
    if (typeof ProjectileSystem !== 'undefined' && typeof ProjectileSystem.clear === 'function') {
        ProjectileSystem.clear();
    }
    for (const obj of [...Game.objects]) {
        if (typeof PokemonCharacter !== 'undefined' && obj instanceof PokemonCharacter) {
            obj.active = false;
            obj.remove();
        }
    }

    Game.camera.x = 0;
    Game.camera.y = 0;
    const w = Math.max(240, Game.canvasBuffer?.width ?? Game.canvas?.width ?? 480);
    const h = Math.max(80, Game.canvasBuffer?.height ?? Game.canvas?.height ?? 152);
    const floorTop = Math.max(24, h - 46);

    const makeFighter = (specieRaw, name, spriteRaw, sizeRaw, label, startX, endX) => {
        const sp = (specieRaw ?? 'pikachu').toLowerCase();
        const spr = (spriteRaw ?? sp).toString().toLowerCase().replaceAll(' ', '_');
        const sz = sizeRaw === 48 ? 48 : 32;
        const fighterFloorY = Math.max(8, floorTop - sz + 18);
        const fighter = new Pokemon(
            name ?? 'Fighter',
            sp,
            'generation 1',
            sp,
            spr,
            sz,
            'Energetic',
            false,
        );
        const idx = Game.pets.indexOf(fighter);
        if (idx >= 0) { Game.pets.splice(idx, 1); }
        fighter.isWild = true;
        fighter.raiderLabel = label;
        fighter.combatHpPct = 100;
        fighter.raidExpiresAtMs = Date.now() + (Math.max(5000, Number(msg.durationMs) || 20_000) + 6000);
        fighter.moveTo(new Vec2(startX, fighterFloorY));
        fighter.ai?.moveTowards(new Vec2(endX, fighterFloorY));
        return fighter;
    };

    const leftLabel = `${(msg.attackerStreak ?? 0) >= 3 ? '👑 ' : ''}⚔ ${msg.attackerOwner ?? 'You'}`;
    const rightLabel = `${(msg.defenderStreak ?? 0) >= 3 ? '👑 ' : ''}🛡 ${msg.defenderOwner ?? 'Rival'}`;
    const leftFighter = makeFighter(
        msg.attackerSpecie,
        msg.attackerPetName ?? 'Leader',
        msg.attackerSprite,
        msg.attackerSpriteSize,
        leftLabel,
        8,
        Math.round(w * 0.3),
    );
    if (msg.attackerCodingBuff) { leftFighter.flowBuffUntilMs = Date.now() + 300_000; }
    const rightFighter = makeFighter(
        msg.defenderSpecie,
        msg.defenderPetName ?? 'Rival',
        msg.defenderSprite,
        msg.defenderSpriteSize,
        rightLabel,
        Math.max(48, w - 40),
        Math.round(w * 0.65),
    );
    if (msg.defenderCodingBuff) { rightFighter.flowBuffUntilMs = Date.now() + 300_000; }

    const rounds = Array.isArray(msg.rounds) && msg.rounds.length > 0
        ? msg.rounds
        : [{ actor: 'attacker', element: msg.attackerElement ?? 'normal', effectiveness: 1, damage: 15, attackerHpPct: 100, defenderHpPct: msg.defenderWon ? 65 : 0 }];

    const totalFightMs = Math.max(5000, Number(msg.durationMs) || 20_000);
    const turnIntervalMs = Math.min(2200, Math.max(1200, Math.floor(totalFightMs / 8)));
    const totalTurns = Math.max(rounds.length, Math.floor(totalFightMs / turnIntervalMs));
    const leftHomeX = Math.round(w * 0.28);
    const rightHomeX = Math.round(w * 0.68);
    const elemIcons = { fire: '🔥', water: '💧', electric: '⚡', grass: '🍃', ice: '❄', psychic: '🔮', dragon: '🐉', dark: '🌑', fighting: '🥊', normal: '💥' };

    let arenaCombatTimer = null;
    const arenaTurnTimeouts = [];
    const trackTimeout = (fn, ms) => {
        const id = setTimeout(fn, ms);
        arenaTurnTimeouts.push(id);
        return id;
    };
    const clearCombatTimers = () => {
        if (arenaCombatTimer) {
            clearInterval(arenaCombatTimer);
            arenaCombatTimer = null;
        }
        while (arenaTurnTimeouts.length > 0) {
            clearTimeout(arenaTurnTimeouts.pop());
        }
    };

    const executeCombatTurn = (turnIdx) => {
        if (!arenaBattleActive || !leftFighter.active || !rightFighter.active) {
            clearCombatTimers();
            return;
        }
        const round = rounds[turnIdx % rounds.length];
        const progress = (turnIdx + 1) / totalTurns;
        const isAtk = (turnIdx % 2 === 0);
        const actorPet = isAtk ? leftFighter : rightFighter;
        const targetPet = isAtk ? rightFighter : leftFighter;
        const actorY = actorPet.pos.y;
        const el = isAtk ? (msg.attackerElement ?? round.element ?? 'normal') : (msg.defenderElement ?? round.element ?? 'normal');
        const clashX = isAtk ? Math.round(w * 0.44) : Math.round(w * 0.52);
        const homeX = isAtk ? leftHomeX : rightHomeX;

        actorPet.ai?.moveTowards(new Vec2(clashX, actorY));
        trackTimeout(() => {
            if (!arenaBattleActive || !leftFighter.active || !rightFighter.active) { return; }
            if (typeof ProjectileSystem !== 'undefined') {
                ProjectileSystem.launch(
                    actorPet.pos.x + 14,
                    actorPet.pos.y + 12,
                    targetPet.pos.x + 14,
                    targetPet.pos.y + 12,
                    el,
                );
            }
            if (typeof ParticleSystem !== 'undefined') {
                const count = round.isUltimate ? 20 : (round.isCrit ? 16 : 11);
                ParticleSystem.emit(el === 'water' ? 'splash' : 'sparkle', targetPet.pos.x + 14, targetPet.pos.y + 12, count);
                if (msg.weather === 'rain') {
                    ParticleSystem.emit('splash', Math.round(w * 0.25 + Math.random() * w * 0.5), 14, 4);
                } else if (msg.weather === 'sun' || msg.weather === 'storm') {
                    ParticleSystem.emit('sparkle', Math.round(w * 0.25 + Math.random() * w * 0.5), 14, 3);
                }
            }
            const dmg = round.damage ?? (10 + (turnIdx % 9));
            if (typeof round.attackerHpPct === 'number' && typeof round.defenderHpPct === 'number') {
                leftFighter.combatHpPct = round.attackerHpPct;
                rightFighter.combatHpPct = round.defenderHpPct;
            } else {
                const finalLoserHp = 0;
                const finalWinnerHp = 28;
                if (isAtk) {
                    const targetFloor = msg.defenderWon ? finalWinnerHp : finalLoserHp;
                    rightFighter.combatHpPct = Math.max(targetFloor, Math.round(100 - (100 - targetFloor) * progress));
                } else {
                    const targetFloor = msg.defenderWon ? finalLoserHp : finalWinnerHp;
                    leftFighter.combatHpPct = Math.max(targetFloor, Math.round(100 - (100 - targetFloor) * progress));
                }
            }
            const icon = elemIcons[el] ?? '⚔';
            if (round.isDodged) {
                targetPet.dodgeOffsetY = -8;
                setTimeout(() => { targetPet.dodgeOffsetY = 0; }, 280);
                targetPet.say?.('💨 Dodged!', 45);
            } else {
                if (round.isCrit || round.isUltimate) {
                    targetPet.hitShakeX = 4;
                    setTimeout(() => { targetPet.hitShakeX = -4; }, 70);
                    setTimeout(() => { targetPet.hitShakeX = 0; }, 150);
                }
                const effTag = (round.effectiveness ?? 1) > 1.1 ? ' Super!' : ((round.effectiveness ?? 1) < 0.9 ? ' Weak' : '');
                const modTag = round.isUltimate ? ` 💥${round.ultimateName ?? 'ULT'}!` : (round.isCrit ? ' CRIT!' : '');
                actorPet.say?.(`${icon} -${dmg} HP${effTag}${modTag}`, 55);
            }
            trackTimeout(() => {
                if (actorPet.active) { actorPet.ai?.moveTowards(new Vec2(homeX, actorY)); }
            }, 650);
        }, 420);
    };

    // Start first clash right after fighters enter the stage, then keep lively exchanges
    trackTimeout(() => {
        executeCombatTurn(0);
        let turn = 1;
        arenaCombatTimer = setInterval(() => {
            if (turn >= totalTurns || !arenaBattleActive || !leftFighter.active || !rightFighter.active) {
                clearCombatTimers();
                return;
            }
            executeCombatTurn(turn);
            turn++;
        }, turnIntervalMs);
    }, 800);

    const endAt = totalFightMs + 900;
    setTimeout(() => {
        clearCombatTimers();
        if (typeof ProjectileSystem !== 'undefined' && typeof ProjectileSystem.clear === 'function') {
            ProjectileSystem.clear();
        }
        const winner = msg.defenderWon ? rightFighter : leftFighter;
        const loser = msg.defenderWon ? leftFighter : rightFighter;
        if (typeof ParticleSystem !== 'undefined') {
            ParticleSystem.emit('sparkle', winner.pos.x + 14, winner.pos.y + 12, 18);
            ParticleSystem.emit('smoke', loser.pos.x + 14, loser.pos.y + 12, 12);
        }
        const wager = Math.max(500, Number(msg.wagerCoins) || 500);
        winner.say?.(`🏆 +${wager}$!`, 90);
        loser.say?.('💸 -500$', 90);
        leftFighter.combatHpPct = null;
        rightFighter.combatHpPct = null;
        Game.showMessage(msg.summary ?? '⚔ Terminal Arena duel finished!');
    }, endAt);

    setTimeout(() => {
        clearCombatTimers();
        if (typeof ProjectileSystem !== 'undefined' && typeof ProjectileSystem.clear === 'function') {
            ProjectileSystem.clear();
        }
        leftFighter.ai?.moveTowards(new Vec2(-24, leftFighter.pos.y));
        rightFighter.ai?.moveTowards(new Vec2(w + 24, rightFighter.pos.y));
        setTimeout(() => {
            if (typeof ProjectileSystem !== 'undefined' && typeof ProjectileSystem.clear === 'function') {
                ProjectileSystem.clear();
            }
            leftFighter.active = false; leftFighter.remove();
            rightFighter.active = false; rightFighter.remove();
            arenaBattleActive = false;
        }, 1200);
    }, endAt + 1200);
}

let incomingRaidReturnTimer = null;

function spawnIncomingRaider(msg) {
    if (msg.raidId && spawnedRaidIds.has(msg.raidId)) { return; }
    if (msg.raidId) {
        spawnedRaidIds.add(msg.raidId);
        if (spawnedRaidIds.size > 500) {
            const oldest = spawnedRaidIds.values().next().value;
            if (oldest !== undefined) { spawnedRaidIds.delete(oldest); }
        }
    }
    if (incomingRaidReturnTimer) {
        clearTimeout(incomingRaidReturnTimer);
        incomingRaidReturnTimer = null;
    }
    const durationMs = Math.max(5000, Number(msg.durationMs) || 20_000);
    const defender = Game.pets.find(p => p && p.name === msg.defenderName) ?? Game.pets[0];
    if (!defender) {
        Game.showMessage(msg.summary ?? `⚔ ${msg.attackerName}'s ${msg.raiderName} visited!`);
        return;
    }
    if (activeRaidFlag) {
        activeRaidFlag.remove();
        activeRaidFlag = null;
    }
    const flagX = defender.pos.x;
    const flagY = defender.pos.y;
    if (typeof RaidFlagObject !== 'undefined') {
        activeRaidFlag = new RaidFlagObject(flagX, flagY, defender.name, `${msg.attackerName ?? 'Arena'}`);
    }
    defender.active = false;
    defender.awayRaiding = true;

    incomingRaidReturnTimer = setTimeout(() => {
        incomingRaidReturnTimer = null;
        if (activeRaidFlag) {
            activeRaidFlag.remove();
            activeRaidFlag = null;
        }
        defender.active = true;
        defender.awayRaiding = false;
        defender.moveTo(new Vec2(flagX, flagY));
        defender.ai?.moveTowards(new Vec2(Math.min(120, flagX + 24), flagY));
        if (typeof defender.say === 'function') {
            const lvTag = msg.defenderLevelUp ? ` Lv.${msg.defenderNewLevel}!` : '';
            defender.say(msg.defenderWon ? `🏆 +500$!${lvTag}` : `↩ -500$${lvTag}`, 95);
        }
        Game.showMessage(msg.summary ?? `⚔ ${msg.attackerName}'s ${msg.raiderName} raid ended!`);
    }, durationMs);
}

function openTeamSyncModal(data) {
    const content = document.getElementById('ballMenuContent');
    const title = document.getElementById('ballMenuTitle');
    if (!content) { return; }
    if (title) {
        title.innerText = data.backend === 'lan' ? '🌐 Office LAN Raids (P2P · 0 Cloud Quota)' : '🌐 Team Sync & Cloudflare Raids';
    }
    content.innerHTML = '';

    if (data.backend === 'lan') {
        const lanInfo = document.createElement('div');
        lanInfo.classList.add('ballModalInfo');
        lanInfo.innerText = `📡 LAN P2P Active (Cloudflare OFF) · Listening port :${data.lanPort ?? '?'}`;
        content.appendChild(lanInfo);

        const peers = Array.isArray(data.lanPeers) ? data.lanPeers : [];
        if (peers.length > 0) {
            for (const p of peers) {
                const row = document.createElement('div');
                row.classList.add('ballModalInfo');
                row.innerText = `🟢 ${p.displayName} (${p.host}:${p.port})`;
                content.appendChild(row);
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.classList.add('menuButton');
                const peerTag = p.trainerId ? ` [${p.trainerId}]` : '';
                const peerPet = p.raider?.specie ? ` · ${p.raider.specie}` : '';
                btn.innerText = `⚔ ${p.displayName}${peerTag}${peerPet} (${p.host || 'lan'}:${p.port})`;
                btn.onclick = () => {
                    Menus.close();
                    vscode.postMessage({ type: 'force_raid', targetId: p.instanceId });
                };
                content.appendChild(btn);
            }
        } else if (data.configured) {
            const waitDiv = document.createElement('div');
            waitDiv.classList.add('ballModalInfo');
            waitDiv.innerText = `Scanning LAN for teammates in '${data.teamCode}'...`;
            content.appendChild(waitDiv);
        }
    }

    if (data.configured && data.sync) {
        const s = data.sync;
        if (s.boss) {
            const bossDiv = document.createElement('div');
            bossDiv.classList.add('ballModalInfo');
            bossDiv.innerText = `🐉 Weekly Boss: ${s.boss.boss_name} · HP ${s.boss.hp}/${s.boss.max_hp} · Defeated: ${s.boss.defeated_count}x`;
            content.appendChild(bossDiv);
        }
        if (s.mission) {
            const misDiv = document.createElement('div');
            misDiv.classList.add('ballModalInfo');
            misDiv.innerText = `🎯 Team Mission: ${s.mission.progress_commits}/${s.mission.goal_commits} commits`;
            content.appendChild(misDiv);
        }
        if (s.latestTournament?.summary) {
            const tourDiv = document.createElement('div');
            tourDiv.classList.add('ballModalInfo');
            tourDiv.innerText = `🏆 ${s.latestTournament.summary}`;
            content.appendChild(tourDiv);
        }
        if (Array.isArray(s.leaderboard) && s.leaderboard.length > 0) {
            const lbDiv = document.createElement('div');
            lbDiv.classList.add('ballModalInfo');
            lbDiv.style.marginTop = '4px';
            lbDiv.innerText = '🏅 Teammates & Leaderboard:';
            content.appendChild(lbDiv);
            for (let i = 0; i < s.leaderboard.length; i++) {
                const r = s.leaderboard[i];
                const row = document.createElement('div');
                row.classList.add('ballModalInfo');
                row.innerText = `${i + 1}. ${r.display_name} (${r.id ?? ''}) — ${r.code_score} pts · ${r.raid_stars}★ · ${r.defense_medals}🛡`;
                content.appendChild(row);
                if (r.id && r.id !== data.trainerId) {
                    const targetBtn = document.createElement('button');
                    targetBtn.type = 'button';
                    targetBtn.classList.add('menuButton');
                    targetBtn.innerText = `⚔ Raid ${r.display_name} (${String(r.id).slice(-6)})`;
                    targetBtn.onclick = () => {
                        Menus.close();
                        vscode.postMessage({ type: 'force_raid', targetId: r.id });
                    };
                    content.appendChild(targetBtn);
                }
            }
        }
        const uploadBtn = document.createElement('button');
        uploadBtn.type = 'button';
        uploadBtn.classList.add('menuButton');
        uploadBtn.innerText = '☁ Upload Cloud Save to D1';
        uploadBtn.onclick = () => {
            Menus.close();
            vscode.postMessage({ type: 'cloud_save_upload' });
        };
        content.appendChild(uploadBtn);

        const tourBtn = document.createElement('button');
        tourBtn.type = 'button';
        tourBtn.classList.add('menuButton');
        tourBtn.innerText = '🏆 Run Auto-Tournament';
        tourBtn.onclick = () => {
            Menus.close();
            vscode.postMessage({ type: 'trigger_auto_tournament' });
        };
        content.appendChild(tourBtn);

        const forceRaidBtn = document.createElement('button');
        forceRaidBtn.type = 'button';
        forceRaidBtn.id = 'teamForceRaidBtn';
        forceRaidBtn.classList.add('menuButton');
        forceRaidBtn.innerText = '⚔ Force Visit Neighbor Farm';
        forceRaidBtn.onclick = () => {
            Menus.close();
            vscode.postMessage({ type: 'force_raid' });
        };
        content.appendChild(forceRaidBtn);
    }

    const formTitle = document.createElement('div');
    formTitle.classList.add('ballModalInfo');
    formTitle.style.marginTop = '6px';
    formTitle.innerText = `Auto Identity: ${data.trainerName || 'trainer'} (${data.trainerId || 'auto'}) — Enter your Group Name:`;
    content.appendChild(formTitle);

    const makeInput = (id, placeholder, val, type = 'text') => {
        const inp = document.createElement('input');
        inp.id = id;
        inp.type = type;
        inp.placeholder = placeholder;
        inp.value = val ?? '';
        inp.style.width = '100%';
        inp.style.marginBottom = '4px';
        inp.style.padding = '4px';
        content.appendChild(inp);
        return inp;
    };

    const teamInp = makeInput('teamCodeInp', 'Group / Team Name (e.g. ECAPTURE_SQUAD)', data.teamCode);

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.classList.add('menuButton');
    saveBtn.innerText = '💾 Save Group & Sync';
    saveBtn.onclick = () => {
        Menus.close();
        vscode.postMessage({
            type: 'save_cloud_setup',
            teamCode: teamInp.value,
        });
    };
    content.appendChild(saveBtn);

    const createGrpBtn = document.createElement('button');
    createGrpBtn.type = 'button';
    createGrpBtn.classList.add('menuButton');
    createGrpBtn.innerText = '➕ Create Group';
    createGrpBtn.onclick = () => {
        vscode.postMessage({ type: 'create_team', code: teamInp.value, name: teamInp.value });
    };
    content.appendChild(createGrpBtn);

    const joinGrpBtn = document.createElement('button');
    joinGrpBtn.type = 'button';
    joinGrpBtn.classList.add('menuButton');
    joinGrpBtn.innerText = '🚪 Join Group';
    joinGrpBtn.onclick = () => {
        vscode.postMessage({ type: 'join_team', code: teamInp.value });
    };
    content.appendChild(joinGrpBtn);

    if (data.configured) {
        const searchGrpBtn = document.createElement('button');
        searchGrpBtn.type = 'button';
        searchGrpBtn.classList.add('menuButton');
        searchGrpBtn.innerText = '🔍 Search Public Groups';
        searchGrpBtn.onclick = () => {
            vscode.postMessage({ type: 'search_teams', query: teamInp.value });
        };
        content.appendChild(searchGrpBtn);

        const resultsBox = document.createElement('div');
        resultsBox.id = 'teamSearchResultsBox';
        resultsBox.style.marginTop = '4px';
        content.appendChild(resultsBox);
    }

    Menus.toggle('ballMenu', true);
}

function renderTeamSearchResults(teams) {
    const box = document.getElementById('teamSearchResultsBox');
    if (!box) { return; }
    box.innerHTML = '';
    if (!Array.isArray(teams) || teams.length === 0) {
        const empty = document.createElement('div');
        empty.classList.add('ballModalInfo');
        empty.innerText = 'No groups found.';
        box.appendChild(empty);
        return;
    }
    for (const t of teams) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.classList.add('menuButton');
        btn.innerText = `Join ${t.name} (${t.code}) · ${t.members ?? 0} members`;
        btn.onclick = () => {
            Menus.close();
            vscode.postMessage({ type: 'join_team', code: t.code });
        };
        box.appendChild(btn);
    }
}
wireStaticUiEvents();

//Start game loop
Game.start();

//Update lamp masks every frame (so dragged lamps update their light in real-time)
Game.lampMaskDirty = true;
Game.onAfterDraw = () => {
    if (typeof window.FarmFX !== 'undefined' && Game.context) {
        window.FarmFX.render(Game.context, Game);
    }
    if (!Game.nightOverlayActive || !Game.lampMaskDirty) { return; }
    Game.lampMaskDirty = false;
    updateLampMasks();
};

//Show top bar while any menu is open (if not permanently visible)
Menus.onOpen = () => {
    if (!topBarVisible) {
        document.getElementById('topBar').setAttribute('visible', '');
    }
};

//Hide top bar when all menus close (deferred so menu-to-menu navigation keeps it visible)
Menus.onClose = (name) => {
    //A dismissed menu also cancels any pending badges auto-open
    badgesRequested = false;
    //Leaving the badges menu resets it, so it always reopens fresh
    if (name === 'badgesMenu') { resetBadgesView(); }
    if (!topBarVisible) {
        setTimeout(() => {
            if (!Menus.current) {
                document.getElementById('topBar').removeAttribute('visible');
            }
        }, 0);
    }
};

// Keyboard shortcuts for quick in-webview controls
document.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'w' && Menus.current) {
        e.preventDefault();
        e.stopPropagation();
        Menus.close();
        return;
    }
    if (e.key === 'Escape') {
        if (virtualFenceDrawing) {
            virtualFenceDrawing = false;
            virtualFenceStart = null;
            Game.virtualFencePreview = null;
            Game.showMessage('Virtual Fence cancelled.');
            return;
        }
        if (Menus.current) { Menus.close(); }
        if (!Game.isAction(Action.NONE)) { Game.setAction(Action.NONE); }
        closePetInspectHud();
        return;
    }
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.ctrlKey || e.metaKey || e.altKey) { return; }
    const key = e.key.toLowerCase();
    if (key === 'b') { toggleActionDecor(); }
    else if (key === 'p') { openPokedex(); }
    else if (key === 'i') { openBackpack(); }
    else if (key === 's') { openStoreMenu(); }
    else if (key === 't') { openTournamentMenu(); }
    else if (key === 'm') { Menus.toggle('actions'); }
    else if (key === '1') { Menus.close(); Game.setAction(Game.isAction(Action.BALL) ? Action.NONE : Action.BALL); }
    else if (key === '2') { Menus.close(); Game.setAction(Game.isAction(Action.CAPTURE_BALL) ? Action.NONE : Action.CAPTURE_BALL); }
    else if (key === '3') { Menus.close(); Game.setAction(Game.isAction(Action.WATER) ? Action.NONE : Action.WATER); }
    else if (key === '4') { selectConsumable('candy'); }
    else if (key === 'arrowleft') { Game.panBy(-24, 0); }
    else if (key === 'arrowright') { Game.panBy(24, 0); }
    else if (key === 'arrowup') { Game.panBy(0, -24); }
    else if (key === 'arrowdown') { Game.panBy(0, 24); }
    else if (key === 'home' || key === '0') {
        Game.resetCamera();
        const zb = document.getElementById('hudZoomBadge');
        if (zb) { zb.hidden = true; zb.textContent = '1.0x'; }
        Game.showMessage('Camera reset (1.0x)');
    }
    else if (key === 'c') {
        const active = document.body.classList.toggle('cinema-mode');
        Game.showMessage(active ? 'Cinema Mode ON (press C to restore HUD)' : 'Cinema Mode OFF');
    }
    else if (key === '?' || key === 'h') {
        Game.showMessage('Shortcuts: B Build · C Cinema · Wheel Zoom · 0 Reset · P Pokédex · I Backpack · S Shop · Esc Close');
    }
});

// Initialize PixiJS WebGL2 Stage & smooth mouse-wheel zoom
if (typeof window.PixiStage !== 'undefined') {
    void window.PixiStage.init();
}

function updateZoomBadge(zoom) {
    const zb = document.getElementById('hudZoomBadge');
    if (!zb) { return; }
    if (Math.abs(zoom - 1) < 0.03) {
        zb.hidden = true;
        zb.textContent = '1.0x';
    } else {
        zb.hidden = false;
        zb.textContent = `${zoom.toFixed(1)}x`;
    }
}

document.getElementById('hudZoomBadge')?.addEventListener('click', () => {
    Game.resetCamera();
    updateZoomBadge(1);
});

document.body.addEventListener('wheel', (e) => {
    if (Menus.current || Game.isArenaMode) { return; }
    if (e.target && e.target.closest && e.target.closest('#menus, #petInspectHud')) { return; }
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const next = Game.setZoom((Game.zoom || 1) * factor, e.clientX, e.clientY);
    updateZoomBadge(next);
}, { passive: false });

//Tell VSCode the game was loaded
vscode.postMessage({ type: 'init' });
