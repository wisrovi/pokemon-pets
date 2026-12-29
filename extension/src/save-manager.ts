import * as fs from 'node:fs';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import { CapturedBall, Decoration, GardenLayoutSlot, Pet, PET_NATURES, PlantInstance, PokemonEgg, PokemonHouse, Save, SAVE_VERSION, MAX_CANDY_FED, VALID_MULCH_IDS, defaultCalendar, defaultProgress, getMaxHp, getMaxStamina } from './models';
import { PlantTypes, Pokemons } from './game-data';
import { Achievements } from './achievements';
import { log } from './log';
import { SaveLock, checkLegacyLock } from './save-lock';

/** Known plant-type ids - plants with retired/unknown ids are dropped on load
 *  so extension and webview plant indices always line up 1:1. */
const KNOWN_PLANT_IDS: ReadonlySet<string> = new Set(PlantTypes.map(p => p.id));

/** Known achievement ids - unknown keys in `unlocked` would inflate the
 *  completionist badge count. */
const KNOWN_ACHIEVEMENT_IDS: ReadonlySet<string> = new Set(Achievements.map(a => a.id));

/** All known form names (lowercased) - unknown keys in `formsOwned` would
 *  inflate the collection badge counts. */
const KNOWN_FORM_NAMES: ReadonlySet<string> = new Set(
    Object.values(Pokemons).flat().flatMap(species => species.forms.map(f => f.name.toLowerCase())),
);

export const DEFAULT_MAX_POKEMONS = 6;
export const HARD_CAP_POKEMONS = 100;

/** Upper bound for the money balance (prevents overflow). */
export const MAX_MONEY = 999_999_999;

/** ENOENT alone means a new game; access and other I/O errors must propagate. */
function readOptional(file: string): string | null {
    try {
        return fs.readFileSync(file, 'utf8');
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') { return null; }
        throw err;
    }
}

class SaveVersionError extends Error {}

function parseSave(json: string): Save {
    const parsed: unknown = JSON.parse(json);
    if (!isPlainObject(parsed)) { throw new Error('Save must contain an object'); }
    if (typeof parsed.version === 'number' && parsed.version > SAVE_VERSION) {
        throw new SaveVersionError('This save needs a newer version of Pokemon Pets');
    }
    if (!Array.isArray(parsed.pets)) { throw new Error('Save must contain a Pokémon list'); }
    return parsed as unknown as Save;
}

/** Default inventory data for new or missing saves. */
function defaultInventory() {
    return {} as Record<string, number>;
}

/** Default streak data for new or missing saves. */
function defaultStreak() {
    return { currentStreak: 0, lastClaimDate: '', longestStreak: 0, totalRewardsClaimed: 0 };
}

/** Default telemetry data for new or missing saves. */
function defaultTelemetry() {
    return {
        pokemonAdded: {}, pokemonEvolved: {}, candyFed: 0,
        wildPokemonCaught: 0, decorationsPlaced: 0,
        goldEarned: 0, goldSpent: 0, sessionsCount: 0, lastSessionDate: '',
    };
}

/** True when the value is a plain (non-array, non-null) object. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Coerces a value to a non-negative integer, falling back to the given default. */
function toNonNegativeInt(value: unknown, fallback = 0): number {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

/**
 * Old preset keys with typos that were persisted into saves.
 * Kept as a migration map so renamed presets still resolve.
 */
const DECOR_PLANTS_NAME_FIXES: Readonly<Record<string, string>> = {
    OBJECT__11: 'OBJECT_11',
    OBJECCT_12: 'OBJECT_12', OBJECCT_13: 'OBJECT_13', OBJECCT_14: 'OBJECT_14',
    OBJECCT_15: 'OBJECT_15', OBJECCT_16: 'OBJECT_16', OBJECCT_17: 'OBJECT_17',
    OBJECCT_18: 'OBJECT_18', OBJECCT_19: 'OBJECT_19', OBJECCT_20: 'OBJECT_20',
    OBJECCT_21: 'OBJECT_21', OBJECCT_22: 'OBJECT_22', OBJECCT_23: 'OBJECT_23',
    OBJECCT_24: 'OBJECT_24', OBJECCT_25: 'OBJECT_25',
};

export class SaveManager {
    private readonly storageFolder: string;
    private readonly savePath: string;
    private readonly walletPath: string;
    public save: Save;
    public maxPokemon: number = DEFAULT_MAX_POKEMONS;

    /** Debounce timer for batching rapid saves into a single disk write. */
    private saveTimer: ReturnType<typeof setTimeout> | undefined;
    private static readonly SAVE_DELAY_MS = 500;
    private diskSnapshot: string | null | undefined;
    private dirty = false;
    private writeBlocked = false;
    private sessionBackupMade = false;
    public readOnly = false;
    public lastError: string | undefined;
    public recoverySource: string | undefined;
    public onSaveError: ((message: string) => void) | undefined;

    constructor(storageFolder: string) {
        this.storageFolder = storageFolder;
        this.savePath = path.join(storageFolder, 'save.json');
        this.walletPath = path.join(storageFolder, 'wpokemon-wallet.json');
        this.save = new Save();
    }

    /** Returns the full path to the save.json file. */
    public getSavePath(): string {
        return this.savePath;
    }

    /** Returns the full path to the independent wpokemon-wallet.json file. */
    public getWalletPath(): string {
        return this.walletPath;
    }

    /** Loads a local save, then recovery copies, then legacy/synced data. */
    public loadGame(syncedBackup?: string): void {
        this.cancelPendingSave();
        const previousSave = this.save;
        this.writeBlocked = true;
        this.recoverySource = undefined;
        try {
            fs.mkdirSync(this.storageFolder, { recursive: true });
            let saveUpdated = this.readSaveFromDisk(syncedBackup);
            saveUpdated = this.validateSave() || saveUpdated;
            saveUpdated = this.reconcileWalletOnLoad() || saveUpdated;

            // Keep the untouched original before any migration/repair or recovery.
            if (!this.readOnly && saveUpdated && this.diskSnapshot !== null && this.diskSnapshot !== undefined) {
                this.archiveOriginal('before-repair', this.diskSnapshot);
            }
            this.writeBlocked = false;
            this.lastError = undefined;
            if (!this.readOnly && saveUpdated && !this.saveGame()) {
                // A busy writer/initializing lock is temporary, not corrupt
                // data. Keep the validated state dirty and retry without
                // aborting activation. Actual I/O/conflict errors still stop.
                if (this.lastError) { throw new Error(this.lastError); }
            }
        } catch (err) {
            this.save = previousSave;
            this.writeBlocked = true;
            throw err;
        }
    }

    private validateSave(): boolean {
        if (typeof this.save.version !== 'number') { this.save.version = SAVE_VERSION; }
        // Evaluate every validator, even when an earlier one changed a field.
        return [
            this.validateMoney(), this.validatePets(), this.validateCapturedBalls(),
            this.validateStoredBalls(), this.validateHouses(), this.validateGyms(), this.validateEggs(),
            this.validateLayoutSlots(), this.validateExtendedEconomy(), this.validateDecoration(),
            this.validatePlants(), this.validateInventory(), this.validateMeta(), this.validateProgress(),
        ].some(Boolean);
    }

    /** Reads and parses save.json. Returns true when the save needs rewriting. */
    private readSaveFromDisk(syncedBackup?: string): boolean {
        this.diskSnapshot = readOptional(this.savePath);
        let loadError: unknown;
        if (this.diskSnapshot !== null) {
            try {
                this.save = parseSave(this.diskSnapshot);
                return false;
            } catch (e) {
                // Never downgrade a newer save, even when an older backup exists.
                if (e instanceof SaveVersionError) { throw e; }
                loadError = e;
                log('Failed to load save file:', e);
            }
        }

        let foundRecoveryFile = false;
        for (const candidate of [`${this.savePath}.bak`, `${this.savePath}.session.bak`, `${this.savePath}.tmp`]) {
            try {
                const json = readOptional(candidate);
                if (json === null) { continue; }
                foundRecoveryFile = true;
                this.save = parseSave(json);
                this.recoverySource = candidate;
                return true;
            } catch (err) {
                foundRecoveryFile = true;
                if (err instanceof SaveVersionError) { throw err; }
                log(`Cannot recover ${candidate}:`, err);
            }
        }
        // Never replace an unreadable local save with potentially older synced data.
        if (loadError) { throw loadError; }
        if (foundRecoveryFile) { throw new Error('Local save backups exist but could not be read; refusing to start a new game'); }

        this.save = new Save();
        const legacy = readOptional(path.join(this.storageFolder, 'pets.json'));
        if (legacy !== null) {
            const pets: unknown = JSON.parse(legacy);
            if (!Array.isArray(pets)) { throw new Error('Invalid legacy pets.json; original file preserved'); }
            this.save.pets = pets;
            this.recoverySource = 'pets.json';
        } else if (syncedBackup !== undefined) {
            this.save = parseSave(syncedBackup);
            this.recoverySource = 'Settings Sync';
        }
        return true;
    }

    private validateMoney(): boolean {
        if (typeof this.save.money !== 'number' || !Number.isFinite(this.save.money) || this.save.money < 0) {
            this.save.money = 0;
            return true;
        }
        if (this.save.money > MAX_MONEY) {
            this.save.money = MAX_MONEY;
            return true;
        }
        return false;
    }

    private validatePets(): boolean {
        let updated = false;

        if (!Array.isArray(this.save.pets)) {
            this.save.pets = [];
            return true;
        }
        const validPets = this.save.pets.filter(
            (p): p is Pet => isPlainObject(p) && typeof p.name === 'string' && typeof p.specie === 'string',
        );
        if (validPets.length !== this.save.pets.length) {
            this.save.pets = validPets;
            updated = true;
        }
        // The configured limit applies to new additions, never existing pets.

        for (const pet of this.save.pets) {
            if (this.validatePet(pet)) { updated = true; }
        }
        return updated;
    }

    private validateCapturedBalls(): boolean {
        let updated = false;
        if (this.save.capturedBalls === undefined) {
            this.save.capturedBalls = [];
            return false;
        }
        if (!Array.isArray(this.save.capturedBalls)) {
            this.save.capturedBalls = [];
            return true;
        }
        const valid = this.save.capturedBalls.filter(
            (b): b is CapturedBall => isPlainObject(b)
                && typeof b.id === 'string' && b.id.length > 0
                && typeof b.x === 'number' && Number.isFinite(b.x)
                && typeof b.y === 'number' && Number.isFinite(b.y)
                && isPlainObject(b.pet) && typeof b.pet.name === 'string' && typeof b.pet.specie === 'string',
        );
        if (valid.length !== this.save.capturedBalls.length) {
            this.save.capturedBalls = valid;
            updated = true;
        }
        const validBallTypes = new Set(['poke', 'great', 'ultra', 'master']);
        for (const ball of this.save.capturedBalls) {
            if (ball.ballType !== undefined && !validBallTypes.has(ball.ballType)) {
                ball.ballType = undefined;
                updated = true;
            }
            if (this.validatePet(ball.pet)) { updated = true; }
        }
        return updated;
    }

    private validateStoredBalls(): boolean {
        let updated = false;
        if (this.save.storedBalls === undefined) {
            this.save.storedBalls = [];
            return false;
        }
        if (!Array.isArray(this.save.storedBalls)) {
            this.save.storedBalls = [];
            return true;
        }
        const valid = this.save.storedBalls.filter(
            (p): p is Pet => isPlainObject(p) && typeof p.name === 'string' && typeof p.specie === 'string',
        );
        if (valid.length !== this.save.storedBalls.length) {
            this.save.storedBalls = valid;
            updated = true;
        }
        for (const pet of this.save.storedBalls) {
            if (this.validatePet(pet)) { updated = true; }
        }
        return updated;
    }

    private validateHouses(): boolean {
        let updated = false;
        if (this.save.houses === undefined) {
            this.save.houses = [];
            return false;
        }
        if (!Array.isArray(this.save.houses)) {
            this.save.houses = [];
            return true;
        }
        const validStyles = new Set(['wood', 'stone', 'tent']);
        const valid = this.save.houses.filter(
            (h): h is PokemonHouse => isPlainObject(h)
                && typeof h.id === 'string' && h.id.length > 0
                && typeof h.x === 'number' && Number.isFinite(h.x)
                && typeof h.y === 'number' && Number.isFinite(h.y)
                && typeof h.ownerName === 'string',
        );
        if (valid.length !== this.save.houses.length) {
            this.save.houses = valid;
            updated = true;
        }
        for (const house of this.save.houses) {
            if (!validStyles.has(house.style)) { house.style = 'wood'; updated = true; }
            const progress = Math.min(100, toNonNegativeInt(house.progress));
            if (house.progress !== progress) { house.progress = progress; updated = true; }
            const level = Math.max(1, Math.min(3, toNonNegativeInt(house.level) || 1));
            if (house.level !== level) { house.level = level; updated = true; }
        }
        return updated;
    }

    private validateGyms(): boolean {
        let updated = false;
        if (this.save.gyms === undefined) {
            this.save.gyms = [];
            return false;
        }
        if (!Array.isArray(this.save.gyms)) {
            this.save.gyms = [];
            return true;
        }
        const valid = this.save.gyms.filter(
            (g): g is import('./models').PokemonGym => isPlainObject(g)
                && typeof g.id === 'string' && g.id.length > 0
                && typeof g.x === 'number' && Number.isFinite(g.x)
                && typeof g.y === 'number' && Number.isFinite(g.y)
                && typeof g.name === 'string',
        );
        if (valid.length !== this.save.gyms.length) {
            this.save.gyms = valid;
            updated = true;
        }
        for (const gym of this.save.gyms) {
            const level = Math.max(1, Math.min(3, toNonNegativeInt(gym.level) || 1));
            if (gym.level !== level) { gym.level = level; updated = true; }
            const prestige = toNonNegativeInt(gym.prestige);
            if (gym.prestige !== prestige) { gym.prestige = prestige; updated = true; }
            const wins = toNonNegativeInt(gym.wins);
            if (gym.wins !== wins) { gym.wins = wins; updated = true; }
            const medals = toNonNegativeInt(gym.medals);
            if (gym.medals !== medals) { gym.medals = medals; updated = true; }
            const rawAssigned = Array.isArray(gym.assignedPets) ? gym.assignedPets : [];
            const deduped: string[] = [];
            for (const pName of rawAssigned) {
                if (typeof pName === 'string' && pName.length > 0 && !deduped.includes(pName) && deduped.length < 3) {
                    deduped.push(pName);
                }
            }
            if (deduped.length !== rawAssigned.length || !Array.isArray(gym.assignedPets)) {
                gym.assignedPets = deduped;
                updated = true;
            }
        }
        return updated;
    }

    private validateEggs(): boolean {
        let updated = false;
        if (this.save.eggs === undefined) {
            this.save.eggs = [];
            return false;
        }
        if (!Array.isArray(this.save.eggs)) {
            this.save.eggs = [];
            return true;
        }
        const valid = this.save.eggs.filter(
            (e): e is PokemonEgg => isPlainObject(e)
                && typeof e.id === 'string' && e.id.length > 0
                && typeof e.x === 'number' && Number.isFinite(e.x)
                && typeof e.y === 'number' && Number.isFinite(e.y)
                && typeof e.specie === 'string' && e.specie.length > 0,
        );
        if (valid.length !== this.save.eggs.length) {
            this.save.eggs = valid;
            updated = true;
        }
        for (const egg of this.save.eggs) {
            const req = Math.max(1, toNonNegativeInt(egg.requiredSteps) || 5);
            if (egg.requiredSteps !== req) { egg.requiredSteps = req; updated = true; }
            const steps = Math.min(req, toNonNegativeInt(egg.steps));
            if (egg.steps !== steps) { egg.steps = steps; updated = true; }
        }
        return updated;
    }

    private validateLayoutSlots(): boolean {
        if (this.save.layoutSlots === undefined) {
            this.save.layoutSlots = [null, null, null];
            return false;
        }
        if (!Array.isArray(this.save.layoutSlots)) {
            this.save.layoutSlots = [null, null, null];
            return true;
        }
        let updated = false;
        const clean: (GardenLayoutSlot | null)[] = [null, null, null];
        for (let i = 0; i < 3; i++) {
            const slot = this.save.layoutSlots[i];
            if (!slot) { continue; }
            if (isPlainObject(slot) && typeof slot.name === 'string' && Array.isArray(slot.decoration)) {
                const validDecor = slot.decoration.filter(
                    (d): d is Decoration => isPlainObject(d)
                        && typeof d.category === 'string' && typeof d.name === 'string'
                        && typeof d.x === 'number' && Number.isFinite(d.x)
                        && typeof d.y === 'number' && Number.isFinite(d.y),
                );
                if (validDecor.length !== slot.decoration.length) { updated = true; }
                clean[i] = { name: slot.name.slice(0, 24), decoration: validDecor };
            } else {
                updated = true;
            }
        }
        if (this.save.layoutSlots.length !== 3) { updated = true; }
        this.save.layoutSlots = clean;
        return updated;
    }

    private validateExtendedEconomy(): boolean {
        let updated = false;
        if (this.save.spriteCoins === undefined) {
            this.save.spriteCoins = 0;
        } else {
            const coins = toNonNegativeInt(this.save.spriteCoins);
            if (this.save.spriteCoins !== coins) { this.save.spriteCoins = coins; updated = true; }
        }
        if (this.save.arenaCharge === undefined) {
            this.save.arenaCharge = 0;
        } else {
            const charge = Math.min(200, toNonNegativeInt(this.save.arenaCharge));
            if (this.save.arenaCharge !== charge) { this.save.arenaCharge = charge; updated = true; }
        }
        if (this.save.gymCharge === undefined) {
            this.save.gymCharge = 0;
        } else if (typeof this.save.gymCharge !== 'number' || !Number.isFinite(this.save.gymCharge) || this.save.gymCharge < 0) {
            this.save.gymCharge = 0;
            updated = true;
        } else {
            const clampedGymCharge = Math.min(100, Math.round(this.save.gymCharge * 100) / 100);
            if (this.save.gymCharge !== clampedGymCharge) { this.save.gymCharge = clampedGymCharge; updated = true; }
        }
        if (this.save.gymAutoAccept === undefined) {
            this.save.gymAutoAccept = false;
        } else if (typeof this.save.gymAutoAccept !== 'boolean') {
            this.save.gymAutoAccept = false;
            updated = true;
        }
        if (this.save.gymHistory === undefined) {
            this.save.gymHistory = [];
        } else if (!Array.isArray(this.save.gymHistory)) {
            this.save.gymHistory = [];
            updated = true;
        } else {
            const validHistory = this.save.gymHistory
                .filter(e => isPlainObject(e) && typeof e.battleId === 'string' && typeof e.opponent === 'string' && typeof e.won === 'boolean')
                .slice(0, 5);
            if (validHistory.length !== this.save.gymHistory.length) {
                this.save.gymHistory = validHistory;
                updated = true;
            }
        }
        if (this.save.goldExchange !== undefined) {
            const ge = this.save.goldExchange;
            if (!isPlainObject(ge)) {
                this.save.goldExchange = undefined;
                updated = true;
            } else {
                const date = typeof ge.date === 'string' ? ge.date : '';
                const dailyCount = Math.min(5, toNonNegativeInt(ge.dailyCount));
                const lifetimeCount = toNonNegativeInt(ge.lifetimeCount);
                if (date !== ge.date || dailyCount !== ge.dailyCount || lifetimeCount !== ge.lifetimeCount) {
                    this.save.goldExchange = { date, dailyCount, lifetimeCount };
                    updated = true;
                }
            }
        }
        if (this.save.unlockedExtendedSpecies === undefined) {
            this.save.unlockedExtendedSpecies = [];
        } else if (!Array.isArray(this.save.unlockedExtendedSpecies)) {
            this.save.unlockedExtendedSpecies = [];
            updated = true;
        } else {
            const clean = this.save.unlockedExtendedSpecies.filter((s): s is string => typeof s === 'string' && s.length > 0);
            if (clean.length !== this.save.unlockedExtendedSpecies.length) {
                this.save.unlockedExtendedSpecies = clean;
                updated = true;
            }
        }
        if (this.save.virtualFence === undefined) {
            this.save.virtualFence = null;
        } else if (this.save.virtualFence !== null) {
            const vf = this.save.virtualFence as Partial<{ x: number; y: number; w: number; h: number }>;
            const valid = typeof vf === 'object'
                && Number.isFinite(vf.x) && Number.isFinite(vf.y)
                && Number.isFinite(vf.w) && Number.isFinite(vf.h)
                && Number(vf.w) >= 32 && Number(vf.h) >= 32;
            if (!valid) {
                this.save.virtualFence = null;
                updated = true;
            } else {
                const norm = {
                    x: Math.max(0, Math.round(Number(vf.x))),
                    y: Math.max(0, Math.round(Number(vf.y))),
                    w: Math.max(32, Math.round(Number(vf.w))),
                    h: Math.max(32, Math.round(Number(vf.h))),
                };
                if (norm.x !== vf.x || norm.y !== vf.y || norm.w !== vf.w || norm.h !== vf.h) {
                    this.save.virtualFence = norm;
                    updated = true;
                }
            }
        }
        return updated;
    }

    /** Repairs a single pet's fields in place. Returns true when anything changed. */
    private validatePet(pet: Pet): boolean {
        let updated = false;

        // Migrate the misspelled Hisuian Zorua species name from old saves
        if (pet.specie === 'Zorua hisiuan') {
            pet.specie = 'Zorua Hisuian';
            updated = true;
        }

        // Initialize HP/Stamina for pets that don't have them yet,
        // and clamp to the current max (in case level changed)
        const candyFed = Math.min(MAX_CANDY_FED, toNonNegativeInt(pet.candyFed));
        if (pet.candyFed !== undefined && pet.candyFed !== candyFed) {
            pet.candyFed = candyFed;
            updated = true;
        }
        if (pet.level !== undefined) {
            const clampedLevel = Math.min(100, toNonNegativeInt(pet.level));
            if (pet.level !== clampedLevel) { pet.level = clampedLevel; updated = true; }
        }
        if (pet.xp !== undefined) {
            const clampedXp = Math.min(99, toNonNegativeInt(pet.xp));
            if (pet.xp !== clampedXp) { pet.xp = clampedXp; updated = true; }
        }
        const maxHp = getMaxHp(pet);
        const maxStamina = getMaxStamina(pet);
        if (typeof pet.hp !== 'number' || !Number.isFinite(pet.hp) || pet.hp <= 0) { pet.hp = maxHp; updated = true; }
        if (typeof pet.stamina !== 'number' || !Number.isFinite(pet.stamina) || pet.stamina <= 0) { pet.stamina = maxStamina; updated = true; }
        if (pet.hp > maxHp) { pet.hp = maxHp; updated = true; }
        if (pet.stamina > maxStamina) { pet.stamina = maxStamina; updated = true; }

        // Initialize friendship for pets that don't have it yet (neutral range 50–99)
        if (typeof pet.friendship !== 'number' || !Number.isFinite(pet.friendship)) {
            pet.friendship = 50 + Math.floor(Math.random() * 50);
            updated = true;
        }
        // Clamp friendship to [0, 255]
        if (pet.friendship < 0) { pet.friendship = 0; updated = true; }
        if (pet.friendship > 255) { pet.friendship = 255; updated = true; }

        // Validate heldItem (must be string or undefined)
        if (pet.heldItem !== undefined && typeof pet.heldItem !== 'string') {
            pet.heldItem = undefined;
            updated = true;
        }
        // Validate nature (must be a known PetNature or undefined)
        if (pet.nature !== undefined && !(PET_NATURES as readonly string[]).includes(pet.nature)) {
            pet.nature = undefined;
            updated = true;
        }
        // Validate isShiny (must be boolean or undefined)
        if (pet.isShiny !== undefined && typeof pet.isShiny !== 'boolean') {
            pet.isShiny = undefined;
            updated = true;
        }
        return updated;
    }

    /** Drops malformed decoration entries so indices stay aligned with the webview. */
    private validateDecoration(): boolean {
        let updated = false;

        if (!Array.isArray(this.save.decoration)) {
            this.save.decoration = [];
            return true;
        }
        const validDecor = this.save.decoration.filter(
            (d): d is Decoration => isPlainObject(d)
                && typeof d.category === 'string' && typeof d.name === 'string'
                && typeof d.x === 'number' && Number.isFinite(d.x)
                && typeof d.y === 'number' && Number.isFinite(d.y),
        );
        if (validDecor.length !== this.save.decoration.length) {
            this.save.decoration = validDecor;
            updated = true;
        }
        // Migrate typo'd preset names persisted by older versions
        for (const decor of this.save.decoration) {
            if (decor.category === 'DECOR_PLANTS' && DECOR_PLANTS_NAME_FIXES[decor.name]) {
                decor.name = DECOR_PLANTS_NAME_FIXES[decor.name];
                updated = true;
            }
            if (decor.note !== undefined) {
                const cleanNote = typeof decor.note === 'string' ? decor.note.trim().slice(0, 48) : '';
                if (!cleanNote) {
                    delete decor.note;
                    updated = true;
                } else if (decor.note !== cleanNote) {
                    decor.note = cleanNote;
                    updated = true;
                }
            }
        }
        return updated;
    }

    /** Drops malformed/unknown plant entries so indices stay aligned with the webview. */
    private validatePlants(): boolean {
        let updated = false;

        if (!Array.isArray(this.save.plants)) {
            this.save.plants = [];
            return true;
        }
        const validPlants = this.save.plants.filter(
            (p): p is PlantInstance => isPlainObject(p)
                && typeof p.plantId === 'string' && KNOWN_PLANT_IDS.has(p.plantId)
                && typeof p.x === 'number' && Number.isFinite(p.x)
                && typeof p.y === 'number' && Number.isFinite(p.y),
        );
        if (validPlants.length !== this.save.plants.length) {
            this.save.plants = validPlants;
            updated = true;
        }
        for (const plant of this.save.plants) {
            const maxPhase = PlantTypes.find(p => p.id === plant.plantId)!.growthHours.length - 1;
            const phase = Math.min(maxPhase, toNonNegativeInt(plant.phase));
            if (plant.phase !== phase) {
                plant.phase = phase;
                updated = true;
            }
            if (typeof plant.phaseStartTime !== 'string' || Number.isNaN(new Date(plant.phaseStartTime).getTime())) {
                plant.phaseStartTime = new Date().toISOString();
                updated = true;
            }
            if (plant.mulch !== undefined && !VALID_MULCH_IDS.has(plant.mulch)) {
                plant.mulch = undefined;
                plant.mulchAppliedAt = undefined;
                updated = true;
            }
        }
        return updated;
    }

    private validateInventory(): boolean {
        let updated = false;

        if (!isPlainObject(this.save.inventory)) {
            this.save.inventory = defaultInventory();
            return true;
        }
        // Ensure all values are non-negative numbers
        for (const key of Object.keys(this.save.inventory)) {
            const count = toNonNegativeInt(this.save.inventory[key]);
            if (this.save.inventory[key] !== count) {
                this.save.inventory[key] = count;
                updated = true;
            }
        }
        return updated;
    }

    /** Validates autoFeed, streak, and telemetry. */
    private validateMeta(): boolean {
        let updated = false;

        if (typeof this.save.autoFeed !== 'boolean') {
            this.save.autoFeed = false;
            updated = true;
        }

        // Validate streak (merge with defaults and sanitize each field - an
        // incomplete streak object would otherwise produce NaN on increment)
        if (!isPlainObject(this.save.streak)) {
            this.save.streak = defaultStreak();
            updated = true;
        } else {
            const raw = this.save.streak as Record<string, unknown>;
            const sanitized = {
                currentStreak: toNonNegativeInt(raw.currentStreak),
                lastClaimDate: typeof raw.lastClaimDate === 'string' ? raw.lastClaimDate : '',
                longestStreak: toNonNegativeInt(raw.longestStreak),
                totalRewardsClaimed: toNonNegativeInt(raw.totalRewardsClaimed),
            };
            if (sanitized.currentStreak !== raw.currentStreak
                || sanitized.lastClaimDate !== raw.lastClaimDate
                || sanitized.longestStreak !== raw.longestStreak
                || sanitized.totalRewardsClaimed !== raw.totalRewardsClaimed) {
                updated = true;
            }
            this.save.streak = sanitized;
        }

        // Validate telemetry
        if (!isPlainObject(this.save.telemetry)) {
            this.save.telemetry = defaultTelemetry();
            updated = true;
        } else {
            const raw = this.save.telemetry;
            const clean = defaultTelemetry();
            for (const key of ['candyFed', 'wildPokemonCaught', 'decorationsPlaced', 'goldEarned', 'goldSpent', 'sessionsCount'] as const) {
                clean[key] = toNonNegativeInt(raw[key]);
            }
            for (const key of ['pokemonAdded', 'pokemonEvolved'] as const) {
                clean[key] = isPlainObject(raw[key])
                    ? Object.fromEntries(Object.entries(raw[key]).map(([name, count]) => [name, toNonNegativeInt(count)])) : {};
            }
            clean.lastSessionDate = typeof raw.lastSessionDate === 'string' ? raw.lastSessionDate : '';
            if (JSON.stringify(clean) !== JSON.stringify(raw)) { updated = true; }
            this.save.telemetry = clean;
        }
        return updated;
    }

    /**
     * Validates achievement progress & calendar data. A save from an older
     * version gets progress initialized silently (seeded from telemetry so
     * long-time players get a head start); malformed data is repaired.
     */
    private validateProgress(): boolean {
        let updated = false;

        if (!isPlainObject(this.save.progress)) {
            // Older save - initialize silently and seed lifetime counters
            // from the telemetry the player may already have accumulated.
            const t = isPlainObject(this.save.telemetry) ? this.save.telemetry : undefined;
            this.save.progress = defaultProgress();
            this.save.progress.counters = {
                candyFed: toNonNegativeInt(t?.candyFed),
                wildCaught: toNonNegativeInt(t?.wildPokemonCaught),
                decorPlaced: toNonNegativeInt(t?.decorationsPlaced),
                goldEarnedTotal: toNonNegativeInt(t?.goldEarned),
                goldSpentTotal: toNonNegativeInt(t?.goldSpent),
            };
        } else {
            const p = this.save.progress as Record<string, unknown>;
            for (const field of ['counters', 'formsOwned', 'unlocked'] as const) {
                if (!isPlainObject(p[field])) {
                    p[field] = {};
                    updated = true;
                }
            }
            for (const key of Object.keys(this.save.progress.counters)) {
                const value = this.save.progress.counters[key];
                if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
                    this.save.progress.counters[key] = 0;
                    updated = true;
                }
            }
            // Unknown unlocked/formsOwned keys would inflate collection and
            // completionist metrics (hand-edited or future-version saves)
            for (const id of Object.keys(this.save.progress.unlocked)) {
                if (!KNOWN_ACHIEVEMENT_IDS.has(id) || typeof this.save.progress.unlocked[id] !== 'string') {
                    delete this.save.progress.unlocked[id];
                    updated = true;
                }
            }
            for (const form of Object.keys(this.save.progress.formsOwned)) {
                if (!KNOWN_FORM_NAMES.has(form)) {
                    delete this.save.progress.formsOwned[form];
                    updated = true;
                }
            }
        }

        if (!isPlainObject(this.save.calendar)) {
            // Older save - initialize silently
            this.save.calendar = defaultCalendar();
        } else {
            if (typeof this.save.calendar.month !== 'string') {
                this.save.calendar.month = '';
                updated = true;
            }
            if (!Array.isArray(this.save.calendar.claimedDays)) {
                this.save.calendar.claimedDays = [];
                updated = true;
            } else {
                const validDays = [...new Set(this.save.calendar.claimedDays
                    .filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 31))];
                if (validDays.length !== this.save.calendar.claimedDays.length) {
                    this.save.calendar.claimedDays = validDays;
                    updated = true;
                }
            }
        }

        return updated;
    }

    private atomicWrite(file: string, json: string): void {
        const tmpPath = `${file}.${randomUUID()}.tmp`;
        try {
            fs.writeFileSync(tmpPath, json, { encoding: 'utf8', flag: 'wx', flush: true });
            fs.renameSync(tmpPath, file);
        } finally {
            // Only our own temporary file is eligible for cleanup.
            try { fs.unlinkSync(tmpPath); } catch { /* already renamed, or write failed */ }
        }
    }

    private archiveOriginal(reason: string, json: string): void {
        const file = path.join(this.storageFolder, `save.${reason}.${Date.now()}.${randomUUID()}.json`);
        this.atomicWrite(file, json);
    }

    private reportSaveError(err: unknown): void {
        const message = err instanceof Error ? err.message : String(err);
        log('Failed to write save file:', err);
        if (message !== this.lastError) { this.onSaveError?.(message); }
        this.lastError = message;
    }

    /** Serializes writers and refuses stale or externally modified saves. */
    private writeToDisk(): boolean {
        if (this.readOnly || this.writeBlocked) { return false; }
        const lockPath = `${this.savePath}.lock`;
        const guard = new SaveLock(`${this.savePath}.guard`);
        try {
            fs.mkdirSync(this.storageFolder, { recursive: true });
            if (!guard.tryAcquire()) {
                this.scheduleSave();
                return false;
            }
            // Compatibility with the previous release's file lock. The guard
            // serializes reclaimers; never remove an alive/unknown owner's lock.
            checkLegacyLock(lockPath);
            const current = readOptional(this.savePath);
            if (current !== (this.diskSnapshot ?? null)) {
                this.writeBlocked = true;
                throw new Error('Save changed outside this window. Export your current progress if needed, then use Reload save file. The disk save was not overwritten.');
            }
            const json = JSON.stringify(this.save, null, 4);
            if (current !== null && current !== json) {
                // A corrupt original has already been archived by loadGame;
                // never rotate that corruption over a good recovery copy.
                let valid = false;
                try { parseSave(current); valid = true; } catch { /* preserve recovery copies */ }
                if (valid) {
                    if (!this.sessionBackupMade) {
                        this.atomicWrite(`${this.savePath}.session.bak`, current);
                        this.sessionBackupMade = true;
                    }
                    this.atomicWrite(`${this.savePath}.bak`, current);
                }
            }
            if (current !== json) { this.atomicWrite(this.savePath, json); }
            this.writeWalletToDisk();
            this.diskSnapshot = json;
            this.dirty = false;
            this.lastError = undefined;
            return true;
        } catch (e) {
            this.reportSaveError(e);
            return false;
        } finally {
            try { guard.release(); } catch (err) { log('Could not release save guard:', err); }
        }
    }

    /**
     * Reads the independent wpokemon-wallet.json vault if present and valid.
     * Returns null when missing or unreadable.
     */
    private readWalletFromDisk(): {
        spriteCoins: number;
        unlockedExtendedSpecies: string[];
        raidStars: number;
        defenseMedals: number;
    } | null {
        const raw = readOptional(this.walletPath);
        if (raw === null) { return null; }
        try {
            const parsed: unknown = JSON.parse(raw);
            if (!isPlainObject(parsed)) { return null; }
            const unlocked = Array.isArray(parsed.unlockedExtendedSpecies)
                ? Array.from(new Set(parsed.unlockedExtendedSpecies.filter((s): s is string => typeof s === 'string' && s.length > 0)))
                : [];
            return {
                spriteCoins: toNonNegativeInt(parsed.spriteCoins),
                unlockedExtendedSpecies: unlocked,
                raidStars: toNonNegativeInt(parsed.raidStars),
                defenseMedals: toNonNegativeInt(parsed.defenseMedals),
            };
        } catch (err) {
            log('Failed to read wpokemon-wallet.json:', err);
            return null;
        }
    }

    /**
     * Persists wPokemon-exclusive economy & unlock fields to wpokemon-wallet.json
     * so legacy imports or save.json resets never wipe Sprite Coins or purchases.
     */
    private writeWalletToDisk(): void {
        if (this.readOnly) { return; }
        const existing = this.readWalletFromDisk();
        const nextCoins = toNonNegativeInt(this.save.spriteCoins);
        const nextSpecies = Array.from(new Set(
            (this.save.unlockedExtendedSpecies ?? []).filter((s): s is string => typeof s === 'string' && s.length > 0),
        ));
        const nextRaidStars = toNonNegativeInt(this.save.raidStars);
        const nextDefenseMedals = toNonNegativeInt(this.save.defenseMedals);
        if (!existing && nextCoins === 0 && nextSpecies.length === 0 && nextRaidStars === 0 && nextDefenseMedals === 0) {
            return;
        }
        if (existing
            && existing.spriteCoins === nextCoins
            && existing.raidStars === nextRaidStars
            && existing.defenseMedals === nextDefenseMedals
            && existing.unlockedExtendedSpecies.length === nextSpecies.length
            && existing.unlockedExtendedSpecies.every((s, i) => s === nextSpecies[i])) {
            return;
        }
        const payload = {
            spriteCoins: nextCoins,
            unlockedExtendedSpecies: nextSpecies,
            raidStars: nextRaidStars,
            defenseMedals: nextDefenseMedals,
            updatedAt: new Date().toISOString(),
        };
        try {
            this.atomicWrite(this.walletPath, JSON.stringify(payload, null, 2));
        } catch (err) {
            log('Failed to write wpokemon-wallet.json:', err);
        }
    }

    /**
     * Reconciles save.json with wpokemon-wallet.json on load so replacing save.json
     * (e.g. via legacy import or backup restore) preserves Sprite Coins & purchases.
     */
    private reconcileWalletOnLoad(): boolean {
        const wallet = this.readWalletFromDisk();
        if (!wallet) {
            this.writeWalletToDisk();
            return false;
        }
        let updated = false;
        const currentCoins = toNonNegativeInt(this.save.spriteCoins);
        if (wallet.spriteCoins > currentCoins) {
            this.save.spriteCoins = wallet.spriteCoins;
            updated = true;
        }
        const currentSpecies = (this.save.unlockedExtendedSpecies ?? []).filter((s): s is string => typeof s === 'string' && s.length > 0);
        const mergedSpecies = Array.from(new Set([...wallet.unlockedExtendedSpecies, ...currentSpecies]));
        if (mergedSpecies.length !== currentSpecies.length || mergedSpecies.some((s, i) => s !== currentSpecies[i])) {
            this.save.unlockedExtendedSpecies = mergedSpecies;
            updated = true;
        }
        const currentRaidStars = toNonNegativeInt(this.save.raidStars);
        if (wallet.raidStars > currentRaidStars) {
            this.save.raidStars = wallet.raidStars;
            updated = true;
        }
        const currentDefenseMedals = toNonNegativeInt(this.save.defenseMedals);
        if (wallet.defenseMedals > currentDefenseMedals) {
            this.save.defenseMedals = wallet.defenseMedals;
            updated = true;
        }
        if (!updated) {
            this.writeWalletToDisk();
        }
        return updated;
    }

    /**
     * Writes the current save state to disk immediately. Use for critical saves
     * (shutdown, import). Returns false when the write failed.
     */
    public saveGame(): boolean {
        clearTimeout(this.saveTimer);
        this.saveTimer = undefined;
        this.dirty = true;
        return this.writeToDisk();
    }

    /** Schedules a debounced save. Multiple rapid calls coalesce into a single disk write. */
    public scheduleSave(): void {
        if (this.readOnly) { return; }
        this.dirty = true;
        if (this.saveTimer !== undefined) { return; }
        this.saveTimer = setTimeout(() => {
            this.saveTimer = undefined;
            this.writeToDisk();
        }, SaveManager.SAVE_DELAY_MS);
    }

    /** Flushes any pending debounced save to disk immediately. */
    public flushSave(): boolean {
        return this.dirty ? this.saveGame() : !this.writeBlocked;
    }

    /** Only successfully persisted, still-current data may replace the synced copy. */
    public getBackupJson(): string | undefined {
        if (this.readOnly || this.writeBlocked || this.dirty || !this.diskSnapshot) { return undefined; }
        try {
            if (readOptional(this.savePath) !== this.diskSnapshot) { return undefined; }
            return JSON.stringify(JSON.parse(this.diskSnapshot));
        } catch (err) { log('Could not read save for Settings Sync:', err); return undefined; }
    }

    /** Keep a permanent pre-import copy, and roll back memory on write failure. */
    public replaceSave(replacement: Save): boolean {
        if (this.readOnly) { return false; }
        if (!this.flushSave()) { return false; }
        try {
            if (this.diskSnapshot) { this.archiveOriginal('before-import', this.diskSnapshot); }
        } catch (err) { this.reportSaveError(err); return false; }
        const previous = this.save;
        this.save = replacement;
        try {
            this.validateSave();
            if (this.saveGame()) { return true; }
        } catch (err) { this.reportSaveError(err); }
        this.save = previous;
        this.cancelPendingSave();
        return false;
    }

    /**
     * Discards any pending debounced save WITHOUT writing. Use before
     * re-reading the file from disk (e.g. "Reload save file"), where a flush
     * would clobber external edits with stale in-memory state.
     */
    public cancelPendingSave(): void {
        clearTimeout(this.saveTimer);
        this.saveTimer = undefined;
        this.dirty = false;
    }

    public hasDiskChanged(): boolean {
        return readOptional(this.savePath) !== this.diskSnapshot;
    }

    /** Adds a pet if under the limit. Returns true on success. */
    public addPet(pet: Pet): boolean {
        if (this.save.pets.length >= this.maxPokemon) {
            return false;
        }

        this.save.pets.push(pet);
        this.scheduleSave();
        return true;
    }

    /** Removes the pet at the given index. Returns the removed pet or undefined. */
    public removePet(index: number): Pet | undefined {
        if (index < 0 || index >= this.save.pets.length) {
            return undefined;
        }

        const [removed] = this.save.pets.splice(index, 1);
        this.scheduleSave();
        return removed;
    }

    /** Updates the money balance (clamped to [0, MAX_MONEY]) and saves. */
    public updateMoney(amount: number): void {
        this.save.money = Math.min(MAX_MONEY, Math.max(0, amount));
        this.scheduleSave();
    }

    /** Updates a consumable count in the inventory and saves. */
    public updateInventory(consumableId: string, amount: number): void {
        this.save.inventory[consumableId] = Math.max(0, amount);
        // Clean up zero entries
        if (this.save.inventory[consumableId] === 0) {
            delete this.save.inventory[consumableId];
        }
        this.scheduleSave();
    }

    /** Gets the count of a specific consumable. */
    public getConsumableCount(consumableId: string): number {
        return this.save.inventory[consumableId] ?? 0;
    }

    /** Adds a decoration and saves. */
    public addDecor(decor: Decoration): void {
        this.save.decoration.push(decor);
        this.scheduleSave();
    }

    /** Moves a decoration to a new position and saves. */
    public moveDecor(index: number, x: number, y: number): void {
        const decoration = this.save.decoration[index];
        if (decoration) {
            decoration.x = x;
            decoration.y = y;
            this.scheduleSave();
        }
    }

    /** Removes the decoration at the given index and saves. */
    public removeDecor(index: number): void {
        if (index < 0 || index >= this.save.decoration.length) { return; }
        this.save.decoration.splice(index, 1);
        this.scheduleSave();
    }

    /** Adds a plant and saves. */
    public addPlant(plant: PlantInstance): void {
        this.save.plants.push(plant);
        this.scheduleSave();
    }

    /** Moves a plant to a new position and saves. */
    public movePlant(index: number, x: number, y: number): void {
        const plant = this.save.plants[index];
        if (plant) {
            plant.x = x;
            plant.y = y;
            this.scheduleSave();
        }
    }

    /** Removes the plant at the given index and saves. */
    public removePlant(index: number): void {
        if (index < 0 || index >= this.save.plants.length) { return; }
        this.save.plants.splice(index, 1);
        this.scheduleSave();
    }

    /**
     * Advances a plant's phase and resets its phase start time.
     * Pass `phaseStartTime` to preserve leftover growth time when a phase
     * boundary was crossed between ticks; defaults to now.
     */
    public updatePlantPhase(index: number, phase: number, phaseStartTime?: string): void {
        const plant = this.save.plants[index];
        if (plant) {
            plant.phase = phase;
            plant.phaseStartTime = phaseStartTime ?? new Date().toISOString();
            this.scheduleSave();
        }
    }

    /** Updates a pet's HP and/or stamina values. */
    public updatePetStats(index: number, hp: number, stamina: number): void {
        const pet = this.save.pets[index];
        if (!pet) { return; }
        pet.hp = Math.max(0, hp);
        pet.stamina = Math.max(0, stamina);
        this.scheduleSave();
    }
}
