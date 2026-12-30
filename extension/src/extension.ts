import * as vscode from 'vscode';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Pokemons, Consumables, PlantTypes, UTILITY_HELD_ITEMS, getDailyMerchantDeals, type Consumable, type PlantType } from './game-data';
import { BallTier, CapturedBall, Decoration, EPIC_LEGENDARY_SPECIES, Pet, PET_NATURES, PetItem, PlantInstance, PokemonEgg, PokemonGym, PokemonHouse, PRISMATIC_BALL_SPRITE_COIN_COST, Save, SAVE_VERSION, VALID_MULCH_IDS, normalizePet, getMaxHp, getMaxStamina, getCombatStats, getPetLevel, grantPetXp, resolveEggHatchNature, resolveEpicShinyCapture } from './models';
import { GYM_BUILD_COST, GYM_DEMOLISH_REFUND, GYM_MAX_COUNT, GYM_MAX_DEFENDERS, GYM_MAX_LEVEL, buildGymFighterTeam, getGymUpgradeCost, simulateGymChallenge, simulateGymPvpBattle, type GymPvpBattleResult } from './gym';
import { createSeededRng, resolveElementalCombat } from './elemental';
import { evaluateLocalAiFocus } from './ai-usage';
import { routeDuel, getNativeArenaInstallInfo, getNativeArenaPlatformSupport, checkNativeArenaHealth, checkNativeArenaHealthInfo, fetchCloudflareArenaVersion, ensureNativeArenaRunning, hideNativeArena, sendNativeCompanionUpdate, sendNativeBossInspect, NATIVE_ARENA_EXPECTED_VERSION } from './arena-bridge';
import { LEGACY_EXTENSION_ID, findLegacyStorageDir, migrateLegacySaveIfNeeded } from './legacy-migration';
import { encryptWpkBackup, decryptWpkBackup, recordImportedBackupId } from './wpk-vault';
import { createEmptyWeeklyMetrics, getIsoWeekKey, renderWeeklyMarkdownSummary, renderWeeklySvgCard } from './productivity-report';
import { assignExclusiveRole, BossChargeTracker, BossQualityGate, canDeployBossRaid, getWeeklyBossForDate } from './boss-raid';
import {
    applyPatronCashback,
    buyAutoHarvestPack,
    buyCosmeticAura,
    claimGoldenPrestige,
    openMysteryCapsule,
    PATRON_CASHBACK_STEP,
} from './extended-shop';
import { consumePendingMcpEvents, syncExtensionToMcpState } from './mcp-bridge';

function getUiFlags() {
    const cfg = vscode.workspace.getConfiguration('wpokemon');
    return {
        enablePetChat: cfg.get<boolean>('enablePetChat', false),
        enablePetRename: cfg.get<boolean>('enablePetRename', false),
        enableLocalSpar: cfg.get<boolean>('enableLocalSpar', false),
    };
}

function getWebviewPreferences() {
    const cfg = vscode.workspace.getConfiguration('wpokemon');
    return {
        defaultBallTier: cfg.get<string>('defaultBallTier', 'poke'),
        weather: cfg.get<string>('weather', 'auto'),
        season: cfg.get<string>('season', 'auto'),
        timeOfDayMode: cfg.get<string>('timeOfDayMode', 'auto'),
        gameSpeed: cfg.get<number>('gameSpeed', 1),
        soundSfx: cfg.get<boolean>('soundSfx', false),
        loFiBgm: cfg.get<boolean>('loFiBgm', false),
        graphicsQuality: 'eco',
        enableSparkles: cfg.get<boolean>('enableSparkles', false),
        enableAmbientCritters: cfg.get<boolean>('enableAmbientCritters', true),
        deepWorkLock: cfg.get<boolean>('deepWorkLock', true),
        followCursorMode: cfg.get<string>('followCursorMode', 'chase'),
    };
}

function getNativeArenaUrl(): string {
    return (vscode.workspace.getConfiguration('wpokemon').get<string>('nativeArenaUrl', 'http://127.0.0.1:47840') ?? '').trim();
}

function getNativeArenaDisplayOptions(): { spriteScale: number; opacity: number; arenaZone: string } {
    const cfg = vscode.workspace.getConfiguration('wpokemon');
    const stealth = cfg.get<boolean>('nativeArenaStealth', true);
    if (!stealth) {
        return {
            spriteScale: 1.0,
            opacity: 1.0,
            arenaZone: cfg.get<string>('nativeArenaZone', 'full') === 'bottom' ? 'bottom' : 'full',
        };
    }
    const rawScale = Number(cfg.get<number>('nativeArenaScale', 0.85));
    const rawOpacity = Number(cfg.get<number>('nativeArenaOpacity', 0.55));
    const zone = cfg.get<string>('nativeArenaZone', 'bottom') === 'full' ? 'full' : 'bottom';
    return {
        spriteScale: Number.isFinite(rawScale) ? Math.max(0.4, Math.min(2.0, rawScale)) : 0.85,
        opacity: Number.isFinite(rawOpacity) ? Math.max(0.14, Math.min(1.0, rawOpacity)) : 0.55,
        arenaZone: zone,
    };
}

let hideDuelStatusBarItem: vscode.StatusBarItem | undefined;
let hideDuelAutoClearTimer: ReturnType<typeof setTimeout> | undefined;

function clearActiveDuelControls(): void {
    if (hideDuelAutoClearTimer) {
        clearTimeout(hideDuelAutoClearTimer);
        hideDuelAutoClearTimer = undefined;
    }
    hideDuelStatusBarItem?.hide();
    webview?.postMessage({ type: 'duel_active_state', active: false });
}

function showActiveDuelControls(durationMs: number): void {
    if (!hideDuelStatusBarItem) {
        hideDuelStatusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 1000);
        hideDuelStatusBarItem.text = '$(eye-closed) Ocultar Duelo';
        hideDuelStatusBarItem.tooltip = 'Hide active Pokémon duel overlay / farm duel (Ctrl+Alt+H)';
        hideDuelStatusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
        hideDuelStatusBarItem.command = 'wpokemon.hideArena';
    }
    hideDuelStatusBarItem.show();
    webview?.postMessage({ type: 'duel_active_state', active: true });
    if (hideDuelAutoClearTimer) { clearTimeout(hideDuelAutoClearTimer); }
    hideDuelAutoClearTimer = setTimeout(() => {
        clearActiveDuelControls();
    }, Math.max(4000, durationMs + 1500));
}

function refreshNativeArenaStatus(): void {
    const url = getNativeArenaUrl();
    const remoteName = (vscode.env as unknown as { remoteName?: string }).remoteName;
    const support = getNativeArenaPlatformSupport(process.platform, process.arch, process.env, remoteName);
    if (!support.supported) {
        webview?.postMessage({ type: 'native_arena_status', active: false, url });
        webview?.postMessage({
            type: 'native_led_state',
            state: 'unsupported',
            tooltip: `Native Overlay unavailable (${support.reason ?? 'unsupported environment'})`,
        });
        return;
    }
    void Promise.all([
        checkNativeArenaHealthInfo(url),
        fetchCloudflareArenaVersion(),
    ]).then(([health, remoteVer]) => {
        const expected = remoteVer || NATIVE_ARENA_EXPECTED_VERSION;
        webview?.postMessage({ type: 'native_arena_status', active: health.ok, url });
        if (!health.ok) {
            webview?.postMessage({
                type: 'native_led_state',
                state: 'offline',
                tooltip: 'Native Overlay offline — click to start / install',
            });
            return;
        }
        if (health.lastOverlayError) {
            webview?.postMessage({
                type: 'native_led_state',
                state: 'outdated',
                tooltip: `Native Overlay warning: ${health.lastOverlayError} (click to repair)`,
            });
            return;
        }
        if (health.version && health.version !== expected) {
            webview?.postMessage({
                type: 'native_led_state',
                state: 'outdated',
                tooltip: `Update available (v${health.version} → v${expected}) — click to update`,
            });
            return;
        }
        webview?.postMessage({
            type: 'native_led_state',
            state: 'active',
            tooltip: `Native Overlay v${health.version ?? expected} active — click for options`,
        });
    });
}
import { CloudSyncService, getDefaultCloudIdentity, type CloudConfig, type IncomingRaid } from './cloud-sync';
import { LanP2PService, type LanIncomingRaid, type LanRaidOutcome } from './lan-p2p';
import { encodeGiftCode, decodeGiftCode, sanitizeImportedPet } from './gift-code';
import { SaveManager, DEFAULT_MAX_POKEMONS, HARD_CAP_POKEMONS, MAX_MONEY } from './save-manager';
import { WebViewProvider } from './webview-provider';
import { TelemetryService } from './telemetry';
import { EvolutionService } from './evolution';
import { DayNightCycle } from './day-night';
import { StreakService } from './streak';
import { CodingRewardsTracker, isConventionalCommitMessage, type CodingRewardsConfig, type RewardEvent } from './coding-rewards';
import { KeystrokeFlowTracker } from './flow-tracker';
import { t } from './localize';
import { isReadyForAutoHarvest } from './auto-harvest';
import { computePlantPhase } from './plant-growth';
import {
    Achievements, CALENDAR_REWARDS, type AchievementDef, type BadgeReward,
    calendarRewardForDay, computeMetrics, daysInMonth, evaluateUnlocks,
    monthKey, updateHighWaterMarks,
} from './achievements';
import { log, setLogSink } from './log';
import { WindowSession } from './window-session';
import { StudyManager } from './study-manager';
import { AntiBurnoutRestTracker, ArenaChargeTracker, GymChargeTracker, getArenaChargeThreshold, getRarityVictoryBonus, type ChargeEventType, type RarityTier } from './arena-charge';
import { QualityGatesObserver } from './quality-gates';
import { SpriteCache } from './sprite-cache';
import { registerExtendedTypes } from './elemental';
import { buildUnlockedExtrasList, executeGoldToSpriteCoinExchange, getGoldExchangeQuote, resolveExtendedUnlockOrSummon, sortExtendedCatalogByRarity, type ExtendedSpeciesEntry } from './extended-shop';

let config = vscode.workspace.getConfiguration('wpokemon');
let webview: WebViewProvider;
let saveManager: SaveManager;
let telemetry: TelemetryService;
let evolution: EvolutionService;
let streakService: StreakService;
let rewardsTracker: CodingRewardsTracker;
const flowTracker = new KeystrokeFlowTracker();
const qualityGates = new QualityGatesObserver();
const antiBurnoutTracker = new AntiBurnoutRestTracker();
let isInFlowNow = false;
let cloudSync: CloudSyncService | undefined;
let lanP2P: LanP2PService | undefined;
let extensionSecrets: vscode.SecretStorage | undefined;
let extensionGlobalState: vscode.Memento | undefined;
let cachedCloudToken = '';
const processedIncomingRaidIds = new Set<string>();
const notifiedResolvedRaidIds = new Set<string>();
let nextAutoRaidAtMs = Date.now() + (10 + Math.floor(Math.random() * 11)) * 60_000;
let unifiedTickInterval: ReturnType<typeof setInterval> | undefined;
let cloudSyncInterval: ReturnType<typeof setInterval> | undefined;
let unifiedTickCounter = 0;
let streakToastTimer: ReturnType<typeof setTimeout> | undefined;
let dailyReminderTimer: ReturnType<typeof setTimeout> | undefined;
let studyOptInTimer: ReturnType<typeof setTimeout> | undefined;
let dayNightEnabled = false;
let autoFeedEnabled = false;
let gameSession: WindowSession | undefined;
let studyManager: StudyManager | undefined;
let arenaCharge: ArenaChargeTracker | undefined;
let gymCharge: GymChargeTracker | undefined;
let gymWaitingForMatch = false;
let gymBusyUntilMs = 0;
const settledGymBattles = new Set<string>();
let spriteCache: SpriteCache | undefined;
let cachedExtensionUri: vscode.Uri | undefined;
let extendedCatalogCache: ExtendedSpeciesEntry[] | null = null;
let hadCodingActivityThisTick = false;
let ownershipRevision = 0;
let shuttingDown = false;

function canEditGame(): boolean {
    return !shuttingDown && !saveManager.readOnly && (gameSession?.isOwner ?? false);
}

function registerGameCommand(command: string, handler: () => void | Promise<void>): vscode.Disposable {
    return vscode.commands.registerCommand(command, () => {
        if (shuttingDown) { return; }
        if (!canEditGame()) {
            gameSession?.setFocused(true);
            if (!canEditGame()) {
                void vscode.window.showInformationMessage('Pokemon Pets is switching to this window. Please try again in a moment.');
                return;
            }
        }
        return handler();
    });
}

function syncAutoFeedState(): void {
    autoFeedEnabled = saveManager?.save?.autoFeed ?? false;
    void vscode.commands.executeCommand('setContext', 'wpokemon.autoFeedOn', autoFeedEnabled);
}

/** Interval between stamina drain ticks (6 minutes → 10 stamina/hour). */
const STAMINA_DRAIN_INTERVAL_MS = 6 * 60_000;
/** How much stamina drains per tick. */
const STAMINA_DRAIN_AMOUNT = 1;
/** How much HP drains per tick when stamina is 0. */
const HP_DRAIN_AMOUNT = 1;
/** Pets are auto-fed when HP or stamina falls to this fraction of max or below. */
const AUTO_FEED_THRESHOLD = 0.25;
/** Largest money change accepted from a single webview message. */
const MAX_MONEY_DELTA = 100_000;
/** Sell-back ratio for consumables. */
const CONSUMABLE_SELL_RATIO = 0.7;
/** Milliseconds growth mulch stays active. */
const GROWTH_MULCH_DURATION_MS = 3_600_000;
/** Wild-catch reward: 60–100 gold in steps of 5. */
const WILD_CATCH_BASE_GOLD = 60;
/** Friendship gained by the pet that catches the thrown ball. */
const BALL_CATCH_FRIENDSHIP = 0.5;
/** Friendship each pet gains when two pets play together. */
const PLAY_FRIENDSHIP = 1;
/** Minimum time between play-session rewards (guards against message spam). */
const PLAY_REWARD_COOLDOWN_MS = 30_000;
/** globalState key holding the Settings-Sync save backup. */
const SAVE_BACKUP_KEY = 'wpokemon.saveBackup';
/** Backups larger than this are skipped to keep Settings Sync payloads small. */
const SAVE_BACKUP_MAX_BYTES = 512 * 1024;
/** Newly summoned/loaded pets start with 50–99 friendship. */
function randomStartingFriendship(): number {
    return 50 + Math.floor(Math.random() * 50);
}
/** Upper bounds on placeable entities (protects the save and the renderer). */
const MAX_PLANTS = 500;
const MAX_DECORATIONS = 5000;
/** Highest decoration price accepted from the webview catalog. */
const MAX_DECOR_PRICE = 100_000;

/** Pre-built map for O(1) consumable lookups by ID. */
const ConsumablesMap: ReadonlyMap<string, Consumable> = new Map(Consumables.map(c => [c.id, c]));

/** Pre-built map for O(1) plant-type lookups by ID. */
const PlantTypesMap: ReadonlyMap<string, PlantType> = new Map(PlantTypes.map(p => [p.id, p]));

/** Max friendship value. */
const MAX_FRIENDSHIP = 255;

// ── Message validation helpers ──────────────────────────────────────────

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

function isValidIndex(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/** Reads a wpokemon setting, falling back to legacy pokemon-pets.<key> if wpokemon.<key> is unset. */
function readWpokemonSetting<T>(key: string, fallback: T): T {
    const inspected = config.inspect?.<T>(key);
    const hasExplicit = inspected && (
        inspected.globalValue !== undefined
        || inspected.workspaceValue !== undefined
        || inspected.workspaceFolderValue !== undefined
    );
    if (hasExplicit) {
        return config.get<T>(key, fallback);
    }
    const legacyCfg = vscode.workspace.getConfiguration?.('pokemon-pets');
    const legacyInspected = legacyCfg?.inspect?.<T>(key);
    const legacyVal = legacyInspected?.workspaceFolderValue
        ?? legacyInspected?.workspaceValue
        ?? legacyInspected?.globalValue;
    return legacyVal !== undefined ? legacyVal : config.get<T>(key, fallback);
}

/** Reads and sanitizes the maxPokemon setting (inherits legacy pokemon-pets.maxPokemon if unset). */
function readMaxPokemon(): number {
    const raw = readWpokemonSetting<number>('maxPokemon', DEFAULT_MAX_POKEMONS);
    if (!isFiniteNumber(raw)) { return DEFAULT_MAX_POKEMONS; }
    return Math.min(HARD_CAP_POKEMONS, Math.max(1, Math.floor(raw)));
}

/** Reads coding-reward settings from VS Code configuration. */
function getRewardsConfig(): CodingRewardsConfig {
    const cfg = vscode.workspace.getConfiguration('wpokemon.rewards');
    return {
        enabled: cfg.get<boolean>('enabled', true),
        saveGold: cfg.get<number>('saveGold', 0),
        savesPerFriendship: cfg.get<number>('savesPerFriendship', 10),
        saveCooldownSeconds: cfg.get<number>('saveCooldownSeconds', 120),
        commitGold: cfg.get<number>('commitGold', 0),
        pushGold: cfg.get<number>('pushGold', 0),
        pushCandy: cfg.get<number>('pushCandy', 1),
        pushFriendship: cfg.get<number>('pushFriendship', 5),
    };
}

/**
 * Increase a pet's friendship by the given amount, clamped to [0, 255].
 * Saves automatically.
 */
function addFriendship(petIndex: number, amount: number): void {
    const pet = saveManager.save.pets[petIndex];
    if (!pet) { return; }
    const effective = pet.heldItem === 'soothe_bell' ? Math.ceil(amount * 1.5) : amount;
    pet.friendship = Math.min(MAX_FRIENDSHIP, (pet.friendship ?? 0) + effective);
    saveManager.scheduleSave();
}

function grantPetXpWithItem(pet: Pet, amount: number): { leveledUp: boolean; newLevel: number } {
    const effective = pet.heldItem === 'lucky_egg' ? Math.ceil(amount * 1.5) : amount;
    return grantPetXp(pet, effective);
}

/** Adds gold through the save-manager clamp and tells the webview + telemetry. */
function grantGold(amount: number): void {
    if (amount <= 0) { return; }
    saveManager.updateMoney(saveManager.save.money + amount);
    telemetry.trackGoldEarned(amount);
    addProgress('goldEarnedTotal', amount);
    webview.postMessage({ type: 'money', value: saveManager.save.money });
}

// ── Shared candy / evolution handling ───────────────────────────────────

/**
 * Broadcasts an evolution to the webview, updates telemetry and the pokédex,
 * and optionally shows a toast.
 */
function announceEvolution(petIndex: number, newFormName: string, showToast: boolean): void {
    const pet = saveManager.save.pets[petIndex];
    if (!pet) { return; }
    const { form, sprite, spriteSize } = normalizePet(pet);
    lanP2P?.broadcastBeacon();
    void syncDesktopCompanion();
    webview.postMessage({
        type: 'evolution',
        index: petIndex,
        name: pet.name, specie: pet.specie, color: pet.color,
        form, sprite, spriteSize,
        newForm: newFormName,
    });
    telemetry.trackPokemonEvolved(pet.specie);
    noteFormOwned(newFormName);
    bumpProgress('evolutions');
    refreshPokedex();
    if (showToast) {
        vscode.window.showInformationMessage(`🎉 ${pet.name} evolved into ${newFormName}!`);
    }
}

/**
 * Feeds one candy to a pet: levels it up, grows current HP/stamina by the
 * level-up delta, and handles a resulting evolution.
 */
function applyCandyToPet(petIndex: number, showEvolutionToast: boolean): void {
    const pet = saveManager.save.pets[petIndex];
    if (!pet) { return; }

    const oldMaxHp = getMaxHp(pet);
    const oldMaxStamina = getMaxStamina(pet);
    const result = evolution.feedCandy(petIndex);
    const newMaxHp = getMaxHp(pet);
    const newMaxStamina = getMaxStamina(pet);
    const hpGain = newMaxHp - oldMaxHp;
    const staminaGain = newMaxStamina - oldMaxStamina;
    if (hpGain > 0 || staminaGain > 0) {
        saveManager.updatePetStats(
            petIndex,
            Math.min(newMaxHp, (pet.hp ?? oldMaxHp) + hpGain),
            Math.min(newMaxStamina, (pet.stamina ?? oldMaxStamina) + staminaGain),
        );
    }
    if (result.evolved && result.newForm) {
        void ensureOpponentSpriteCached(result.newForm.name);
        announceEvolution(petIndex, result.newForm.name, showEvolutionToast);
    }
    webview.postMessage({ type: 'pet_stats', value: buildPetStats() });
}

// ── Coding Activity Rewards ─────────────────────────────────────────────

/** Applies a coding-reward event: distributes gold, friendship, and optional candy. */
function applyReward(reward: RewardEvent): void {
    grantGold(reward.gold);

    for (const [idx, amount] of reward.friendship) {
        addFriendship(idx, amount);
        checkAndHandleHeldItemEvolution(idx);
    }

    if (reward.candyPetIndex >= 0 && reward.candyPetIndex < saveManager.save.pets.length) {
        // A push candy is a real candy - count it like a fed one
        telemetry.trackCandyFed();
        addProgress('candyFed');
        applyCandyToPet(reward.candyPetIndex, false);
    }

    saveManager.scheduleSave();
    evaluateAchievements();
}

type AiMilestoneState = { day: string; claimed: number; critPct: number };

function getAiCritBonusFraction(): number {
    const todayKey = new Date().toISOString().slice(0, 10);
    const st = extensionGlobalState?.get<AiMilestoneState>('wpokemon.aiMilestoneState');
    if (!st || st.day !== todayKey) { return 0; }
    const capPct = Math.max(0, Math.min(30, Number(vscode.workspace.getConfiguration('wpokemon').get<number>('aiCritBonusCapPct', 10)) || 0));
    return Math.min(capPct, Math.max(0, Number(st.critPct) || 0)) / 100;
}

function trackBoundedId(set: Set<string>, id: string, maxSize = 500): void {
    set.add(id);
    if (set.size > maxSize) {
        const oldest = set.values().next().value;
        if (oldest !== undefined) { set.delete(oldest); }
    }
}

function getExtendedCatalog(extensionUri: vscode.Uri | undefined = cachedExtensionUri): ExtendedSpeciesEntry[] {
    if (extendedCatalogCache) { return extendedCatalogCache; }
    if (!extensionUri) { return []; }
    try {
        const fsMod = require('node:fs') as typeof import('node:fs');
        const jsonPath = path.join(extensionUri.fsPath, 'media', 'extended-pokedex.json');
        if (!fsMod.existsSync(jsonPath)) { return []; }
        const parsed = JSON.parse(fsMod.readFileSync(jsonPath, 'utf8'));
        const list = sortExtendedCatalogByRarity((Array.isArray(parsed?.species) ? parsed.species : []) as ExtendedSpeciesEntry[]);
        extendedCatalogCache = list;
        EvolutionService.registerExtendedSpecies(list.map(sp => ({
            name: String(sp.name),
            forms: Array.isArray(sp.forms) ? sp.forms.map(f => ({
                name: String(f.name),
                sprite: String(f.sprite),
                spriteSize: (f.spriteSize === 48 ? 48 : 32) as 32 | 48,
                candyCost: Number(f.candyCost ?? 0),
            })) : [],
        })));
        registerExtendedTypes(list);
        return list;
    } catch {
        return [];
    }
}

function getActiveRaiderRarity(): RarityTier {
    const raider = saveManager?.save.pets.find(p => p.isRaider) ?? saveManager?.save.pets[0];
    if (!raider) { return 'base'; }
    const cat = getExtendedCatalog();
    const match = cat.find(s => s.name.toLowerCase() === raider.specie.toLowerCase());
    return match?.rarityTier ?? 'base';
}

function isActiveRaiderShiny(): boolean {
    const raider = saveManager?.save.pets.find(p => p.isRaider) ?? saveManager?.save.pets[0];
    return Boolean(raider?.isShiny);
}

function syncAmbientWeatherFromGates(): void {
    if (!webview) { return; }
    const weatherPref = vscode.workspace.getConfiguration('wpokemon').get<string>('weather', 'auto');
    if (weatherPref !== 'auto') { return; }
    const status = qualityGates.getStatus();
    webview.postMessage({ type: 'preferences', weather: status.fullGreen ? 'clear' : 'rain' });
}

function chargeBossFromQualityGate(gate: BossQualityGate, sourceLabel: string): void {
    if (!saveManager || !canEditGame()) { return; }
    const tracker = new BossChargeTracker(saveManager.save.bossCharge ?? 0);
    const delta = tracker.recordQualityGate(gate);
    if (delta <= 0) { return; }
    saveManager.save.bossCharge = tracker.getCharge();
    saveManager.scheduleSave();

    const cfg = vscode.workspace.getConfiguration('wpokemon');
    const hasPortal = saveManager.save.decoration.some(d => d.name === 'boss_portal');
    const slayers = saveManager.save.pets.filter(p => p.isBossSlayer);
    if (canDeployBossRaid(hasPortal, slayers, saveManager.save.bossCharge).ok) {
        tracker.consumeForDeployment();
        saveManager.save.bossCharge = 0;
        const trainerName = cfg.get<string>('trainerDisplayName', '') || 'Trainer';
        const baseHp = Math.max(500, Math.min(5000, Math.round(Number(cfg.get<number>('bossBaseHp', 1000)))));
        const slayerAtk = slayers.reduce((sum, p) => sum + getCombatStats(p).atk, 0);
        const dmg = Math.max(50, slayerAtk * 2);
        if (cfg.get<boolean>('bossLanSync', true) && lanP2P) {
            void lanP2P.reportLanBossDamage(dmg, trainerName, baseHp).then((boss) => {
                if (boss && boss.hp <= 0) {
                    saveManager.save.spriteCoins = (saveManager.save.spriteCoins ?? 0) + 3;
                    slayers.forEach(s => grantPetXpWithItem(s, 50));
                    saveManager.scheduleSave();
                    webview?.postMessage({ type: 'sprite_coins', value: saveManager.save.spriteCoins });
                    webview?.postMessage({ type: 'show_message', text: `🏆 Weekly Boss defeated! +3 💎 Sprite Coins & +50 XP to Slayers!` });
                }
                postBossRaidState();
            });
        } else {
            webview?.postMessage({ type: 'show_message', text: `⚡ Boss Slayer Assault deployed (${dmg} DMG)!` });
        }
    }
    postBossRaidState();
    webview?.postMessage({
        type: 'show_message',
        text: `⚡ Boss Charge +${delta}% (${sourceLabel}) → ${saveManager.save.bossCharge}%`,
    });
}

function handleGateCommandOutcome(commandLine: string, outputText: string, exitCode: number | undefined): void {
    const outcome = qualityGates.recordCommandOutcome(commandLine, outputText, exitCode);
    if (outcome.kind === 'pylint') {
        studyManager?.recordQualityGate(outcome.passed ? { pylintPassCount: 1 } : { pylintFailCount: 1 });
        if (outcome.passed) {
            chargeArenaAndMaybeDuel('wpipe_lint_pass');
            chargeBossFromQualityGate('pylint_93', 'Pylint');
        }
    } else if (outcome.kind === 'pytest') {
        if (outcome.passed && outcome.coveragePct !== undefined && outcome.coveragePct > 80) {
            studyManager?.recordQualityGate({ coveragePassCount: 1 });
            chargeArenaAndMaybeDuel('wpipe_coverage_pass');
            chargeBossFromQualityGate('docker_coverage_80', 'Pytest >80%');
        } else if (outcome.passed) {
            chargeBossFromQualityGate('tdd_green', 'Pytest Green');
        }
    } else if (outcome.kind === 'precommit') {
        studyManager?.recordQualityGate(outcome.passed ? { precommitPassCount: 1 } : { precommitFailCount: 1 });
        if (outcome.passed) {
            chargeArenaAndMaybeDuel('wpipe_precommit_pass');
            chargeBossFromQualityGate('pre_commit_pass', 'Pre-commit');
        }
    }
    syncAmbientWeatherFromGates();
}

function chargeArenaAndMaybeDuel(eventType: ChargeEventType, multiplier = 1): void {
    if (!arenaCharge || !saveManager || !canEditGame()) { return; }
    const added = arenaCharge.recordEvent(eventType, Date.now(), multiplier);
    if (added > 0) {
        saveManager.save.arenaCharge = arenaCharge.getCharge();
        if (gymCharge && getPrimaryArmedGym()) {
            const gymAdded = gymCharge.addFromArenaDelta(added, true);
            if (gymAdded > 0) {
                saveManager.save.gymCharge = gymCharge.getCharge();
                postGymChargeState();
            }
        }
        saveManager.scheduleSave();
    }
    const rarity = getActiveRaiderRarity();
    const isShiny = isActiveRaiderShiny();
    if (arenaCharge.consumeForDuel(rarity, Date.now(), isShiny)) {
        saveManager.save.arenaCharge = arenaCharge.getCharge();
        saveManager.scheduleSave();
        if (studyManager?.isBaselineMode()) {
            studyManager.recordShadowDuel();
        }
        void handleForceRaid();
    }
}

function awardVictorySpriteCoins(bonusFlat = 0, showToast = true): number {
    if (!saveManager) { return 0; }
    const bonus = getRarityVictoryBonus(getActiveRaiderRarity(), { isShiny: isActiveRaiderShiny() });
    const gained = bonus.spriteCoins + Math.max(0, bonusFlat);
    saveManager.save.spriteCoins = (saveManager.save.spriteCoins ?? 0) + gained;
    saveManager.scheduleSave();
    webview?.postMessage({ type: 'sprite_coins', value: saveManager.save.spriteCoins });
    if (showToast && gained > 0) {
        webview?.postMessage({ type: 'show_message', text: `💎 +${gained} Sprite Coin${gained > 1 ? 's' : ''}!` });
    }
    return gained;
}

function awardDefeatSpriteCoins(showToast = false): number {
    if (!saveManager) { return 0; }
    const bonus = getRarityVictoryBonus(getActiveRaiderRarity(), { isShiny: isActiveRaiderShiny() });
    const gained = bonus.defeatSpriteCoins;
    if (gained <= 0) { return 0; }
    saveManager.save.spriteCoins = (saveManager.save.spriteCoins ?? 0) + gained;
    saveManager.scheduleSave();
    webview?.postMessage({ type: 'sprite_coins', value: saveManager.save.spriteCoins });
    if (showToast) {
        webview?.postMessage({ type: 'show_message', text: `💎 +${gained} Sprite Coin${gained > 1 ? 's' : ''} (Brave Defeat)` });
    }
    return gained;
}

function sendSpriteUriOverrides(): void {
    if (!spriteCache || !webview) { return; }
    const overrides: Record<string, string> = {};
    for (const key of spriteCache.listCachedSprites()) {
        const uri = webview.getCachedSpriteUri(key);
        if (uri) { overrides[key] = uri; }
    }
    if (Object.keys(overrides).length > 0) {
        webview.postMessage({ type: 'sprite_uri_overrides', overrides });
    }
}

function checkCommitAutoDuel(): void {
    const mult = qualityGates.getStatus().fullGreen ? 1 : 0.25;
    chargeArenaAndMaybeDuel('commit', mult);
}

function evaluateAiMilestonesAndAutoDuel(): void {
    if (!canEditGame() || !extensionGlobalState) { return; }
    const aiEval = evaluateLocalAiFocus(extensionGlobalState.get<string>('wpokemon.aiFocusDay'));
    studyManager?.recordAiTokens(aiEval.estimatedTokens);
    if (aiEval.dailyCoinsReward > 0) {
        void extensionGlobalState.update('wpokemon.aiFocusDay', aiEval.todayKey);
    }
    const cfg = vscode.workspace.getConfiguration('wpokemon');
    const tokenThreshold = Number(cfg.get<number>('autoDuelAiTokensThreshold', 50000));
    if (!Number.isFinite(tokenThreshold) || tokenThreshold <= 0) { return; }
    const capPct = Math.max(0, Math.min(30, Number(cfg.get<number>('aiCritBonusCapPct', 10)) || 0));
    const prev = extensionGlobalState.get<AiMilestoneState>('wpokemon.aiMilestoneState');
    const isSameDay = prev?.day === aiEval.todayKey;
    const claimed = isSameDay ? (prev?.claimed || 0) : 0;
    const critPct = isSameDay ? (prev?.critPct || 0) : 0;
    const milestonesNow = Math.floor(aiEval.estimatedTokens / tokenThreshold);
    if (milestonesNow > claimed) {
        const gained = milestonesNow - claimed;
        const nextCritPct = Math.min(capPct, critPct + gained);
        void extensionGlobalState.update('wpokemon.aiMilestoneState', {
            day: aiEval.todayKey,
            claimed: milestonesNow,
            critPct: nextCritPct,
        } satisfies AiMilestoneState);
        void vscode.window.showInformationMessage(`🤖 AI Token Milestone (${aiEval.estimatedTokens.toLocaleString()} tok)! +${gained}% Arena Crit (total +${nextCritPct}%)!`);
        chargeArenaAndMaybeDuel('ai');
    } else if (prev && prev.day !== aiEval.todayKey) {
        void extensionGlobalState.update('wpokemon.aiMilestoneState', {
            day: aiEval.todayKey,
            claimed: 0,
            critPct: 0,
        } satisfies AiMilestoneState);
    }
}

/** Grants the git-commit reward (with Conventional Commit bonus) and shows a toast. */
function handleGitCommitDetected(commitMessage?: string): void {
    if (!canEditGame()) { return; }
    const isConv = isConventionalCommitMessage(commitMessage);
    studyManager?.recordCommit(isConv);
    bumpProgress('commits');
    cloudSync?.queueActivity({ commits: 1 });
    const cfg = getRewardsConfig();
    const reward = rewardsTracker.onGitCommit(saveManager.save.pets.length, cfg, commitMessage);
    if (reward) {
        applyReward(reward);
        vscode.window.showInformationMessage(
            isConv ? `🎉 Conventional Commit bonus! +${reward.gold} gold & +1 ♥.` : `🎉 Git commit! +${reward.gold} gold.`,
        );
    }
    checkCommitAutoDuel();
}

/** Grants a small reward when switching Git branches. */
function handleGitBranchSwitchDetected(branchName: string): void {
    if (!canEditGame()) { return; }
    const cfg = getRewardsConfig();
    const reward = rewardsTracker.onGitBranchSwitch(saveManager.save.pets.length, cfg);
    if (!reward) { return; }
    applyReward({ ...reward, gold: 0 });
    vscode.window.showInformationMessage(`🌿 Switched to branch '${branchName}'!`);
}

/** Grants the git-push reward and shows a toast naming the candy recipient. */
function handleGitPushDetected(): void {
    if (!canEditGame()) { return; }
    studyManager?.recordPush();
    chargeArenaAndMaybeDuel('push');
    const cfg = getRewardsConfig();
    const reward = rewardsTracker.onGitPush(saveManager.save.pets.length, cfg);
    if (!reward) { return; }
    // Capture the recipient's name before applying (indices are still valid here)
    const candyPetName = reward.candyPetIndex >= 0
        ? saveManager.save.pets[reward.candyPetIndex]?.name
        : undefined;
    applyReward(reward);
    bumpProgress('pushes');
    cloudSync?.queueActivity({ commits: 1 });
    const candyPart = candyPetName ? ` - ${candyPetName} got a candy!` : '!';
    vscode.window.showInformationMessage(
        `🎉 Git push! Your Pokémon earned ${cfg.pushGold}g${candyPart}`,
    );
}

/**
 * Watches the built-in Git extension for commits and pushes, tracked via the
 * ahead-count while staying on the same branch: an increase means a commit,
 * a decrease means a push (checkouts and pulls don't match either signature).
 * Repositories without an upstream have no ahead-count, so rewards start
 * once the branch is published.
 */
async function watchGitActivity(context: vscode.ExtensionContext): Promise<void> {
    const gitExtension = vscode.extensions.getExtension('vscode.git');
    if (!gitExtension) { return; }
    const exports = gitExtension.isActive ? gitExtension.exports : await gitExtension.activate();
    if (shuttingDown) { return; }
    const git = exports?.getAPI?.(1);
    if (!git) { return; }

    const watchRepository = (repo: any): void => {
        let lastAhead: number = repo.state?.HEAD?.ahead ?? 0;
        let lastBranch: string | undefined = repo.state?.HEAD?.name;
        let lastCommitHash: string | undefined = repo.state?.HEAD?.commit;

        const disposable = repo.state?.onDidChange?.(() => {
            const head = repo.state?.HEAD;
            const ahead: number = head?.ahead ?? 0;
            const branch: string | undefined = head?.name;
            const commitHash: string | undefined = head?.commit;
            const hasUpstream = Boolean(head?.upstream);
            const sameBranch = branch !== undefined && branch === lastBranch;
            const branchSwitched = lastBranch !== undefined && branch !== undefined && branch !== lastBranch;
            const pushed = sameBranch && ahead < lastAhead;
            const committedByAhead = sameBranch && ahead > lastAhead;
            const committedWithoutUpstream = sameBranch && !hasUpstream && Boolean(commitHash) && commitHash !== lastCommitHash;
            const committed = committedByAhead || committedWithoutUpstream;
            lastAhead = ahead;
            lastBranch = branch;
            lastCommitHash = commitHash;

            if (branchSwitched && branch) { handleGitBranchSwitchDetected(branch); }
            else if (pushed) { handleGitPushDetected(); }
            else if (committed) {
                if (commitHash && typeof repo.getCommit === 'function') {
                    Promise.resolve(repo.getCommit(commitHash))
                        .then((c: any) => handleGitCommitDetected(c?.message))
                        .catch(() => handleGitCommitDetected());
                } else {
                    handleGitCommitDetected();
                }
            }
        });
        if (disposable) { context.subscriptions.push(disposable); }
    };

    for (const repo of git.repositories) { watchRepository(repo); }
    const openDisposable = git.onDidOpenRepository?.(watchRepository);
    if (openDisposable) { context.subscriptions.push(openDisposable); }
}

// ── Game Initialization ─────────────────────────────────────────────────

function initGame(): void {
    sendSpriteUriOverrides();
    webview.postMessage({ type: 'session_state', readOnly: !canEditGame() });
    webview.postMessage({ type: 'background', value: readWpokemonSetting('background', 'Pokemon_grass') });
    webview.postMessage({ type: 'scale', value: readWpokemonSetting('scale', 'default') });
    webview.postMessage({ type: 'menu_scale', value: readWpokemonSetting('menuScale', 'default') });
    webview.postMessage({ type: 'filter', value: readWpokemonSetting('filter', 'none') });
    webview.postMessage({ type: 'wild_pokemons', value: readWpokemonSetting('wild', true) });
    // The extension owns the item catalog - the webview merges prices/names so
    // both sides can never disagree about what an item costs.
    webview.postMessage({
        type: 'catalog',
        consumables: Consumables.map(c => ({ id: c.id, name: c.name, price: c.price, category: c.category })),
        plants: PlantTypes.map(p => ({ id: p.id, name: p.name, price: p.price, harvestType: p.harvestType, growthHours: p.growthHours })),
    });
    webview.postMessage({ type: 'money', value: saveManager.save.money });
    webview.postMessage({ type: 'inventory', value: saveManager.save.inventory });
    webview.postMessage({ type: 'virtual_fence', fence: saveManager.save.virtualFence ?? null });

    // Send day/night tint
    if (config.get<boolean>('dayNightCycle', true)) {
        sendDayNightTint();
    }

    for (const pet of saveManager.save.pets) {
        loadPet(pet);
    }

    for (const decor of saveManager.save.decoration) {
        loadDecor(decor);
    }

    for (let i = 0; i < saveManager.save.plants.length; i++) {
        loadPlant(saveManager.save.plants[i], i);
    }

    webview.postMessage({ type: 'captured_balls', value: saveManager.save.capturedBalls });
    webview.postMessage({ type: 'stored_balls', value: saveManager.save.storedBalls });
    webview.postMessage({ type: 'houses', value: saveManager.save.houses });
    webview.postMessage({ type: 'gyms', value: saveManager.save.gyms });
    webview.postMessage({ type: 'eggs', value: readWpokemonSetting('enableEggs', false) ? saveManager.save.eggs : [] });
    webview.postMessage({ type: 'sprite_coins', value: saveManager.save.spriteCoins ?? 0 });
    webview.postMessage({ type: 'prismatic_balls', value: saveManager.save.prismaticBalls ?? 0 });
    postGymChargeState();
    postBossRaidState();
    syncFromMcpBridge();
    lanP2P?.broadcastBeacon();
    void syncDesktopCompanion();

    webview.postMessage({ type: 'init', uiFlags: getUiFlags(), preferences: getWebviewPreferences() });
    refreshNativeArenaStatus();
}

function loadPet(pet: Pet): void {
    const { form, sprite, spriteSize } = normalizePet(pet);
    let isLeader = Boolean(pet.isRaider);
    if (isLeader) {
        const firstIdx = saveManager.save.pets.findIndex(p => p.isRaider);
        const selfIdx = saveManager.save.pets.indexOf(pet);
        if (firstIdx >= 0 && selfIdx >= 0 && firstIdx !== selfIdx) {
            pet.isRaider = false;
            isLeader = false;
        }
    }

    webview.postMessage({
        type: 'spawn_pet',
        name: pet.name,
        specie: pet.specie,
        color: pet.color,
        form,
        sprite,
        spriteSize,
        nature: pet.nature,
        isShiny: pet.isShiny,
        isRaider: isLeader,
        isBossSlayer: Boolean(pet.isBossSlayer),
    });
}

function loadDecor(decor: Decoration): void {
    webview.postMessage({
        type: 'spawn_decor',
        x: decor.x,
        y: decor.y,
        category: decor.category,
        name: decor.name,
        note: decor.note,
    });
}

function loadPlant(plant: PlantInstance, index: number): void {
    const plantType = PlantTypesMap.get(plant.plantId);
    // Unknown plant ids are dropped during loadGame validation, so indices
    // here always line up 1:1 with the webview's plant list.
    if (!plantType) { return; }
    // Calculate current visual phase based on elapsed time
    const phase = getPlantPhase(plant, plantType);
    webview.postMessage({
        type: 'spawn_plant',
        index,
        x: plant.x,
        y: plant.y,
        plantId: plant.plantId,
        name: plantType.name,
        phase,
        size: plantType.size,
        spriteOffset: plantType.spriteOffset,
        phaseStep: plantType.phaseStep,
        mulch: plant.mulch ?? null,
    });
}

/** Returns true if a plant is within 40px of any placed Greenhouse Pot. */
function isPlantNearGreenhouse(plant: PlantInstance): boolean {
    return saveManager.save.decoration.some(d =>
        d.name === 'Greenhouse Pot' && Math.hypot(d.x - plant.x, d.y - plant.y) <= 40,
    );
}

let currentTimeScale = 1;

function getNightHours(): { nightStartHour: number; nightEndHour: number } {
    const cfg = vscode.workspace.getConfiguration('wpokemon');
    const start = cfg.get<number>('nightStartHour', 20);
    const end = cfg.get<number>('nightEndHour', 6);
    return {
        nightStartHour: Number.isFinite(start) ? Math.max(0, Math.min(23, Math.floor(start))) : 20,
        nightEndHour: Number.isFinite(end) ? Math.max(0, Math.min(23, Math.floor(end))) : 6,
    };
}

/** Calculates a plant's current visual phase (0–maxPhase) based on elapsed time. */
function getPlantPhase(plant: PlantInstance, plantType: PlantType): number {
    return computePlantPhase(plant, plantType, Date.now(), isPlantNearGreenhouse(plant), currentTimeScale).phase;
}

/** Advances all plants to their correct phase and notifies the webview. */
function tickPlants(): void {
    const plants = saveManager.save.plants;
    if (plants.length === 0) { return; }
    // Process in reverse so removals don't shift indices
    for (let i = plants.length - 1; i >= 0; i--) {
        const plant = plants[i];
        const plantType = PlantTypesMap.get(plant.plantId);
        if (!plantType) { continue; }
        const { phase, phaseStartTime } = computePlantPhase(plant, plantType, Date.now(), isPlantNearGreenhouse(plant), currentTimeScale);
        if (phase !== plant.phase) {
            saveManager.updatePlantPhase(i, phase, phaseStartTime);
            webview.postMessage({ type: 'update_plant', index: i, phase });
        }
        // Expire growth_mulch after 1 hour
        if (plant.mulch === 'growth_mulch' && plant.mulchAppliedAt) {
            const mulchElapsed = Date.now() - new Date(plant.mulchAppliedAt).getTime();
            if (mulchElapsed >= GROWTH_MULCH_DURATION_MS) {
                plant.mulch = undefined;
                plant.mulchAppliedAt = undefined;
                saveManager.scheduleSave();
                webview.postMessage({ type: 'clear_mulch', index: i });
            }
        }
        // Auto Feed also auto-harvests plants after a five-minute manual-harvest window.
        if (autoFeedEnabled && isReadyForAutoHarvest(plant, plantType.growthHours.length - 1)) {
            harvestPlant(i);
        }
    }
}

/** Harvests a ripe plant. Returns false when the index is invalid or the plant is not ready. */
function harvestPlant(harvestIndex: number): boolean {
    const plant = saveManager.save.plants[harvestIndex];
    if (!plant) { return false; }
    const plantType = PlantTypesMap.get(plant.plantId);
    if (!plantType) { return false; }
    const phase = getPlantPhase(plant, plantType);
    const maxPhase = plantType.growthHours.length - 1;
    if (phase < maxPhase) { return false; }

    let fruits = plantType.minFruits + Math.floor(Math.random() * (plantType.maxFruits - plantType.minFruits + 1));
    if (plant.mulch === 'damp_mulch') { fruits += 1; }
    const prevCount = saveManager.getConsumableCount(plantType.producesId);
    saveManager.updateInventory(plantType.producesId, prevCount + fruits);
    const produceName = ConsumablesMap.get(plantType.producesId)?.name ?? plantType.producesId;

    // Consume damp mulch BEFORE any removal - clearing it afterwards would
    // target whatever plant shifted into this index.
    if (plant.mulch === 'damp_mulch') {
        plant.mulch = undefined;
        plant.mulchAppliedAt = undefined;
        saveManager.scheduleSave();
        webview.postMessage({ type: 'clear_mulch', index: harvestIndex });
    }

    if (plantType.harvestType === 'single') {
        if (plant.mulch === 'gooey_mulch') {
            plant.mulch = undefined;
            plant.mulchAppliedAt = undefined;
            saveManager.updatePlantPhase(harvestIndex, 2);
            webview.postMessage({ type: 'update_plant', index: harvestIndex, phase: 2 });
            webview.postMessage({ type: 'clear_mulch', index: harvestIndex });
        } else {
            saveManager.removePlant(harvestIndex);
            webview.postMessage({ type: 'destroy_plant', index: harvestIndex });
        }
    } else {
        saveManager.updatePlantPhase(harvestIndex, 2);
        webview.postMessage({ type: 'update_plant', index: harvestIndex, phase: 2 });
    }

    webview.postMessage({ type: 'inventory', value: saveManager.save.inventory });
    webview.postMessage({ type: 'harvest_result', name: produceName, count: fruits });
    bumpProgress('berriesHarvested', fruits);
    return true;
}

// ── Day/Night Cycle ─────────────────────────────────────────────────────

function sendDayNightTint(): void {
    const { nightStartHour, nightEndHour } = getNightHours();
    const timeOfDay = DayNightCycle.getTimeOfDay(new Date(), nightStartHour, nightEndHour);
    const opacity = DayNightCycle.getOverlayOpacity(timeOfDay);
    webview.postMessage({ type: 'day_night', timeOfDay, opacity });
}

function startDayNightTimer(): void {
    dayNightEnabled = true;
    ensureUnifiedTick();
}

function stopDayNightTimer(): void {
    dayNightEnabled = false;
}

// ── Stamina / HP Drain ──────────────────────────────────────────────────

function drainStamina(): void {
    const pets = saveManager.save.pets;
    if (pets.length === 0) { return; }

    // Drain stamina; when stamina is empty, drain HP
    for (let i = 0; i < pets.length; i++) {
        const pet = pets[i];
        const maxHp = getMaxHp(pet);
        const maxStamina = getMaxStamina(pet);
        let hp = Math.min(pet.hp ?? maxHp, maxHp);
        let stamina = Math.min(pet.stamina ?? maxStamina, maxStamina);

        stamina = Math.max(0, stamina - STAMINA_DRAIN_AMOUNT);
        if (stamina <= 0) {
            hp = Math.max(0, hp - HP_DRAIN_AMOUNT);
        }

        saveManager.updatePetStats(i, hp, stamina);
    }

    // Auto-feed BEFORE the death check so a stocked backpack can save a pet
    // that just hit 0 HP.
    if (autoFeedEnabled) { autoFeedPets(); }

    // Remove pets still at 0 HP (reverse so splices don't shift indices)
    for (let i = pets.length - 1; i >= 0; i--) {
        if ((pets[i].hp ?? 1) > 0) { continue; }
        const petName = pets[i].name ?? 'A Pokémon';
        saveManager.removePet(i);
        webview.postMessage({ type: 'remove_pet', index: i });
        vscode.window.showWarningMessage(`💔 ${petName} fainted from exhaustion and left...`);
    }

    // Broadcast updated stats once (after auto-feed, so we include any heals)
    webview.postMessage({ type: 'pet_stats', value: buildPetStats() });
}

/** Auto-feeds pets at ≤25% HP or stamina using cheapest available food, then potions. */
function autoFeedPets(): void {
    const pets = saveManager.save.pets;
    if (pets.length === 0) { return; }

    // Build sorted list of food/potion consumables the player owns, cheapest first
    const healItems = Consumables
        .filter(c => (c.category === 'food' || c.category === 'potion') && saveManager.getConsumableCount(c.id) > 0)
        .sort((a, b) => ((a.restoreHp ?? 0) + (a.restoreStamina ?? 0)) - ((b.restoreHp ?? 0) + (b.restoreStamina ?? 0)));

    if (healItems.length === 0) { return; }

    let inventoryChanged = false;

    for (let i = 0; i < pets.length; i++) {
        const pet = pets[i];
        const maxHp = getMaxHp(pet);
        const maxStamina = getMaxStamina(pet);
        const hp = pet.hp ?? maxHp;
        const stamina = pet.stamina ?? maxStamina;
        const hpPct = maxHp > 0 ? hp / maxHp : 1;
        const staPct = maxStamina > 0 ? stamina / maxStamina : 1;

        if (hpPct > AUTO_FEED_THRESHOLD && staPct > AUTO_FEED_THRESHOLD) { continue; }

        // Try each available consumable (cheapest first)
        for (const consumable of healItems) {
            const count = saveManager.getConsumableCount(consumable.id);
            if (count <= 0) { continue; }

            const canHealHp = (consumable.restoreHp ?? 0) > 0 && hp < maxHp;
            const canHealSta = (consumable.restoreStamina ?? 0) > 0 && stamina < maxStamina;
            if (!canHealHp && !canHealSta) { continue; }

            // Use it
            saveManager.updateInventory(consumable.id, count - 1);
            const newHp = Math.min(maxHp, hp + (consumable.restoreHp ?? 0));
            const newStamina = Math.min(maxStamina, stamina + (consumable.restoreStamina ?? 0));
            saveManager.updatePetStats(i, newHp, newStamina);
            inventoryChanged = true;

            // Auto-feed also grants friendship
            if (consumable.friendshipGain) {
                addFriendship(i, consumable.friendshipGain);
            }

            break; // one item per pet per tick
        }
    }

    if (inventoryChanged) {
        webview.postMessage({ type: 'inventory', value: saveManager.save.inventory });
        // pet_stats is sent by drainStamina after autoFeedPets returns
    }
}

/** Builds an array of { hp, stamina, maxHp, maxStamina } for each pet. */
function buildPetStats(): { hp: number; stamina: number; maxHp: number; maxStamina: number }[] {
    return saveManager.save.pets.map(p => ({
        hp: p.hp ?? getMaxHp(p),
        stamina: p.stamina ?? getMaxStamina(p),
        maxHp: getMaxHp(p),
        maxStamina: getMaxStamina(p),
    }));
}

/** Builds a pokédex payload entry with level, XP, and combat stats. */
function buildPokedexEntry(p: Pet) {
    const stats = getCombatStats(p);
    const cat = getExtendedCatalog();
    const rarity: RarityTier = cat.find(s => s.name.toLowerCase() === p.specie.toLowerCase())?.rarityTier ?? 'base';
    const isShiny = Boolean(p.isShiny);
    const bonus = getRarityVictoryBonus(rarity, { isShiny, rng: () => 0.99 });
    const powerPct = Math.round((bonus.arenaPowerMultiplier - 1) * 100);
    const tierTag = rarity === 'legendary' && isShiny
        ? '👑 EPIC SHINY'
        : `${isShiny ? '✨ SHINY ' : ''}${rarity.toUpperCase()}`;
    const arenaBonusSummary = `${tierTag} · +${powerPct}% Arena · +${bonus.spriteCoins} 💎`;
    return {
        name: p.name, specie: p.specie, sprite: p.sprite, spriteSize: p.spriteSize,
        candyFed: p.candyFed ?? 0, friendship: p.friendship ?? 0,
        level: stats.level, xp: stats.xp, xpToNext: stats.xpToNext,
        atk: stats.atk, def: stats.def, spd: stats.spd,
        hp: p.hp ?? getMaxHp(p), stamina: p.stamina ?? getMaxStamina(p),
        maxHp: getMaxHp(p), maxStamina: getMaxStamina(p),
        heldItem: p.heldItem,
        nature: p.nature,
        isShiny: p.isShiny,
        arenaBonusSummary,
        evolutionHint: evolution.getEvolutionHint(p),
    };
}

/** Sends fresh pokédex data to the webview. */
function refreshPokedex(): void {
    webview.postMessage({ type: 'pokedex', value: saveManager.save.pets.map(buildPokedexEntry) });
}

/**
 * Checks held-item evolution for a pet and handles the result
 * (evolution animation, messages, etc.). Called after friendship changes.
 */
function checkAndHandleHeldItemEvolution(petIndex: number): void {
    const result = evolution.checkHeldItemEvolution(petIndex);
    if (result.evolved && result.newForm) {
        // Held-item evolutions consume the held stone
        addProgress('stoneEvolutions');
        announceEvolution(petIndex, result.newForm.name, true);
    }
}

// ── Settings Sync save backup ───────────────────────────────────────────

let extContext: vscode.ExtensionContext | undefined;
let lastBackupJson: string | undefined;
let backupPromise: Promise<void> = Promise.resolve();

/**
 * Mirrors the save into globalState (synced across machines via Settings
 * Sync) so pets follow the user to new installs. Skips when unchanged,
 * disabled, or oversized.
 */
function syncSaveBackup(): Promise<void> {
    // Serialize updates so shutdown waits for older requests as well, and an
    // earlier asynchronous backup cannot complete after the final snapshot.
    backupPromise = backupPromise.then(writeSyncedBackup).catch(err => {
        log('Failed to prepare Settings Sync backup:', err);
    });
    return backupPromise;
}

async function writeSyncedBackup(): Promise<void> {
    if (!extContext) { return; }
    if (!config.get<boolean>('syncSaveBackup', true)) { return; }
    if (!saveManager.flushSave()) { return; }
    const json = saveManager.getBackupJson();
    if (!json || json === lastBackupJson) { return; }
    const bytes = Buffer.byteLength(json, 'utf8');
    if (bytes > SAVE_BACKUP_MAX_BYTES) {
        log(`Skipping Settings Sync backup - save too large (${bytes} bytes)`);
        return;
    }
    try {
        await extContext.globalState.update(SAVE_BACKUP_KEY, json);
        lastBackupJson = json;
    } catch (err) {
        log('Failed to write Settings Sync backup:', err);
    }
}

// ── Achievements & badges ───────────────────────────────────────────────

/** Bumps a lifetime progress counter (no achievement check - see bumpProgress). */
function addProgress(counter: string, amount = 1): void {
    if (amount <= 0) { return; }
    const counters = saveManager.save.progress.counters;
    counters[counter] = (counters[counter] ?? 0) + amount;
    saveManager.scheduleSave();
}

/** Records that a form has been owned at some point (for collection badges). */
function noteFormOwned(formName: string | undefined): void {
    if (typeof formName !== 'string' || formName.length === 0) { return; }
    saveManager.save.progress.formsOwned[formName.toLowerCase()] = 1;
    saveManager.scheduleSave();
}

/** Builds a short human-readable reward description ("+100g, 1× Potion"). */
function describeReward(reward: BadgeReward): string {
    const parts: string[] = [];
    if (reward.gold) { parts.push(`+${reward.gold}g`); }
    for (const [itemId, count] of Object.entries(reward.items ?? {})) {
        parts.push(`${count}× ${ConsumablesMap.get(itemId)?.name ?? itemId}`);
    }
    return parts.join(', ');
}

/** Grants a badge/calendar reward (gold + items) and notifies the webview. */
function grantBadgeReward(reward: BadgeReward): void {
    if (reward.gold) {
        saveManager.updateMoney(saveManager.save.money + reward.gold);
        telemetry.trackGoldEarned(reward.gold);
        addProgress('goldEarnedTotal', reward.gold);
        webview.postMessage({ type: 'money', value: saveManager.save.money });
    }
    if (reward.items) {
        for (const [itemId, count] of Object.entries(reward.items)) {
            if (!ConsumablesMap.has(itemId) || count <= 0) { continue; }
            saveManager.updateInventory(itemId, saveManager.getConsumableCount(itemId) + count);
        }
        webview.postMessage({ type: 'inventory', value: saveManager.save.inventory });
    }
}

/**
 * Checks all achievements against current progress, unlocking and rewarding
 * any that are newly complete. Cheap enough to call after any game event.
 */
function evaluateAchievements(): void {
    updateHighWaterMarks(saveManager.save);
    // High-water marks / formsOwned back-fill are lifetime records - persist
    // them even when nothing unlocks
    saveManager.scheduleSave();

    // Grant-then-recheck so badge reward gold can chain-unlock gold badges
    const newly: AchievementDef[] = [];
    for (let pass = 0; pass < 4; pass++) {
        const unlocked = evaluateUnlocks(saveManager.save);
        if (unlocked.length === 0) { break; }
        for (const def of unlocked) {
            grantBadgeReward(def.reward);
        }
        newly.push(...unlocked);
    }
    if (newly.length === 0) { return; }
    saveManager.scheduleSave();

    // One toast per badge is fine normally; a migration catch-up (existing
    // players unlocking many at once) gets a single summary instead.
    if (newly.length <= 3) {
        for (const def of newly) {
            const rewardText = describeReward(def.reward);
            vscode.window.showInformationMessage(
                `🏅 Badge earned: ${def.name} - ${def.title}!${rewardText ? ` ${rewardText}` : ''}`,
            );
        }
    } else {
        vscode.window.showInformationMessage(
            `🏅 You earned ${newly.length} badges! Open Badges in the Actions menu to see them.`,
        );
    }

    postBadgesData();
}

/** Bumps a counter and immediately checks achievements. */
function bumpProgress(counter: string, amount = 1): void {
    addProgress(counter, amount);
    evaluateAchievements();
}

// ── Daily reward calendar ───────────────────────────────────────────────

/** Rolls the calendar over to the current month when needed. */
function ensureCalendarMonth(): void {
    const key = monthKey();
    const calendar = saveManager.save.calendar;
    if (calendar.month === key) { return; }
    calendar.month = key;
    calendar.claimedDays = [];
    saveManager.scheduleSave();
}

/** Builds the payload the webview's Badges menu renders from. */
function buildBadgesPayload(): unknown {
    ensureCalendarMonth();
    const save = saveManager.save;
    updateHighWaterMarks(save);
    saveManager.scheduleSave(); // persist high-water/formsOwned back-fill
    const metrics = computeMetrics(save);
    const now = new Date();
    const totalDays = daysInMonth(now);

    return {
        achievements: Achievements.map(def => ({
            id: def.id,
            name: def.name,
            title: def.title,
            description: def.description,
            col: def.col,
            row: def.row,
            target: def.target,
            current: Math.min(metrics[def.metric] ?? 0, def.target),
            unlocked: Boolean(save.progress.unlocked[def.id]),
            unlockedAt: save.progress.unlocked[def.id],
            rewardText: describeReward(def.reward),
        })),
        calendar: {
            month: save.calendar.month,
            today: now.getDate(),
            daysInMonth: totalDays,
            claimedDays: save.calendar.claimedDays,
            rewards: CALENDAR_REWARDS.slice(0, totalDays).map(reward => ({
                gold: reward.gold ?? 0,
                hasItems: Object.keys(reward.items ?? {}).length > 0,
                text: describeReward(reward),
            })),
        },
    };
}

function postBadgesData(): void {
    webview.postMessage({ type: 'badges_data', value: buildBadgesPayload() });
}

function handleRequestBadges(): void {
    postBadgesData();
}

function handleRequestTrainerCard(): void {
    const s = saveManager.save;
    const badgesUnlocked = Object.keys(s.progress?.unlocked ?? {}).length;
    const rank = badgesUnlocked >= 12 ? 'Pokémon Champion'
        : badgesUnlocked >= 7 ? 'Garden Master'
        : badgesUnlocked >= 3 ? 'Ace Coder'
        : 'Novice Trainer';
    const counters = s.progress?.counters ?? {};
    webview.postMessage({
        type: 'trainer_card',
        card: {
            rank,
            petsCount: s.pets.length,
            storedCount: s.storedBalls.length,
            housesCount: s.houses.length,
            badgesUnlocked,
            streakDays: s.streak?.currentStreak ?? 0,
            saves: counters.saves ?? 0,
            commits: counters.commits ?? 0,
            pushes: counters.pushes ?? 0,
            goldEarned: counters.goldEarnedTotal ?? s.telemetry?.goldEarned ?? 0,
            sessions: s.telemetry?.sessionsCount ?? 0,
        },
    });
}

function handleClaimCalendarDay(message: any): void {
    ensureCalendarMonth();
    const today = new Date().getDate();
    if (!isValidIndex(message.day)) { return; }
    if (message.day !== today) {
        // Stale view (e.g. left open across midnight) - re-sync it
        webview.postMessage({ type: 'show_message', text: "Only today's reward can be claimed!" });
        postBadgesData();
        return;
    }
    const calendar = saveManager.save.calendar;
    if (calendar.claimedDays.includes(today)) {
        postBadgesData();
        return;
    }

    calendar.claimedDays.push(today);
    const reward = calendarRewardForDay(today);
    grantBadgeReward(reward);
    addProgress('calendarDaysClaimed');
    if (calendar.claimedDays.length === daysInMonth()) {
        addProgress('calendarFullMonths');
    }
    saveManager.scheduleSave();
    evaluateAchievements();
    postBadgesData();
    webview.postMessage({ type: 'show_message', text: `Day ${today} reward claimed! ${describeReward(reward)}` });
}

// ── Unified Tick (single 60s interval for all periodic tasks) ───────────

/** How many unified ticks between stamina drains (6 × 60s = 360s). */
const STAMINA_DRAIN_TICKS = STAMINA_DRAIN_INTERVAL_MS / 60_000;

/** Ensures the single unified interval is running. */
function ensureUnifiedTick(): void {
    if (unifiedTickInterval !== undefined) { return; }
    unifiedTickCounter = 0;
    unifiedTickInterval = setInterval(() => {
        if (!canEditGame()) { return; }
        unifiedTickCounter++;

        // Day/night update (every tick = 60s)
        if (dayNightEnabled) { sendDayNightTint(); }

        // Plant growth check (every tick = 60s)
        tickPlants();

        // Stamina drain (every STAMINA_DRAIN_TICKS ticks)
        if (unifiedTickCounter % STAMINA_DRAIN_TICKS === 0) {
            drainStamina();
        }

        // Night house rest buff: recover stamina & grant Well-Rested bonus
        const { nightStartHour, nightEndHour } = getNightHours();
        if (DayNightCycle.getTimeOfDay(new Date(), nightStartHour, nightEndHour) === 'night' && saveManager.save.houses.length > 0) {
            const restedUntil = Date.now() + 8 * 3600_000;
            for (const pet of saveManager.save.pets) {
                const maxStam = getMaxStamina(pet);
                pet.stamina = Math.min(maxStam, (pet.stamina ?? maxStam) + 4);
                pet.restedUntilMs = restedUntil;
            }
            saveManager.scheduleSave();
        }

        // Keystroke Flow Mode evaluation
        const flow = flowTracker.evaluateWindow();
        isInFlowNow = flow.inFlow;
        if (antiBurnoutTracker.evaluate(flow.inFlow)) {
            const restedUntil = Date.now() + 8 * 3600_000;
            for (const pet of saveManager.save.pets) {
                pet.restedUntilMs = restedUntil;
            }
            saveManager.scheduleSave();
        }
        studyManager?.recordTick(
            flow.inFlow,
            hadCodingActivityThisTick,
            webview.isWebviewVisible() ? 60 : 0,
        );
        hadCodingActivityThisTick = false;

        // Keep El Sendero friend/leader state synchronized with latest LAN peers
        void syncDesktopCompanion();

        const focusPet = saveManager.save.pets.find(p => p.isRaider) ?? saveManager.save.pets[0];
        if (flow.inFlow && focusPet) {
            grantPetXp(focusPet, flow.bonusXp);
            saveManager.scheduleSave();
            nextAutoRaidAtMs = Math.max(Date.now(), nextAutoRaidAtMs - 30_000);
            chargeArenaAndMaybeDuel('flow');
        }
        const showHud = vscode.workspace.getConfiguration('wpokemon').get<boolean>('showFlowXpBar', true);
        webview.postMessage({
            type: 'flow_state',
            active: flow.inFlow,
            velocity: flow.velocity,
            showHud,
            petName: focusPet?.name ?? '',
            level: focusPet ? getPetLevel(focusPet) : 1,
            xp: focusPet ? Math.max(0, Math.floor(focusPet.xp ?? 0)) : 0,
        });

        // Gym passive training & periodic NPC challenger defense
        tickGyms();
        // Conservative Cloud Team Sync (focused window only, ETag cached)
        void syncCloudTick();

        // Flush controlled study metrics every 15 ticks (~15 min)
        if (unifiedTickCounter % 15 === 0 && studyManager?.isParticipating()) {
            void studyManager.flushDelta().then(async res => {
                if (!res) { return; }
                if (res.justSwitched) {
                    void vscode.window.showInformationMessage(
                        `🔬 wPokemon Study Phase 2 started! Your garden and arena remain fully active.`,
                    );
                } else if (res.justCompleted) {
                    saveManager.updateMoney(saveManager.save.money + 1000);
                    webview.postMessage({ type: 'money', value: saveManager.save.money });
                    void vscode.window.showInformationMessage(
                        '🎉 wPokemon 1-month Study completed! Thank you for participating — +1,000$ Researcher bonus added!',
                    );
                }
            });
        }

        // Calendar month rollover + achievement catch-all check
        ensureCalendarMonth();
        evaluateAchievements();

        // Mirror the save into Settings Sync (no-op when unchanged)
        syncSaveBackup();

        // Silent automatic delta Cloud Save to D1 every 10 minutes (0 writes if unchanged)
        if (unifiedTickCounter % 10 === 0 && cloudSync?.isConfigured()) {
            void cloudSync.uploadCloudSave(JSON.stringify(saveManager.save));
        }
    }, 60_000);

    if (cloudSyncInterval === undefined) {
        cloudSyncInterval = setInterval(() => {
            if (!canEditGame() || !cloudSync?.isConfigured()) { return; }
            if (vscode.window?.state?.focused || webview.isWebviewVisible()) {
                void syncCloudTick(false);
            }
        }, 15_000);
    }
}

function stopUnifiedTick(): void {
    if (unifiedTickInterval !== undefined) {
        clearInterval(unifiedTickInterval);
        unifiedTickInterval = undefined;
    }
    if (cloudSyncInterval !== undefined) {
        clearInterval(cloudSyncInterval);
        cloudSyncInterval = undefined;
    }
}

// ── Webview Message Handlers ────────────────────────────────────────────

/**
 * Applies a relative money change requested by the webview (selling
 * decorations, etc.). The extension owns the balance: deltas are clamped and
 * the authoritative total is echoed back, so overlapping rewards can never
 * be clobbered by a stale absolute value.
 */
function handleMoneyDelta(message: any): void {
    const delta = message.value;
    if (!isFiniteNumber(delta) || delta === 0) { return; }
    const clamped = Math.max(-MAX_MONEY_DELTA, Math.min(MAX_MONEY_DELTA, delta));
    saveManager.updateMoney(saveManager.save.money + clamped);
    if (clamped > 0) { telemetry.trackGoldEarned(clamped); addProgress('goldEarnedTotal', clamped); }
    else { telemetry.trackGoldSpent(-clamped); addProgress('goldSpentTotal', -clamped); }
    webview.postMessage({ type: 'money', value: saveManager.save.money });
    evaluateAchievements();
}

async function handleSpawnWildPokemon(): Promise<void> {
    const { nightStartHour, nightEndHour } = getNightHours();
    const specie = DayNightCycle.pickWildPokemon(new Date(), nightStartHour, nightEndHour);
    if (specie) {
        const isEpicLegendary = EPIC_LEGENDARY_SPECIES.some(s => s.toLowerCase() === specie.toLowerCase());
        if (isEpicLegendary) {
            await ensureOpponentSpriteCached(specie);
        }
        webview.postMessage({ type: 'spawn_wild_pokemon', specie, isEpicLegendary, isShiny: isEpicLegendary });
    } else {
        // No eligible species right now - tell webview to retry later
        webview.postMessage({ type: 'retry_wild_spawn' });
    }
}

function handleWildPokemonCaught(): void {
    // Compute catch reward server-side (60–100 gold)
    const catchReward = WILD_CATCH_BASE_GOLD + Math.floor(Math.random() * 9) * 5;
    saveManager.updateMoney(saveManager.save.money + catchReward);
    webview.postMessage({ type: 'money', value: saveManager.save.money, reward: catchReward });
    telemetry.trackGoldEarned(catchReward);
    telemetry.trackWildPokemonCaught();
    addProgress('goldEarnedTotal', catchReward);
    bumpProgress('wildCaught');
}

function parseBallType(raw: unknown): BallTier {
    return raw === 'great' || raw === 'ultra' || raw === 'master' || raw === 'prismatic' ? raw : 'poke';
}

function handleCapturePet(message: any): void {
    if (!isValidIndex(message.index) || message.index >= saveManager.save.pets.length) { return; }
    const x = isFiniteNumber(message.x) ? Math.max(0, Math.round(message.x)) : 40;
    const y = isFiniteNumber(message.y) ? Math.max(0, Math.round(message.y)) : 40;
    const ballType = parseBallType(message.ballType);
    const [pet] = saveManager.save.pets.splice(message.index, 1);
    if (!pet) { return; }

    const ball: CapturedBall = {
        id: `ball_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        x,
        y,
        pet,
        ballType,
    };
    saveManager.save.capturedBalls.push(ball);
    saveManager.scheduleSave();

    webview.postMessage({ type: 'captured_balls', value: saveManager.save.capturedBalls });
    webview.postMessage({ type: 'show_message', text: `Captured ${pet.name}!` });
    refreshPokedex();
}

function handleCaptureWildPokemon(message: any): void {
    const rawSpecie = typeof message.specie === 'string' ? message.specie.trim() : '';
    if (!rawSpecie) { return; }

    // Award the normal wild catch gold & telemetry first
    handleWildPokemonCaught();

    const x = isFiniteNumber(message.x) ? Math.max(0, Math.round(message.x)) : 40;
    const y = isFiniteNumber(message.y) ? Math.max(0, Math.round(message.y)) : 40;
    let ballType = parseBallType(message.ballType);
    if (ballType === 'prismatic') {
        const owned = Math.max(0, Math.floor(saveManager.save.prismaticBalls ?? 0));
        if (owned > 0) {
            saveManager.save.prismaticBalls = owned - 1;
            webview.postMessage({ type: 'prismatic_balls', value: saveManager.save.prismaticBalls });
        } else {
            ballType = 'poke';
            webview.postMessage({ type: 'show_message', text: `No Prismatic Balls left (${PRISMATIC_BALL_SPRITE_COIN_COST} Sprite Coins each) — used a Poké Ball!` });
        }
    }
    const friendshipBonus = ballType === 'prismatic' ? 80 : ballType === 'master' ? 60 : ballType === 'ultra' ? 30 : ballType === 'great' ? 15 : 0;
    const isSpawnedEpic = EPIC_LEGENDARY_SPECIES.some(s => s.toLowerCase() === rawSpecie.toLowerCase());
    const { isEpicShiny, probability } = isSpawnedEpic
        ? resolveEpicShinyCapture(ballType)
        : { isEpicShiny: false, probability: 1 };

    if (isSpawnedEpic && !isEpicShiny) {
        const titleEpic = rawSpecie.charAt(0).toUpperCase() + rawSpecie.slice(1).toLowerCase();
        const pct = Number((probability * 100).toFixed(2));
        webview.postMessage({
            type: 'show_message',
            text: `💨 Shiny ${titleEpic} broke free and fled! (${pct}% odds)`,
        });
        return;
    }

    const chosenSpecie = rawSpecie;
    const titleName = chosenSpecie.charAt(0).toUpperCase() + chosenSpecie.slice(1).toLowerCase();
    const spriteName = chosenSpecie.toLowerCase().replaceAll(' ', '_');
    const newPet: Pet = {
        name: titleName,
        specie: titleName,
        color: 'generation 1',
        form: titleName,
        sprite: spriteName,
        spriteSize: 32,
        candyFed: 0,
        hp: 50,
        stamina: 50,
        friendship: 70 + friendshipBonus,
        nature: PET_NATURES[Math.floor(Math.random() * PET_NATURES.length)],
        isShiny: isEpicShiny,
    };

    const ball: CapturedBall = {
        id: `ball_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        x,
        y,
        pet: newPet,
        ballType,
    };
    saveManager.save.capturedBalls.push(ball);
    saveManager.scheduleSave();

    webview.postMessage({ type: 'captured_balls', value: saveManager.save.capturedBalls });
    webview.postMessage({
        type: 'show_message',
        text: isEpicShiny
            ? `✨ EPIC SHINY CATCH! Caught Shiny ${titleName}!`
            : `Caught wild ${titleName} in a Poké Ball!`,
    });
}

function handleSummonCapturedBall(message: any): void {
    const id = typeof message.id === 'string' ? message.id : '';
    if (!id) { return; }
    const idx = saveManager.save.capturedBalls.findIndex(b => b.id === id);
    if (idx < 0) { return; }

    const maxPets = readMaxPokemon();
    if (saveManager.save.pets.length >= maxPets) {
        webview.postMessage({ type: 'show_message', text: `Team full (${maxPets} max)! Pick up & store instead.` });
        return;
    }

    const [ball] = saveManager.save.capturedBalls.splice(idx, 1);
    saveManager.save.pets.push(ball.pet);
    saveManager.scheduleSave();

    const { form, sprite, spriteSize } = normalizePet(ball.pet);
    webview.postMessage({ type: 'captured_balls', value: saveManager.save.capturedBalls });
    webview.postMessage({
        type: 'spawn_pet',
        name: ball.pet.name,
        specie: ball.pet.specie,
        color: ball.pet.color,
        form,
        sprite,
        spriteSize,
        x: ball.x,
        y: ball.y,
    });
    webview.postMessage({ type: 'show_message', text: `Go, ${ball.pet.name}!` });
    refreshPokedex();
}

function handlePickupCapturedBall(message: any): void {
    const id = typeof message.id === 'string' ? message.id : '';
    if (!id) { return; }
    const idx = saveManager.save.capturedBalls.findIndex(b => b.id === id);
    if (idx < 0) { return; }

    const [ball] = saveManager.save.capturedBalls.splice(idx, 1);
    saveManager.save.storedBalls.push(ball.pet);
    saveManager.scheduleSave();

    webview.postMessage({ type: 'captured_balls', value: saveManager.save.capturedBalls });
    webview.postMessage({ type: 'stored_balls', value: saveManager.save.storedBalls });
    webview.postMessage({ type: 'show_message', text: `Stored ${ball.pet.name}'s Poké Ball!` });
}

function handleMoveCapturedBall(message: any): void {
    const id = typeof message.id === 'string' ? message.id : '';
    if (!isFiniteNumber(message.x) || !isFiniteNumber(message.y)) { return; }
    const ball = saveManager.save.capturedBalls.find(b => b.id === id);
    if (!ball) { return; }
    ball.x = Math.max(0, Math.round(message.x));
    ball.y = Math.max(0, Math.round(message.y));
    saveManager.scheduleSave();
}

async function handleSetNightHours(message: any): Promise<void> {
    if (!isFiniteNumber(message.nightStartHour)) { return; }
    const start = Math.max(0, Math.min(23, Math.floor(message.nightStartHour)));
    await vscode.workspace.getConfiguration('wpokemon').update('nightStartHour', start, vscode.ConfigurationTarget.Global);
    sendDayNightTint();
}

function handleSetTimeScale(message: any): void {
    const scale = message.scale;
    currentTimeScale = (scale === 2 || scale === 4) ? scale : 1;
    tickPlants();
}

function handleSummonStoredBall(message: any): void {
    if (!isValidIndex(message.index) || message.index >= saveManager.save.storedBalls.length) { return; }
    const maxPets = readMaxPokemon();
    if (saveManager.save.pets.length >= maxPets) {
        webview.postMessage({ type: 'show_message', text: `Team full (${maxPets} max)!` });
        return;
    }

    const [pet] = saveManager.save.storedBalls.splice(message.index, 1);
    saveManager.save.pets.push(pet);
    saveManager.scheduleSave();

    const { form, sprite, spriteSize } = normalizePet(pet);
    lanP2P?.broadcastBeacon();
    void syncDesktopCompanion();
    webview.postMessage({ type: 'stored_balls', value: saveManager.save.storedBalls });
    webview.postMessage({
        type: 'spawn_pet',
        name: pet.name,
        specie: pet.specie,
        color: pet.color,
        form,
        sprite,
        spriteSize,
        nature: pet.nature,
        isShiny: pet.isShiny,
        isRaider: Boolean(pet.isRaider),
    });
    webview.postMessage({ type: 'show_message', text: `Summoned ${pet.name}!` });
    refreshPokedex();
}

function handleRenamePetInline(message: any): void {
    if (!isValidIndex(message.index) || message.index >= saveManager.save.pets.length) { return; }
    const rawName = typeof message.name === 'string' ? message.name.trim().slice(0, 20) : '';
    if (!rawName) { return; }
    const pet = saveManager.save.pets[message.index];
    pet.name = rawName;
    saveManager.scheduleSave();
    webview.postMessage({ type: 'rename_pet', index: message.index, name: rawName });
    refreshPokedex();
}

function handleBallCaught(message: any): void {
    const ballPetIndex = message.index;
    if (isValidIndex(ballPetIndex) && ballPetIndex < saveManager.save.pets.length) {
        addFriendship(ballPetIndex, BALL_CATCH_FRIENDSHIP);
        // Check if held item evolution triggers from friendship gain
        checkAndHandleHeldItemEvolution(ballPetIndex);
        bumpProgress('ballCatches');
    }
}

let lastPlayRewardMs = 0;

/** Two pets met up and played - both gain a little friendship (rate-limited). */
function handlePetsPlayed(message: any): void {
    const indexA = message.indexA;
    const indexB = message.indexB;
    if (!isValidIndex(indexA) || !isValidIndex(indexB) || indexA === indexB) { return; }
    const petCount = saveManager.save.pets.length;
    if (indexA >= petCount || indexB >= petCount) { return; }

    const now = Date.now();
    if (now - lastPlayRewardMs < PLAY_REWARD_COOLDOWN_MS) { return; }
    lastPlayRewardMs = now;

    addFriendship(indexA, PLAY_FRIENDSHIP);
    addFriendship(indexB, PLAY_FRIENDSHIP);
    checkAndHandleHeldItemEvolution(indexA);
    checkAndHandleHeldItemEvolution(indexB);
    bumpProgress('playdates');

    // Daycare egg discovery when two high-friendship pets play (only when wpokemon.enableEggs is enabled)
    const petA = saveManager.save.pets[indexA];
    const petB = saveManager.save.pets[indexB];
    if (readWpokemonSetting('enableEggs', false) && petA && petB && (petA.friendship ?? 0) >= 150 && (petB.friendship ?? 0) >= 150
        && saveManager.save.eggs.length < 3 && Math.random() < 0.25) {
        const parent = Math.random() < 0.5 ? petA : petB;
        const egg: PokemonEgg = {
            id: `egg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            x: 48 + Math.floor(Math.random() * 80),
            y: 48 + Math.floor(Math.random() * 60),
            specie: parent.specie,
            steps: 0,
            requiredSteps: 5,
            isShiny: Math.random() < (1 / 64),
        };
        saveManager.save.eggs.push(egg);
        saveManager.scheduleSave();
        webview.postMessage({ type: 'eggs', value: readWpokemonSetting('enableEggs', false) ? saveManager.save.eggs : [] });
    webview.postMessage({ type: 'sprite_coins', value: saveManager.save.spriteCoins ?? 0 });
    webview.postMessage({ type: 'prismatic_balls', value: saveManager.save.prismaticBalls ?? 0 });
    postGymChargeState();
        webview.postMessage({ type: 'show_message', text: `🥚 ${petA.name} & ${petB.name} found a Pokémon Egg!` });
    }
}

const MYSTERY_EGG_SPECIES = ['Eevee', 'Pikachu', 'Charmander', 'Bulbasaur', 'Squirtle', 'Togepi', 'Riolu'];

function handleBuyMysteryEgg(): void {
    if (!readWpokemonSetting('enableEggs', false)) {
        webview.postMessage({ type: 'show_message', text: 'Eggs are disabled in Settings (wpokemon.enableEggs).' });
        return;
    }
    const cost = 300;
    if (saveManager.save.money < cost) {
        webview.postMessage({ type: 'show_message', text: `Need ${cost}$ for a Mystery Egg!` });
        return;
    }
    if (saveManager.save.eggs.length >= 4) {
        webview.postMessage({ type: 'show_message', text: 'Hatch your current eggs first (max 4)!' });
        return;
    }
    saveManager.updateMoney(saveManager.save.money - cost);
    telemetry.trackGoldSpent(cost);
    addProgress('goldSpentTotal', cost);

    const specie = MYSTERY_EGG_SPECIES[Math.floor(Math.random() * MYSTERY_EGG_SPECIES.length)];
    const egg: PokemonEgg = {
        id: `egg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        x: 40 + Math.floor(Math.random() * 100),
        y: 40 + Math.floor(Math.random() * 80),
        specie,
        steps: 0,
        requiredSteps: 5,
        isShiny: Math.random() < (1 / 64),
    };
    saveManager.save.eggs.push(egg);
    saveManager.scheduleSave();
    webview.postMessage({ type: 'money', value: saveManager.save.money });
    webview.postMessage({ type: 'eggs', value: readWpokemonSetting('enableEggs', false) ? saveManager.save.eggs : [] });
    webview.postMessage({ type: 'sprite_coins', value: saveManager.save.spriteCoins ?? 0 });
    webview.postMessage({ type: 'prismatic_balls', value: saveManager.save.prismaticBalls ?? 0 });
    postGymChargeState();
    webview.postMessage({ type: 'show_message', text: '🥚 Bought a Mystery Egg! Click it to warm & hatch it!' });
}

async function handleSaveGardenSnapshot(msg: any): Promise<void> {
    const dataUrl = typeof msg?.dataUrl === 'string' ? msg.dataUrl : '';
    const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) { return; }
    const uri = await vscode.window.showSaveDialog({
        defaultUri: vscode.Uri.file(`wpokemon-garden-${Date.now()}.png`),
        filters: { 'PNG Image': ['png'] },
    });
    if (!uri) { return; }
    const fsMod = await import('node:fs');
    fsMod.writeFileSync(uri.fsPath, Buffer.from(match[1], 'base64'));
    void vscode.window.showInformationMessage(`📸 Garden snapshot saved to ${path.basename(uri.fsPath)}!`);
}

function handleBuyPrismaticBall(): void {
    const coins = Math.max(0, Math.floor(saveManager.save.spriteCoins ?? 0));
    if (coins < PRISMATIC_BALL_SPRITE_COIN_COST) {
        webview.postMessage({ type: 'show_message', text: `Need ${PRISMATIC_BALL_SPRITE_COIN_COST} Sprite Coins for a Prismatic Ball!` });
        return;
    }
    saveManager.save.spriteCoins = coins - PRISMATIC_BALL_SPRITE_COIN_COST;
    saveManager.save.prismaticBalls = Math.max(0, Math.floor(saveManager.save.prismaticBalls ?? 0)) + 1;
    saveManager.scheduleSave();
    webview.postMessage({ type: 'sprite_coins', value: saveManager.save.spriteCoins });
    webview.postMessage({ type: 'prismatic_balls', value: saveManager.save.prismaticBalls, select: true });
    webview.postMessage({ type: 'show_message', text: `💎 Bought Prismatic Ball! (${saveManager.save.prismaticBalls} owned · 1.5% Epic Shiny)` });
}

function handleWarmEgg(message: any): void {
    const id = typeof message.id === 'string' ? message.id : '';
    const idx = saveManager.save.eggs.findIndex(e => e.id === id);
    if (idx < 0) { return; }
    const egg = saveManager.save.eggs[idx];
    egg.steps += 1;

    if (egg.steps < egg.requiredSteps) {
        saveManager.scheduleSave();
        webview.postMessage({ type: 'eggs', value: readWpokemonSetting('enableEggs', false) ? saveManager.save.eggs : [] });
    webview.postMessage({ type: 'sprite_coins', value: saveManager.save.spriteCoins ?? 0 });
    webview.postMessage({ type: 'prismatic_balls', value: saveManager.save.prismaticBalls ?? 0 });
    postGymChargeState();
        return;
    }

    // Hatch!
    saveManager.save.eggs.splice(idx, 1);
    const babySpecie = egg.specie || 'Eevee';
    const speciesObj = Object.values(Pokemons).flat().find(s => s.name.toLowerCase() === babySpecie.toLowerCase());
    const baseForm = speciesObj?.forms[0];
    const { nature: babyNature, inherited } = resolveEggHatchNature(saveManager.save.pets);
    const hasSootheBell = saveManager.save.pets.some(p => p.heldItem === 'soothe_bell');
    const baby: Pet = {
        name: babySpecie,
        specie: babySpecie,
        color: 'generation 1',
        form: baseForm?.name ?? babySpecie,
        sprite: baseForm?.sprite ?? babySpecie.toLowerCase().replaceAll(' ', '_'),
        spriteSize: baseForm?.spriteSize ?? 32,
        candyFed: 0,
        xp: 50,
        hp: 50,
        stamina: 50,
        friendship: hasSootheBell ? 140 : 120,
        nature: babyNature,
        isShiny: egg.isShiny,
    };

    const maxPets = readMaxPokemon();
    if (saveManager.save.pets.length < maxPets) {
        saveManager.save.pets.push(baby);
        saveManager.scheduleSave();
        const { form, sprite, spriteSize } = normalizePet(baby);
        webview.postMessage({
            type: 'spawn_pet',
            name: baby.name,
            specie: baby.specie,
            color: baby.color,
            form,
            sprite,
            spriteSize,
            nature: baby.nature,
            isShiny: baby.isShiny,
            x: egg.x,
            y: egg.y,
        });
        const inheritNote = inherited ? ` (Inherited ${babyNature} via Everstone)` : '';
        webview.postMessage({ type: 'show_message', text: `🐣 Egg hatched into ${baby.isShiny ? '✨ Shiny ' : ''}${baby.name}!${inheritNote} +50 XP` });
        refreshPokedex();
    } else {
        saveManager.save.storedBalls.push(baby);
        saveManager.scheduleSave();
        webview.postMessage({ type: 'stored_balls', value: saveManager.save.storedBalls });
        webview.postMessage({ type: 'show_message', text: `🐣 Egg hatched into ${baby.name} (stored in Backpack)!` });
    }
    webview.postMessage({ type: 'eggs', value: readWpokemonSetting('enableEggs', false) ? saveManager.save.eggs : [] });
    webview.postMessage({ type: 'sprite_coins', value: saveManager.save.spriteCoins ?? 0 });
    webview.postMessage({ type: 'prismatic_balls', value: saveManager.save.prismaticBalls ?? 0 });
    postGymChargeState();
}

let lastSparMs = 0;

function handleSparringComplete(message: any): void {
    const indexA = message.indexA;
    const indexB = message.indexB;
    if (!isValidIndex(indexA) || !isValidIndex(indexB) || indexA === indexB) { return; }
    const petA = saveManager.save.pets[indexA];
    const petB = saveManager.save.pets[indexB];
    if (!petA || !petB) { return; }

    const now = Date.now();
    if (now - lastSparMs < 15_000) { return; }
    lastSparMs = now;

    addFriendship(indexA, 4);
    addFriendship(indexB, 4);
    const lvA = grantPetXpWithItem(petA, 25);
    const lvB = grantPetXpWithItem(petB, 25);
    if (petA.heldItem === 'leftovers') { petA.hp = Math.min(getMaxHp(petA), (petA.hp ?? getMaxHp(petA)) + 10); }
    if (petB.heldItem === 'leftovers') { petB.hp = Math.min(getMaxHp(petB), (petB.hp ?? getMaxHp(petB)) + 10); }
    checkAndHandleHeldItemEvolution(indexA);
    checkAndHandleHeldItemEvolution(indexB);

    const hasAmulet = petA.heldItem === 'amulet_coin' || petB.heldItem === 'amulet_coin';
    const reward = hasAmulet ? 30 : 15;
    saveManager.updateMoney(saveManager.save.money + reward);
    telemetry.trackGoldEarned(reward);
    addProgress('goldEarnedTotal', reward);

    webview.postMessage({ type: 'money', value: saveManager.save.money, reward });
    const levelNote = lvA.leveledUp ? ` · ${petA.name} Lv.${lvA.newLevel}!` : (lvB.leveledUp ? ` · ${petB.name} Lv.${lvB.newLevel}!` : '');
    webview.postMessage({
        type: 'show_message',
        text: `${petA.name} & ${petB.name} finished a friendly spar! (+${reward}$, +25 XP${levelNote})`,
    });
    refreshPokedex();
}

let lastToyRewardMs = 0;

function handleToyInteracted(message: any): void {
    const idx = message.index;
    if (!isValidIndex(idx) || idx >= saveManager.save.pets.length) { return; }
    const now = Date.now();
    if (now - lastToyRewardMs < 20_000) { return; }
    lastToyRewardMs = now;

    const pet = saveManager.save.pets[idx];
    const toyType = typeof message.toyType === 'string' ? message.toyType : 'bowl';
    const maxHp = getMaxHp(pet);
    const maxSta = getMaxStamina(pet);
    if (toyType === 'bowl') {
        pet.hp = Math.min(maxHp, (pet.hp ?? maxHp) + 5);
        pet.stamina = Math.min(maxSta, (pet.stamina ?? maxSta) + 8);
    } else if (toyType === 'cushion') {
        pet.stamina = Math.min(maxSta, (pet.stamina ?? maxSta) + 12);
    } else {
        addFriendship(idx, 2);
        checkAndHandleHeldItemEvolution(idx);
    }
    saveManager.scheduleSave();
    webview.postMessage({ type: 'pet_stats', value: buildPetStats() });
}

function handleUseCandy(petIndex: unknown, currentCount: number): void {
    // Candy is always consumed
    saveManager.updateInventory('candy', currentCount - 1);
    webview.postMessage({ type: 'inventory', value: saveManager.save.inventory });
    telemetry.trackCandyFed();
    bumpProgress('candyFed');

    if (!isValidIndex(petIndex) || petIndex >= saveManager.save.pets.length) { return; }

    // Increase friendship from candy
    const candyConsumable = ConsumablesMap.get('candy');
    if (candyConsumable?.friendshipGain) {
        addFriendship(petIndex, candyConsumable.friendshipGain);
    }

    applyCandyToPet(petIndex, true);
}

function handleUseFood(consumable: Consumable, petIndex: unknown, currentCount: number): void {
    if (!isValidIndex(petIndex) || petIndex >= saveManager.save.pets.length) { return; }
    const pet = saveManager.save.pets[petIndex];
    if (!pet) { return; }
    const maxHp = getMaxHp(pet);
    const maxStamina = getMaxStamina(pet);
    const currentHp = pet.hp ?? maxHp;
    const currentStamina = pet.stamina ?? maxStamina;
    const canHealHp = (consumable.restoreHp ?? 0) > 0 && currentHp < maxHp;
    const canHealSta = (consumable.restoreStamina ?? 0) > 0 && currentStamina < maxStamina;
    if (!canHealHp && !canHealSta) {
        webview.postMessage({ type: 'consumable_failed' });
        return;
    }
    saveManager.updateInventory(consumable.id, currentCount - 1);
    const newHp = Math.min(maxHp, currentHp + (consumable.restoreHp ?? 0));
    const newStamina = Math.min(maxStamina, currentStamina + (consumable.restoreStamina ?? 0));
    saveManager.updatePetStats(petIndex, newHp, newStamina);
    webview.postMessage({ type: 'inventory', value: saveManager.save.inventory });
    webview.postMessage({ type: 'pet_stats', value: buildPetStats() });

    // Increase friendship from food/potion
    if (consumable.friendshipGain) {
        addFriendship(petIndex, consumable.friendshipGain);
        // Check if held item evolution triggers from friendship gain
        checkAndHandleHeldItemEvolution(petIndex);
    }
}

function handleUseStone(consumable: Consumable, petIndex: unknown, currentCount: number): void {
    if (!isValidIndex(petIndex) || petIndex >= saveManager.save.pets.length) { return; }
    const pet = saveManager.save.pets[petIndex];
    // If the pet already holds an item, don't overwrite it
    if (pet.heldItem) {
        webview.postMessage({ type: 'consumable_failed' });
        const heldInfo = ConsumablesMap.get(pet.heldItem);
        webview.postMessage({
            type: 'show_message',
            text: `${pet.name} already holds ${heldInfo?.name ?? pet.heldItem}! Remove it first.`,
        });
        return;
    }
    if (UTILITY_HELD_ITEMS.has(consumable.id)) {
        pet.heldItem = consumable.id;
        saveManager.updateInventory(consumable.id, currentCount - 1);
        saveManager.scheduleSave();
        webview.postMessage({ type: 'inventory', value: saveManager.save.inventory });
        refreshPokedex();
        webview.postMessage({ type: 'show_message', text: `${pet.name} equipped ${consumable.name}!` });
        return;
    }
    const result = evolution.useItem(petIndex, consumable.id);
    if (result.evolved && result.newForm) {
        saveManager.updateInventory(consumable.id, currentCount - 1);
        webview.postMessage({ type: 'inventory', value: saveManager.save.inventory });
        addProgress('stoneEvolutions');
        announceEvolution(petIndex, result.newForm.name, true);
    } else if (result.equipped) {
        // Item equipped as held item - consume from inventory
        saveManager.updateInventory(consumable.id, currentCount - 1);
        webview.postMessage({ type: 'inventory', value: saveManager.save.inventory });
        refreshPokedex();
        vscode.window.showInformationMessage(
            `${pet.name} is now holding ${consumable.name}.`,
        );
    } else {
        // Stone had no effect - not consumed
        webview.postMessage({ type: 'consumable_failed' });
        webview.postMessage({
            type: 'show_message',
            text: `${consumable.name} had no effect on ${pet.name}.`,
        });
    }
}

function handleUseConsumable(message: any): void {
    const consumableId = message.consumableId;
    if (typeof consumableId !== 'string') { return; }
    const currentCount = saveManager.getConsumableCount(consumableId);
    if (currentCount <= 0) { return; }

    if (consumableId === 'candy') {
        handleUseCandy(message.index, currentCount);
        return;
    }

    const consumable = ConsumablesMap.get(consumableId);
    if (!consumable) { return; }
    if (consumable.category === 'food' || consumable.category === 'potion') {
        handleUseFood(consumable, message.index, currentCount);
    } else {
        handleUseStone(consumable, message.index, currentCount);
    }
}

function handleBuyConsumable(message: any): void {
    const itemId = message.consumableId;
    if (typeof itemId !== 'string') { return; }
    const consumable = ConsumablesMap.get(itemId);
    if (!consumable) { return; }
    const rawQty = message.quantity ?? 1;
    if (!isFiniteNumber(rawQty)) { return; }
    const qty = Math.max(1, Math.min(100, Math.floor(rawQty)));
    let unitPrice = consumable.price;
    if (message.dailyDeal === true) {
        const deal = getDailyMerchantDeals().find(d => d.id === itemId);
        if (deal) { unitPrice = deal.discountPrice; }
    }
    const totalCost = unitPrice * qty;
    if (saveManager.save.money < totalCost) { return; }
    saveManager.updateMoney(saveManager.save.money - totalCost);
    const prev = saveManager.getConsumableCount(itemId);
    saveManager.updateInventory(itemId, prev + qty);
    webview.postMessage({ type: 'money', value: saveManager.save.money });
    webview.postMessage({ type: 'inventory', value: saveManager.save.inventory });
    webview.postMessage({ type: 'virtual_fence', fence: saveManager.save.virtualFence ?? null });
    telemetry.trackGoldSpent(totalCost);
    addProgress('goldSpentTotal', totalCost);
    bumpProgress('itemsBought', qty);
}

function handleSellConsumable(message: any): void {
    const sellId = message.consumableId;
    if (typeof sellId !== 'string') { return; }
    const sellItem = ConsumablesMap.get(sellId);
    if (!sellItem) { return; }
    const rawSellQty = message.quantity ?? 1;
    if (!isFiniteNumber(rawSellQty)) { return; }
    const sellQty = Math.max(1, Math.floor(rawSellQty));
    const owned = saveManager.getConsumableCount(sellId);
    const actualQty = Math.min(sellQty, owned);
    if (actualQty <= 0) { return; }
    const sellPrice = Math.floor(sellItem.price * CONSUMABLE_SELL_RATIO) * actualQty;
    saveManager.updateInventory(sellId, owned - actualQty);
    saveManager.updateMoney(saveManager.save.money + sellPrice);
    webview.postMessage({ type: 'money', value: saveManager.save.money });
    webview.postMessage({ type: 'inventory', value: saveManager.save.inventory });
    webview.postMessage({ type: 'virtual_fence', fence: saveManager.save.virtualFence ?? null });
    telemetry.trackGoldEarned(sellPrice);
    bumpProgress('goldEarnedTotal', sellPrice);
}

function handleMoveDecor(message: any): void {
    if (isValidIndex(message.index) && isFiniteNumber(message.x) && isFiniteNumber(message.y)) {
        saveManager.moveDecor(message.index, message.x, message.y);
    }
}

function handleAddDecor(message: any): void {
    if (!isFiniteNumber(message.x) || !isFiniteNumber(message.y)
        || typeof message.category !== 'string' || typeof message.name !== 'string') {
        return;
    }
    if (saveManager.save.decoration.length >= MAX_DECORATIONS) {
        // Reject: tell the webview to drop the just-placed decoration again
        // and re-sync its optimistically deducted balance
        webview.postMessage({ type: 'destroy_decor', index: saveManager.save.decoration.length });
        webview.postMessage({ type: 'money', value: saveManager.save.money });
        webview.postMessage({ type: 'show_message', text: 'Too many decorations!' });
        return;
    }
    // Deduct the purchase price here so buying is a single atomic operation.
    // (Decoration prices live in the webview's preset catalog; the value is
    // sanity-clamped since this is a local single-player economy.)
    const price = isFiniteNumber(message.price) ? Math.max(0, Math.min(MAX_DECOR_PRICE, Math.floor(message.price))) : 0;
    if (price > 0) {
        // Only count gold that actually existed (updateMoney clamps at 0)
        const spent = Math.min(price, saveManager.save.money);
        saveManager.updateMoney(saveManager.save.money - price);
        telemetry.trackGoldSpent(spent);
        addProgress('goldSpentTotal', spent);
        webview.postMessage({ type: 'money', value: saveManager.save.money });
    }
    saveManager.addDecor({
        x: message.x,
        y: message.y,
        category: message.category,
        name: message.name,
    });
    telemetry.trackDecorationPlaced();
    bumpProgress('decorPlaced');
}

function handleRemoveDecor(message: any): void {
    if (isValidIndex(message.index)) {
        saveManager.removeDecor(message.index);
    }
}

function handleAddPlant(message: any): void {
    const plantId = message.plantId;
    if (typeof plantId !== 'string') { return; }
    const plantType = PlantTypesMap.get(plantId);
    if (!plantType) { return; }
    if (!isFiniteNumber(message.x) || !isFiniteNumber(message.y)) { return; }
    if (saveManager.save.plants.length >= MAX_PLANTS) {
        // Reject: the webview appended the pending plant last, so its index
        // equals our current plant count. Re-sync the optimistically
        // deducted balance too.
        webview.postMessage({ type: 'destroy_plant', index: saveManager.save.plants.length });
        webview.postMessage({ type: 'money', value: saveManager.save.money });
        webview.postMessage({ type: 'show_message', text: 'Too many plants!' });
        return;
    }
    // Seeds are paid on placement - deduct here (single atomic operation).
    // Only count gold that actually existed (updateMoney clamps at 0).
    const spent = Math.min(plantType.price, saveManager.save.money);
    saveManager.updateMoney(saveManager.save.money - plantType.price);
    telemetry.trackGoldSpent(spent);
    addProgress('goldSpentTotal', spent);
    webview.postMessage({ type: 'money', value: saveManager.save.money });
    saveManager.addPlant({
        x: message.x,
        y: message.y,
        plantId,
        phase: 0,
        phaseStartTime: new Date().toISOString(),
    });
    bumpProgress('plantsPlanted');
}

function handleMovePlant(message: any): void {
    if (isValidIndex(message.index) && isFiniteNumber(message.x) && isFiniteNumber(message.y)) {
        saveManager.movePlant(message.index, message.x, message.y);
    }
}

function handleRemovePlant(message: any): void {
    if (isValidIndex(message.index)) {
        saveManager.removePlant(message.index);
    }
}

function handleHarvestPlant(message: any): void {
    if (isValidIndex(message.index)) {
        harvestPlant(message.index);
    }
}

let lastPomodoroMs = 0;

function handlePomodoroComplete(): void {
    const now = Date.now();
    if (now - lastPomodoroMs < 60_000) { return; }
    lastPomodoroMs = now;

    const goldReward = 50;
    saveManager.updateMoney(saveManager.save.money + goldReward);
    telemetry.trackGoldEarned(goldReward);
    addProgress('goldEarnedTotal', goldReward);

    const candyCount = saveManager.getConsumableCount('candy');
    saveManager.updateInventory('candy', candyCount + 1);
    for (let i = 0; i < saveManager.save.pets.length; i++) {
        addFriendship(i, 10);
        checkAndHandleHeldItemEvolution(i);
    }
    webview.postMessage({ type: 'money', value: saveManager.save.money, reward: goldReward });
    webview.postMessage({ type: 'inventory', value: saveManager.save.inventory });
    webview.postMessage({ type: 'show_message', text: '⏱ Focus complete! +50$, +1 Candy & +10 ♥!' });
    chargeBossFromQualityGate('pomodoro_complete', 'Pomodoro');
    refreshPokedex();
}

function handleWaterPlant(message: any): void {
    if (!isValidIndex(message.index) || message.index >= saveManager.save.plants.length) { return; }
    const plant = saveManager.save.plants[message.index];
    if (plant.phase >= 4) {
        webview.postMessage({ type: 'show_message', text: 'Already ripe! Click to harvest.' });
        return;
    }
    plant.phase += 1;
    plant.phaseStartTime = new Date().toISOString();
    saveManager.scheduleSave();
    webview.postMessage({ type: 'update_plant_phase', index: message.index, phase: plant.phase });
    webview.postMessage({ type: 'show_message', text: '💧 Watered plant! Growth boosted!' });
}

let lastWeedRewardMs = 0;
function handleWeedCleared(): void {
    const now = Date.now();
    if (now - lastWeedRewardMs < 5_000) { return; }
    lastWeedRewardMs = now;
    const reward = 10;
    saveManager.updateMoney(saveManager.save.money + reward);
    telemetry.trackGoldEarned(reward);
    addProgress('goldEarnedTotal', reward);
    webview.postMessage({ type: 'money', value: saveManager.save.money, reward });
    webview.postMessage({ type: 'show_message', text: `🌿 Cleared weed! +${reward}$` });
}

function handleApplyMulch(message: any): void {
    const mulchId = message.mulchId;
    if (typeof mulchId !== 'string') { return; }
    const mulchItem = ConsumablesMap.get(mulchId);
    if (mulchItem?.category !== 'mulch') { return; }
    const mulchCount = saveManager.getConsumableCount(mulchId);
    if (mulchCount <= 0) { return; }
    if (!isValidIndex(message.index)) { return; }
    const targetPlant = saveManager.save.plants[message.index];
    if (!targetPlant) { return; }
    if (targetPlant.mulch) {
        // Plant already has mulch applied
        webview.postMessage({ type: 'consumable_failed' });
        return;
    }
    // Restrict gooey_mulch to single-harvest plants (regrow makes no sense for repeatable)
    const targetPlantType = PlantTypesMap.get(targetPlant.plantId);
    if (mulchId === 'gooey_mulch' && targetPlantType && targetPlantType.harvestType !== 'single') {
        webview.postMessage({ type: 'show_message', text: 'Gooey Mulch only works on single-harvest plants.' });
        return;
    }
    // Consume mulch and apply to plant
    saveManager.updateInventory(mulchId, mulchCount - 1);
    targetPlant.mulch = mulchId as PlantInstance['mulch'];
    targetPlant.mulchAppliedAt = new Date().toISOString();
    saveManager.scheduleSave();
    webview.postMessage({ type: 'inventory', value: saveManager.save.inventory });
    webview.postMessage({ type: 'set_mulch', index: message.index, mulch: mulchId });
    webview.postMessage({ type: 'show_message', text: `Applied ${mulchItem.name}!` });
    bumpProgress('mulchApplied');
}

async function handleRenameSpecificPet(message: any): Promise<void> {
    const revision = ownershipRevision;
    if (!isValidIndex(message.index)) { return; }
    const petIdx = message.index;
    const pet = saveManager.save.pets[petIdx];
    if (!pet) { return; }
    const newName = await vscode.window.showInputBox({
        title: 'Rename Pokémon',
        prompt: `Rename ${pet.name}`,
        value: pet.name,
        validateInput: (v) => v.trim().length === 0 ? 'Name cannot be empty' : undefined,
    });
    if (!newName || !canEditGame() || revision !== ownershipRevision || saveManager.save.pets[petIdx] !== pet) { return; }
    const trimmed = newName.trim().slice(0, 20);
    pet.name = trimmed;
    saveManager.scheduleSave();
    webview.postMessage({ type: 'rename_pet', index: petIdx, name: trimmed });
    // Refresh pokédex to show updated name
    refreshPokedex();
}

function handlePetAffection(message: any): void {
    if (!isValidIndex(message.index) || message.index >= saveManager.save.pets.length) { return; }
    addFriendship(message.index, 3);
    checkAndHandleHeldItemEvolution(message.index);
    refreshPokedex();
    const pet = saveManager.save.pets[message.index];
    if (pet) {
        webview.postMessage({ type: 'show_message', text: `${pet.name} loves the attention! (+3 ♥)` });
    }
}

function handleRequestPokedexSilent(): void {
    webview.postMessage({ type: 'pokedex_silent', value: saveManager.save.pets.map(buildPokedexEntry) });
}

function handleAddHouse(message: any): void {
    const ownerName = typeof message.ownerName === 'string' ? message.ownerName.trim().slice(0, 20) : '';
    if (!ownerName) { return; }
    const x = isFiniteNumber(message.x) ? Math.max(0, Math.round(message.x)) : 48;
    const y = isFiniteNumber(message.y) ? Math.max(0, Math.round(message.y)) : 48;
    const validStyles = new Set(['wood', 'stone', 'tent']);
    const style = (typeof message.style === 'string' && validStyles.has(message.style) ? message.style : 'wood') as 'wood' | 'stone' | 'tent';

    // Replace existing house for same owner if one already exists
    const existing = saveManager.save.houses.find(h => h.ownerName === ownerName);
    if (existing) {
        webview.postMessage({ type: 'houses', value: saveManager.save.houses });
        return;
    }

    const house: PokemonHouse = {
        id: `house_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        x,
        y,
        ownerName,
        style,
        progress: 0,
        level: 1,
    };
    saveManager.save.houses.push(house);
    saveManager.scheduleSave();
    webview.postMessage({ type: 'houses', value: saveManager.save.houses });
    webview.postMessage({ type: 'show_message', text: `${ownerName} started building a house!` });
}

function handleUpdateHouseProgress(message: any): void {
    const id = typeof message.id === 'string' ? message.id : '';
    const house = saveManager.save.houses.find(h => h.id === id);
    if (!house) { return; }
    const prev = house.progress;
    const next = isFiniteNumber(message.progress) ? Math.max(0, Math.min(100, Math.round(message.progress))) : prev;
    if (next <= prev) { return; }
    house.progress = next;
    saveManager.scheduleSave();
    webview.postMessage({ type: 'houses', value: saveManager.save.houses });

    if (prev < 100 && next >= 100) {
        const ownerIdx = saveManager.save.pets.findIndex(p => p.name === house.ownerName);
        if (ownerIdx >= 0) {
            addFriendship(ownerIdx, 5);
        }
        webview.postMessage({ type: 'show_message', text: `${house.ownerName} finished building their house! (+5 ♥)` });
    }
}

function handleMoveHouse(message: any): void {
    const id = typeof message.id === 'string' ? message.id : '';
    const house = saveManager.save.houses.find(h => h.id === id);
    if (!house) { return; }
    const nx = Number(message.x);
    const ny = Number(message.y);
    if (!Number.isFinite(nx) || !Number.isFinite(ny)) { return; }
    house.x = Math.max(0, Math.round(nx));
    house.y = Math.max(0, Math.round(ny));
    saveManager.scheduleSave();
}

function handleMoveGym(message: any): void {
    const id = typeof message.id === 'string' ? message.id : '';
    const gym = saveManager.save.gyms.find(g => g.id === id);
    if (!gym) { return; }
    const nx = Number(message.x);
    const ny = Number(message.y);
    if (!Number.isFinite(nx) || !Number.isFinite(ny)) { return; }
    gym.x = Math.max(0, Math.round(nx));
    gym.y = Math.max(0, Math.round(ny));
    saveManager.scheduleSave();
}

function handleRemoveHouse(message: any): void {
    const id = typeof message.id === 'string' ? message.id : '';
    const idx = saveManager.save.houses.findIndex(h => h.id === id);
    if (idx < 0) { return; }
    const [removed] = saveManager.save.houses.splice(idx, 1);
    saveManager.scheduleSave();
    webview.postMessage({ type: 'houses', value: saveManager.save.houses });
    webview.postMessage({ type: 'show_message', text: `Demolished ${removed.ownerName}'s House.` });
}

function tickGyms(): void {
    if (saveManager.save.gyms.length === 0) { return; }
    let changed = false;
    for (const gym of saveManager.save.gyms) {
        // Keep only defenders still active in the garden
        const activeAssigned = gym.assignedPets.filter(name => saveManager.save.pets.some(p => p.name === name));
        if (activeAssigned.length !== gym.assignedPets.length) {
            gym.assignedPets = activeAssigned;
            changed = true;
        }
        if (gym.assignedPets.length === 0) { continue; }

        // Passive gym training XP every tick
        for (const petName of gym.assignedPets) {
            const pet = saveManager.save.pets.find(p => p.name === petName);
            if (pet) {
                grantPetXpWithItem(pet, 4 * gym.level);
                changed = true;
            }
        }

        // Periodic NPC challenger every 5 ticks (~5 min)
        if (unifiedTickCounter % 5 === 0) {
            const result = simulateGymChallenge(gym, saveManager.save.pets);
            applyGymChallengeRewards(gym, result, true);
            changed = true;
        }
    }
    if (changed) {
        saveManager.scheduleSave();
        webview.postMessage({ type: 'gyms', value: saveManager.save.gyms });
        handleRequestPokedexSilent();
    }
}

function applyGymChallengeRewards(gym: PokemonGym, result: ReturnType<typeof simulateGymChallenge>, isAuto: boolean): void {
    if (result.won) {
        gym.wins += 1;
        if (result.medalEarned) { gym.medals += 1; }
        awardVictorySpriteCoins();
    }
    gym.prestige += result.prestigeDelta;

    for (const petName of gym.assignedPets) {
        const pet = saveManager.save.pets.find(p => p.name === petName);
        if (pet && result.xpPerDefender > 0) {
            grantPetXpWithItem(pet, result.xpPerDefender);
        }
    }

    if (result.goldReward > 0) {
        saveManager.updateMoney(saveManager.save.money + result.goldReward);
        telemetry.trackGoldEarned(result.goldReward);
        addProgress('goldEarnedTotal', result.goldReward);
        webview.postMessage({ type: 'money', value: saveManager.save.money, reward: result.goldReward });
    }

    const prefix = isAuto ? 'Auto-Defense' : 'Gym Battle';
    const outcomeText = result.won
        ? `${prefix}: ${gym.name} defeated ${result.challengerName}! (+${result.goldReward}G, +${result.prestigeDelta} Prestige${result.medalEarned ? ', +1 Medal 🏅' : ''})`
        : `${prefix}: ${result.challengerName} overwhelmed ${gym.name}. (+${result.goldReward}G training)`;

    webview.postMessage({
        type: 'gym_defense_event',
        gymId: gym.id,
        won: result.won,
        text: outcomeText,
    });
}

function handlePlaceGym(message: any): void {
    if (saveManager.save.gyms.length >= GYM_MAX_COUNT) {
        webview.postMessage({ type: 'show_message', text: `Maximum of ${GYM_MAX_COUNT} Gyms reached!` });
        return;
    }
    if (saveManager.save.money < GYM_BUILD_COST) {
        webview.postMessage({ type: 'show_message', text: `Need ${GYM_BUILD_COST}G to build a Pokémon Gym!` });
        return;
    }
    const x = isFiniteNumber(message.x) ? Math.max(24, Math.round(message.x)) : 120;
    const y = isFiniteNumber(message.y) ? Math.max(24, Math.round(message.y)) : 72;
    const gymNumber = saveManager.save.gyms.length + 1;
    const rawName = typeof message.name === 'string' && message.name.trim().length > 0
        ? message.name.trim().slice(0, 24)
        : `Garden Gym #${gymNumber}`;

    saveManager.updateMoney(saveManager.save.money - GYM_BUILD_COST);
    telemetry.trackGoldSpent(GYM_BUILD_COST);
    addProgress('goldSpentTotal', GYM_BUILD_COST);

    const gym: PokemonGym = {
        id: `gym_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        x,
        y,
        name: rawName,
        level: 1,
        assignedPets: [],
        prestige: 0,
        wins: 0,
        medals: 0,
    };
    saveManager.save.gyms.push(gym);
    saveManager.scheduleSave();
    webview.postMessage({ type: 'money', value: saveManager.save.money });
    webview.postMessage({ type: 'gyms', value: saveManager.save.gyms });
    webview.postMessage({ type: 'show_message', text: `Built ${gym.name}! Click it to assign defenders.` });
}

function handleAssignGymPet(message: any): void {
    const gymId = typeof message.gymId === 'string' ? message.gymId : '';
    const petName = typeof message.petName === 'string' ? message.petName : '';
    const gym = saveManager.save.gyms.find(g => g.id === gymId);
    if (!gym || !petName) { return; }

    const idx = gym.assignedPets.indexOf(petName);
    if (idx >= 0) {
        gym.assignedPets.splice(idx, 1);
        webview.postMessage({ type: 'show_message', text: `${petName} left ${gym.name}.` });
    } else {
        if (!saveManager.save.pets.some(p => p.name === petName)) { return; }
        if (gym.assignedPets.length >= GYM_MAX_DEFENDERS) {
            webview.postMessage({ type: 'show_message', text: `${gym.name} already has ${GYM_MAX_DEFENDERS} defenders!` });
            return;
        }
        gym.assignedPets.push(petName);
        webview.postMessage({ type: 'show_message', text: `${petName} assigned to defend & train at ${gym.name}!` });
    }
    saveManager.scheduleSave();
    webview.postMessage({ type: 'gyms', value: saveManager.save.gyms });
}

function handleGymChallenge(message: any): void {
    const gymId = typeof message.gymId === 'string' ? message.gymId : '';
    const gym = saveManager.save.gyms.find(g => g.id === gymId);
    if (!gym) { return; }
    if (gym.assignedPets.length === 0) {
        webview.postMessage({ type: 'show_message', text: `Assign at least 1 Pokémon to ${gym.name} first!` });
        return;
    }
    const result = simulateGymChallenge(gym, saveManager.save.pets);
    applyGymChallengeRewards(gym, result, false);
    saveManager.scheduleSave();
    webview.postMessage({ type: 'gyms', value: saveManager.save.gyms });
    handleRequestPokedexSilent();
}

function handleUpgradeGym(message: any): void {
    const gymId = typeof message.gymId === 'string' ? message.gymId : '';
    const gym = saveManager.save.gyms.find(g => g.id === gymId);
    if (!gym) { return; }
    if (gym.level >= GYM_MAX_LEVEL) {
        webview.postMessage({ type: 'show_message', text: `${gym.name} is already max level!` });
        return;
    }
    const cost = getGymUpgradeCost(gym.level);
    if (saveManager.save.money < cost) {
        webview.postMessage({ type: 'show_message', text: `Need ${cost}G to upgrade ${gym.name}!` });
        return;
    }
    saveManager.updateMoney(saveManager.save.money - cost);
    telemetry.trackGoldSpent(cost);
    gym.level += 1;
    saveManager.scheduleSave();
    webview.postMessage({ type: 'money', value: saveManager.save.money });
    webview.postMessage({ type: 'gyms', value: saveManager.save.gyms });
    webview.postMessage({ type: 'show_message', text: `Upgraded ${gym.name} to Lv.${gym.level}!` });
}

function handleRemoveGym(message: any): void {
    const gymId = typeof message.gymId === 'string' ? message.gymId : '';
    const idx = saveManager.save.gyms.findIndex(g => g.id === gymId);
    if (idx < 0) { return; }
    const [removed] = saveManager.save.gyms.splice(idx, 1);
    saveManager.updateMoney(saveManager.save.money + GYM_DEMOLISH_REFUND);
    if (!getPrimaryArmedGym()) { gymWaitingForMatch = false; }
    saveManager.scheduleSave();
    webview.postMessage({ type: 'money', value: saveManager.save.money, reward: GYM_DEMOLISH_REFUND });
    webview.postMessage({ type: 'gyms', value: saveManager.save.gyms });
    postGymChargeState();
    webview.postMessage({ type: 'show_message', text: `Demolished ${removed.name} (+${GYM_DEMOLISH_REFUND}G refund).` });
}

function getPrimaryArmedGym(): PokemonGym | undefined {
    if (!saveManager) { return undefined; }
    return saveManager.save.gyms.find(g => Array.isArray(g.assignedPets) && g.assignedPets.length > 0);
}

function getLocalGymStatus(): import('./lan-p2p').LanGymStatus | null {
    if (!saveManager || !canEditGame()) { return null; }
    const gym = getPrimaryArmedGym();
    if (!gym) { return null; }
    return {
        ready: Boolean(gymCharge?.isReady()),
        waiting: gymWaitingForMatch,
        autoAccept: Boolean(saveManager.save.gymAutoAccept),
        busy: Date.now() < gymBusyUntilMs,
        gymName: gym.name,
        gymLevel: gym.level,
        defenderCount: gym.assignedPets.length,
    };
}

function postGymChargeState(): void {
    if (!webview || !saveManager) { return; }
    webview.postMessage({
        type: 'gym_charge_state',
        charge: gymCharge?.getCharge() ?? 0,
        percent: gymCharge?.getPercent() ?? 0,
        ready: Boolean(gymCharge?.isReady()),
        waiting: gymWaitingForMatch,
        autoAccept: Boolean(saveManager.save.gymAutoAccept),
        history: saveManager.save.gymHistory ?? [],
    });
}

function applyGymPvpOutcome(result: GymPvpBattleResult, mySide: 'challenger' | 'defender'): void {
    if (!saveManager || settledGymBattles.has(result.battleId)) { return; }
    settledGymBattles.add(result.battleId);
    if (settledGymBattles.size > 64) {
        const first = settledGymBattles.values().next().value;
        if (first) { settledGymBattles.delete(first); }
    }

    const iWon = result.winnerSide === mySide;
    const myGym = getPrimaryArmedGym();
    const opponentName = mySide === 'challenger' ? result.defenderOwner : result.challengerOwner;

    if (myGym) {
        for (const petName of myGym.assignedPets) {
            const pet = saveManager.save.pets.find(p => p.name === petName);
            if (pet) {
                grantPetXp(pet, iWon ? result.winnerXpPerDefender : result.loserXpPerDefender);
            }
        }
        if (iWon) {
            myGym.wins += 1;
            myGym.prestige += result.prestigeDelta;
            if (myGym.wins % 3 === 0) { myGym.medals += 1; }
        }
    }

    let spriteCoinsDelta = 0;
    let goldDelta = 0;
    if (iWon) {
        spriteCoinsDelta = result.winnerSpriteCoins;
        goldDelta = result.goldLoot;
        saveManager.save.spriteCoins = (saveManager.save.spriteCoins ?? 0) + spriteCoinsDelta;
        saveManager.save.defenseMedals = (saveManager.save.defenseMedals ?? 0) + 1;
        saveManager.updateMoney(saveManager.save.money + goldDelta);
    } else {
        const actualLoss = Math.min(saveManager.save.money, result.goldLoot);
        goldDelta = -actualLoss;
        saveManager.updateMoney(Math.max(0, saveManager.save.money - actualLoss));
    }

    const entry = {
        battleId: result.battleId,
        opponent: opponentName,
        won: iWon,
        spriteCoinsDelta,
        goldDelta,
        timestamp: new Date().toISOString(),
    };
    saveManager.save.gymHistory = [entry, ...(saveManager.save.gymHistory ?? [])].slice(0, 5);
    saveManager.save.gymCharge = gymCharge?.getCharge() ?? 0;
    saveManager.saveGame();

    webview.postMessage({ type: 'money', value: saveManager.save.money });
    webview.postMessage({ type: 'sprite_coins', value: saveManager.save.spriteCoins ?? 0 });
    webview.postMessage({ type: 'gyms', value: saveManager.save.gyms });
    postGymChargeState();
    webview.postMessage({
        type: 'gym_pvp_battle',
        result,
        mySide,
        spriteCoinsDelta,
        goldDelta,
    });
    const summary = iWon
        ? `🏛️ Gym Victory vs ${opponentName}! +${spriteCoinsDelta} 💎${goldDelta > 0 ? ` +${goldDelta}G` : ''}`
        : `🛡️ Gym Defeat vs ${opponentName} (${goldDelta}G, +${result.loserXpPerDefender} XP)`;
    webview.postMessage({ type: 'show_message', text: summary });
}

async function handleIncomingLanGymChallenge(
    req: import('./lan-p2p').LanGymChallengeRequest,
): Promise<import('./lan-p2p').LanGymChallengeResponse> {
    if (!canEditGame() || !saveManager) {
        return { accepted: false, reason: 'Target window is read-only' };
    }
    if (Date.now() < gymBusyUntilMs) {
        return { accepted: false, busy: true, reason: 'Gym is currently in another battle' };
    }
    const myGym = getPrimaryArmedGym();
    if (!myGym || !gymCharge?.isReady()) {
        return { accepted: false, reason: 'Target Gym is not charged (100%)' };
    }
    if (!gymWaitingForMatch && !saveManager.save.gymAutoAccept) {
        return { accepted: false, reason: 'Target Gym requires manual challenge' };
    }
    const myTeam = buildGymFighterTeam(myGym, saveManager.save.pets);
    if (myTeam.length === 0 || req.challengerTeam.length === 0) {
        return { accepted: false, reason: 'Both Gyms need >= 1 defender' };
    }

    const vsCfg = vscode.workspace.getConfiguration('wpokemon');
    const defaults = getDefaultCloudIdentity();
    const myName = (vsCfg.get<string>('trainerName', '') ?? '').trim() || defaults.trainerName;

    gymCharge.consume();
    gymWaitingForMatch = false;
    gymBusyUntilMs = Date.now() + 12_000;

    const result = simulateGymPvpBattle({
        battleId: req.battleId,
        challengerOwner: req.challengerName,
        defenderOwner: myName,
        challengerGymName: req.challengerGymName,
        defenderGymName: myGym.name,
        challengerGymLevel: req.challengerGymLevel,
        defenderGymLevel: myGym.level,
        challengerTeam: req.challengerTeam,
        defenderTeam: myTeam,
        challengerGold: req.challengerGold,
        defenderGold: saveManager.save.money,
    });
    applyGymPvpOutcome(result, 'defender');
    return { accepted: true, result };
}

async function handleGymChallengePvp(message: any): Promise<void> {
    if (!canEditGame() || !saveManager) { return; }
    const gymId = typeof message?.gymId === 'string' ? message.gymId : '';
    const myGym = saveManager.save.gyms.find(g => g.id === gymId) ?? getPrimaryArmedGym();
    if (!myGym || myGym.assignedPets.length === 0) {
        webview.postMessage({ type: 'show_message', text: 'Assign at least 1 defender to your Gym first!' });
        return;
    }
    if (!gymCharge?.isReady()) {
        webview.postMessage({ type: 'show_message', text: `Gym battery at ${gymCharge?.getPercent() ?? 0}% (needs 100%).` });
        return;
    }
    if (Date.now() < gymBusyUntilMs) {
        webview.postMessage({ type: 'show_message', text: 'Gym battle already in progress.' });
        return;
    }
    const myTeam = buildGymFighterTeam(myGym, saveManager.save.pets);
    const battleId = `gym_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    if (!lanP2P || getSyncBackend() !== 'lan') {
        gymWaitingForMatch = true;
        postGymChargeState();
        webview.postMessage({ type: 'show_message', text: '⏳ Waiting for another Gym to be ready (enable LAN Sync to battle teammates).' });
        return;
    }

    const res = await lanP2P.sendGymChallengeToPeer({
        battleId,
        challengerGymName: myGym.name,
        challengerGymLevel: myGym.level,
        challengerTeam: myTeam,
        challengerGold: saveManager.save.money,
    });
    if (res.ok && res.response?.accepted && res.response.result) {
        gymCharge.consume();
        gymWaitingForMatch = false;
        gymBusyUntilMs = Date.now() + 12_000;
        applyGymPvpOutcome(res.response.result, 'challenger');
        return;
    }
    gymWaitingForMatch = true;
    postGymChargeState();
    webview.postMessage({
        type: 'show_message',
        text: res.response?.busy
            ? '⏳ Target Gym is busy — waiting for another Gym to be ready...'
            : '⏳ Waiting for another Gym to be ready for the challenge...',
    });
}

function handleGymToggleAutoAccept(message: any): void {
    if (!canEditGame() || !saveManager) { return; }
    saveManager.save.gymAutoAccept = Boolean(message?.enabled ?? !saveManager.save.gymAutoAccept);
    saveManager.scheduleSave();
    postGymChargeState();
}

function handleGymCancelWait(): void {
    gymWaitingForMatch = false;
    postGymChargeState();
}

function getSyncBackend(): 'lan' | 'cloudflare' | 'off' {
    const raw = (vscode.workspace.getConfiguration('wpokemon').get<string>('syncBackend', 'lan') ?? 'lan').trim().toLowerCase();
    if (raw === 'cloudflare' || raw === 'off') { return raw; }
    return 'lan';
}

function readCloudConfig(): CloudConfig | null {
    if (getSyncBackend() !== 'cloudflare') { return null; }
    const cfg = vscode.workspace.getConfiguration('wpokemon');
    const defaults = getDefaultCloudIdentity();
    const workerUrl = (cfg.get<string>('cloudWorkerUrl', '') ?? '').trim() || defaults.workerUrl;
    const teamCode = (cfg.get<string>('teamCode', '') ?? '').trim();
    const trainerId = (cfg.get<string>('trainerId', '') ?? '').trim() || defaults.trainerId;
    const trainerName = (cfg.get<string>('trainerName', '') ?? '').trim() || defaults.trainerName;
    const token = cachedCloudToken.length >= 6 ? cachedCloudToken : defaults.token;
    if (!teamCode) {
        return null;
    }
    return { workerUrl, teamCode, trainerId, trainerName, token };
}

function getArenaBattleDurationMs(): number {
    const cfg = vscode.workspace.getConfiguration('wpokemon');
    const exactSec = cfg.get<number>('arenaBattleDurationSeconds', 0);
    if (typeof exactSec === 'number' && Number.isFinite(exactSec) && exactSec > 0) {
        return Math.max(5000, Math.min(180_000, Math.round(exactSec * 1000)));
    }
    const rawMin = Number(cfg.get<number>('arenaBattleMinSeconds', 10));
    const rawMax = Number(cfg.get<number>('arenaBattleMaxSeconds', 20));
    const minSec = Number.isFinite(rawMin) ? Math.max(5, Math.min(180, rawMin)) : 10;
    const maxSec = Number.isFinite(rawMax) ? Math.max(minSec, Math.min(180, rawMax)) : Math.max(minSec, 20);
    const minMs = Math.round(minSec * 1000);
    const maxMs = Math.round(maxSec * 1000);
    return minMs + Math.floor(Math.random() * (maxMs - minMs + 1));
}

function findPokemonForm(specieOrForm: string): { name: string; sprite: string; spriteSize?: number; pmdId?: string } | undefined {
    const key = (specieOrForm || '').trim().toLowerCase();
    if (!key) { return undefined; }
    for (const sp of Object.values(Pokemons).flat()) {
        const exactForm = sp.forms.find(f => f.name.toLowerCase() === key);
        if (exactForm) { return exactForm; }
        if (sp.name.toLowerCase() === key) { return sp.forms[0]; }
    }
    for (const ext of getExtendedCatalog()) {
        const exactForm = ext.forms.find(f => f.name.toLowerCase() === key || f.sprite.toLowerCase() === key);
        if (exactForm) { return exactForm; }
        if (ext.name.toLowerCase() === key) { return ext.forms[0]; }
    }
    return undefined;
}

/**
 * Lazily caches an opponent's extended sprite in SpriteCache for battle rendering only,
 * WITHOUT unlocking the species in `save.unlockedExtendedSpecies`.
 */
async function ensureOpponentSpriteCached(specieOrForm: string): Promise<void> {
    if (!spriteCache) { return; }
    const form = findPokemonForm(specieOrForm);
    if (!form?.pmdId) { return; }
    if (!spriteCache.hasCachedSprite(form.sprite)) {
        await spriteCache.ensureSpriteCached(form.sprite, form.pmdId);
        sendSpriteUriOverrides();
    }
}

function getActiveRaiderPayload(): { specie: string; name: string; power: number; sprite: string; spriteSize: number } | null {
    if (!canEditGame()) { return null; }
    const raider = saveManager.save.pets.find(p => p.isRaider) ?? saveManager.save.pets[0];
    if (!raider) { return null; }
    const stats = getCombatStats(raider);
    const basePower = stats.atk + stats.def + getPetLevel(raider) * 2;
    const bonus = getRarityVictoryBonus(getActiveRaiderRarity(), { isShiny: isActiveRaiderShiny() });
    const power = Math.round(basePower * bonus.arenaPowerMultiplier);
    const norm = normalizePet(raider);
    return { specie: raider.specie, name: raider.name, power, sprite: norm.sprite, spriteSize: norm.spriteSize };
}

async function resolveIncomingRaid(raid: IncomingRaid): Promise<void> {
    if (!cloudSync || processedIncomingRaidIds.has(raid.id)) { return; }
    trackBoundedId(processedIncomingRaidIds, raid.id);

    // Pick strongest active defender in this garden
    let defender = saveManager.save.pets[0];
    let bestPower = 0;
    for (const pet of saveManager.save.pets) {
        const s = getCombatStats(pet);
        const p = s.atk + s.def + getPetLevel(pet) * 2;
        if (p >= bestPower) {
            bestPower = p;
            defender = pet;
        }
    }
    const defenderName = defender ? defender.name : 'Wild Guard';
    const defenderSpecie = defender ? defender.specie : 'eevee';
    const formMatch = findPokemonForm(raid.raider_specie);
    await ensureOpponentSpriteCached(raid.raider_specie);
    const combat = resolveElementalCombat(
        { specie: raid.raider_specie, power: raid.raider_power },
        { specie: defenderSpecie, power: Math.max(25, bestPower), restedBuff: Boolean((defender as { restedUntilMs?: number } | undefined)?.restedUntilMs && (defender as { restedUntilMs?: number }).restedUntilMs! > Date.now()), critBonus: getAiCritBonusFraction() },
    );
    const defenderWon = combat.defenderWon;
    const res = await cloudSync.resolveRaid(raid.id, defenderWon, defenderName);

    let defenderLevelUp = false;
    let defenderNewLevel = defender ? getPetLevel(defender) : 1;
    if (defender) {
        const xpRes = grantPetXp(defender, combat.defenderXpGain);
        defenderLevelUp = xpRes.leveledUp;
        defenderNewLevel = xpRes.newLevel;
    }

    if (defenderWon) {
        saveManager.save.defenseMedals = (saveManager.save.defenseMedals ?? 0) + 1;
        awardVictorySpriteCoins();
    }
    saveManager.scheduleSave();
    webview.postMessage({ type: 'pokedex_silent', pets: saveManager.save.pets });

    const defNorm = defender ? normalizePet(defender) : { form: 'eevee', sprite: 'eevee', spriteSize: 32 };
    const atkSpriteKey = formMatch?.sprite ?? raid.raider_specie.toLowerCase().replaceAll(' ', '_');
    const atkPmdId = formMatch?.pmdId;
    const defForm = findPokemonForm(defenderSpecie);

    webview.postMessage({
        type: 'pokedex_silent',
        pets: saveManager.save.pets,
    });
    const cloudInDurMs = getArenaBattleDurationMs();
    showActiveDuelControls(cloudInDurMs);
    void routeDuel({
        nativeArenaUrl: getNativeArenaUrl(),
        payload: {
            ...getNativeArenaDisplayOptions(),
            type: 'arena_battle_start',
            raidId: raid.id,
            durationMs: cloudInDurMs,
            attackerOwner: raid.attacker_name,
            attackerPetName: raid.raider_name,
            attackerSpecie: raid.raider_specie,
            attackerSprite: atkSpriteKey,
            attackerSpritePath: spriteCache?.hasCachedSprite(atkSpriteKey) ? spriteCache.getCachedPath(atkSpriteKey) : undefined,
            attackerPmdId: atkPmdId,
            attackerSpriteSize: formMatch?.spriteSize ?? 32,
            defenderOwner: 'You',
            defenderPetName: defenderName,
            defenderSpecie,
            defenderSprite: defNorm.sprite,
            defenderShiny: Boolean(defender?.isShiny),
            defenderSpritePath: spriteCache?.hasCachedSprite(defNorm.sprite) ? spriteCache.getCachedPath(defNorm.sprite) : undefined,
            defenderPmdId: defForm?.pmdId,
            defenderSpriteSize: defNorm.spriteSize,
            defenderWon,
            attackerElement: combat.attackerElement,
            defenderElement: combat.defenderElement,
            attackerEffectiveness: combat.attackerEffectiveness,
            defenderEffectiveness: combat.defenderEffectiveness,
            rounds: combat.rounds,
            summary: res?.summary ?? `${raid.attacker_name}'s ${raid.raider_name} raided your garden!`,
        },
        postToFarm: (msg) => webview.postMessage(msg),
    });
}

async function syncCloudTick(force = false): Promise<void> {
    if (getSyncBackend() !== 'cloudflare') { return; }
    if (!cloudSync || !cloudSync.isConfigured()) { return; }
    const focused = vscode.window?.state?.focused ?? true;
    try {
        const flushRes = await cloudSync.flushActivity(getActiveRaiderPayload());
        if (flushRes?.dispatchedRaid) {
            webview.postMessage({
                type: 'raider_departed',
                petName: flushRes.dispatchedRaid.raiderName,
                targetName: flushRes.dispatchedRaid.targetName,
            });
            webview.postMessage({
                type: 'show_message',
                text: `⚔ Raider ${flushRes.dispatchedRaid.raiderName} departed to ${flushRes.dispatchedRaid.targetName}'s garden!`,
            });
        } else if (Date.now() >= nextAutoRaidAtMs && focused && arenaCharge?.consumeForDuel(getActiveRaiderRarity(), Date.now(), isActiveRaiderShiny())) {
            nextAutoRaidAtMs = Date.now() + (15 + Math.floor(Math.random() * 10)) * 60_000;
            saveManager.save.arenaCharge = arenaCharge.getCharge();
            saveManager.scheduleSave();
            const raider = getActiveRaiderPayload();
            if (raider) {
                const autoRes = await cloudSync.forceRaid(raider);
                if (autoRes?.dispatchedRaid) {
                    webview.postMessage({
                        type: 'raider_departed',
                        petName: autoRes.dispatchedRaid.raiderName,
                        targetName: autoRes.dispatchedRaid.targetName,
                    });
                }
            }
        }
        const sync = await cloudSync.pollTeamSync(focused, force, Date.now(), webview.isWebviewVisible());
        if (!sync || sync.notModified) { return; }

        for (const raid of sync.incomingRaids) {
            await resolveIncomingRaid(raid);
        }

        const cfg = readCloudConfig();
        for (const resRaid of sync.recentResolved ?? []) {
            if (cfg && resRaid.attacker_id === cfg.trainerId && !notifiedResolvedRaidIds.has(resRaid.id)) {
                trackBoundedId(notifiedResolvedRaidIds, resRaid.id);
                const won = resRaid.winner_id === cfg.trainerId;
                const raiderPet = saveManager.save.pets.find(p => p.isRaider) ?? saveManager.save.pets[0];
                let raiderLeveledUp = false;
                let raiderNewLevel = raiderPet ? getPetLevel(raiderPet) : 1;
                if (raiderPet) {
                    const xpRes = grantPetXp(raiderPet, won ? 22 : 8);
                    raiderLeveledUp = xpRes.leveledUp;
                    raiderNewLevel = xpRes.newLevel;
                }
                if (won) {
                    saveManager.save.raidStars = (saveManager.save.raidStars ?? 0) + 1;
                    awardVictorySpriteCoins();
                }
                saveManager.scheduleSave();
                webview.postMessage({ type: 'pokedex_silent', pets: saveManager.save.pets });
                webview.postMessage({
                    type: 'raider_returned',
                    petName: raiderPet?.name,
                    raidId: resRaid.id,
                    won,
                    leveledUp: raiderLeveledUp,
                    newLevel: raiderNewLevel,
                    summary: resRaid.summary,
                });
            }
        }

        if (force) {
            webview.postMessage({
                type: 'team_sync_state',
                configured: true,
                teamCode: cfg?.teamCode ?? '',
                trainerId: cfg?.trainerId ?? '',
                trainerName: cfg?.trainerName ?? '',
                workerUrl: cfg?.workerUrl ?? '',
                sync,
            });
        }
    } catch (err) {
        log('Cloud team sync skipped:', err);
    }
}

async function handleForceRaid(message?: any): Promise<void> {
    if (studyManager?.isBaselineMode()) {
        studyManager.recordShadowDuel();
    }
    if (getSyncBackend() === 'lan') {
        const cfg = vscode.workspace.getConfiguration('wpokemon');
        const teamCode = (cfg.get<string>('teamCode', '') ?? '').trim();
        if (!teamCode) {
            const msg = 'Enter your Group Name in Team Sync first!';
            webview.postMessage({ type: 'show_message', text: msg });
            await handleRequestTeamSync();
            return;
        }
        let raider = getActiveRaiderPayload();
        if (!raider) {
            if (saveManager.save.pets.length === 0) {
                webview.postMessage({ type: 'show_message', text: 'Add at least 1 Pokémon first!' });
                return;
            }
            saveManager.save.pets[0].isRaider = true;
            saveManager.scheduleSave();
            webview.postMessage({ type: 'raider_updated', petIndex: 0, isRaider: true, petName: saveManager.save.pets[0].name });
            raider = getActiveRaiderPayload();
        }
        if (!raider || !lanP2P) { return; }
        await lanP2P.scanLocalhostPorts();
        const targetId = typeof message?.targetId === 'string' ? message.targetId.trim() : undefined;
        const hasCodingBuff = (saveManager.save.streak?.currentStreak ?? 0) > 0 || evaluateLocalAiFocus(undefined).buffActive;
        const critBonus = getAiCritBonusFraction() + (getRarityVictoryBonus(getActiveRaiderRarity(), { isShiny: isActiveRaiderShiny() }).critBonusPct / 100);
        const res = await lanP2P.sendRaidToPeer(raider, targetId, { codingBuff: hasCodingBuff, critBonus });
        if (!res.ok) {
            const errTxt = `❌ ${res.error ?? 'No LAN peers found yet'}`;
            webview.postMessage({ type: 'show_message', text: errTxt });
            void vscode.window.showWarningMessage(errTxt);
            return;
        }
        const battleDurationMs = getArenaBattleDurationMs();
        if (!res.outcome?.combat) {
            const pendingTxt = `⚔ ${raider.name} departed via LAN Hub to raid ${res.targetName ?? 'Teammate'} (awaiting result)...`;
            webview.postMessage({ type: 'raider_departed', petName: raider.name, targetName: res.targetName ?? 'Teammate', durationMs: battleDurationMs });
            webview.postMessage({ type: 'show_message', text: pendingTxt });
            return;
        }
        const txt = `⚔ ${raider.name} left via LAN to raid ${res.targetName ?? 'Teammate'}!`;
        webview.postMessage({ type: 'raider_departed', petName: raider.name, targetName: res.targetName ?? 'Teammate', durationMs: battleDurationMs });
        webview.postMessage({ type: 'show_message', text: txt });
        const atkForm = findPokemonForm(raider.specie);
        const targetPeer = lanP2P.getActivePeers().find(
            p => (res.targetInstanceId && p.instanceId === res.targetInstanceId) || p.instanceId === targetId || p.displayName === res.targetName,
        );
        const realDef = res.targetRaider ?? targetPeer?.raider;
        const previewDefSpecie = (res.outcome.defenderSpecie || realDef?.specie || 'pikachu').toLowerCase();
        const previewDefName = res.outcome.defenderName || realDef?.name || previewDefSpecie;
        const previewDefForm = findPokemonForm(previewDefSpecie);
        const authCombat = res.outcome.combat;
        if (res.raidId) { trackBoundedId(notifiedResolvedRaidIds, `duel:${res.raidId}`); }
        showActiveDuelControls(battleDurationMs);
        void routeDuel({
            nativeArenaUrl: getNativeArenaUrl(),
            payload: {
                ...getNativeArenaDisplayOptions(),
                type: 'arena_battle_start',
                raidId: res.raidId ?? `lan_${Date.now()}`,
                durationMs: battleDurationMs,
                attackerOwner: 'You',
                attackerPetName: raider.name,
                attackerSpecie: raider.specie,
                attackerSprite: raider.sprite ?? atkForm?.sprite ?? raider.specie.toLowerCase().replaceAll(' ', '_'),
                attackerSpriteSize: raider.spriteSize ?? atkForm?.spriteSize ?? 32,
                attackerShiny: isActiveRaiderShiny(),
                defenderOwner: res.targetName ?? 'LAN Peer',
                defenderPetName: previewDefName,
                defenderSpecie: previewDefSpecie,
                defenderSprite: res.outcome.defenderSprite ?? realDef?.sprite ?? previewDefForm?.sprite ?? previewDefSpecie.replaceAll(' ', '_'),
                defenderSpriteSize: res.outcome.defenderSpriteSize ?? realDef?.spriteSize ?? previewDefForm?.spriteSize ?? 32,
                defenderWon: authCombat.defenderWon,
                attackerElement: authCombat.attackerElement,
                defenderElement: authCombat.defenderElement,
                attackerEffectiveness: authCombat.attackerEffectiveness,
                defenderEffectiveness: authCombat.defenderEffectiveness,
                rounds: authCombat.rounds,
                weather: authCombat.weather,
                wagerCoins: res.outcome.wagerCoins ?? (500 + (authCombat.underdogBonus ?? 0)),
                attackerCodingBuff: hasCodingBuff,
                attackerStreak: arenaWinStreak,
                summary: res.outcome.summary ?? txt,
            },
            postToFarm: (msg) => webview.postToArena(msg),
        });
        return;
    }

    if (!cloudSync?.isConfigured()) {
        const msg = 'Configure Team Sync (Worker URL, Group, Trainer ID & Secret Token) first!';
        webview.postMessage({ type: 'show_message', text: msg });
        void vscode.window.showInformationMessage(msg);
        await handleRequestTeamSync();
        return;
    }
    let raider = getActiveRaiderPayload();
    if (!raider) {
        if (saveManager.save.pets.length === 0) {
            const msg = 'Add at least 1 Pokémon first!';
            webview.postMessage({ type: 'show_message', text: msg });
            void vscode.window.showInformationMessage(msg);
            return;
        }
        saveManager.save.pets[0].isRaider = true;
        saveManager.scheduleSave();
        webview.postMessage({ type: 'raider_updated', petIndex: 0, isRaider: true, petName: saveManager.save.pets[0].name });
        raider = getActiveRaiderPayload();
    }
    if (!raider) { return; }

    try {
        const targetId = typeof message?.targetId === 'string' ? message.targetId.trim() : undefined;
        const res = await cloudSync.forceRaid(raider, Date.now(), targetId);
        if (res?.dispatchedRaid) {
            const txt = `⚔ ${res.dispatchedRaid.raiderName} left your farm to raid ${res.dispatchedRaid.targetName}!`;
            webview.postMessage({
                type: 'raider_departed',
                petName: res.dispatchedRaid.raiderName,
                targetName: res.dispatchedRaid.targetName,
            });
            webview.postMessage({ type: 'show_message', text: txt });
            void vscode.window.showInformationMessage(txt);
            const atkForm = findPokemonForm(raider.specie);
            const previewCombat = resolveElementalCombat(
                { specie: raider.specie, power: raider.power },
                { specie: 'pikachu', power: Math.max(25, raider.power) },
            );
            const cloudOutDurMs = getArenaBattleDurationMs();
            showActiveDuelControls(cloudOutDurMs);
            void routeDuel({
                nativeArenaUrl: getNativeArenaUrl(),
                payload: {
                    ...getNativeArenaDisplayOptions(),
                    type: 'arena_battle_start',
                    raidId: res.dispatchedRaid?.id ?? `out_${Date.now()}`,
                    durationMs: cloudOutDurMs,
                    attackerOwner: 'You',
                    attackerPetName: raider.name,
                    attackerSpecie: raider.specie,
                    attackerSprite: atkForm?.sprite ?? raider.specie.toLowerCase().replaceAll(' ', '_'),
                    attackerSpriteSize: atkForm?.spriteSize ?? 32,
                    attackerShiny: isActiveRaiderShiny(),
                    defenderOwner: res.dispatchedRaid?.targetName ?? 'Team',
                    defenderPetName: 'Guard',
                    defenderSpecie: 'pikachu',
                    defenderSprite: 'pikachu',
                    defenderSpriteSize: 32,
                    defenderWon: previewCombat.defenderWon,
                    attackerElement: previewCombat.attackerElement,
                    defenderElement: previewCombat.defenderElement,
                    attackerEffectiveness: previewCombat.attackerEffectiveness,
                    defenderEffectiveness: previewCombat.defenderEffectiveness,
                    rounds: previewCombat.rounds,
                    summary: txt,
                },
                postToFarm: (msg) => webview.postMessage(msg),
            });
        } else {
            const errTxt = res?.error ? `❌ ${res.error}` : 'No teammates found in your group yet!';
            webview.postMessage({ type: 'show_message', text: errTxt });
            void vscode.window.showWarningMessage(errTxt);
        }
    } catch (err) {
        const errTxt = `❌ Force Raid failed: ${String(err)}`;
        webview.postMessage({ type: 'show_message', text: errTxt });
        void vscode.window.showErrorMessage(errTxt);
    }
}

const BOSS_PORTAL_COST = 5000;

function resolveActiveBossInfo(): { bossSpecie: string; bossName: string; hpPct: number; showBadge: boolean } {
    const cfg = vscode.workspace.getConfiguration('wpokemon');
    const lanSync = cfg.get<boolean>('bossLanSync', true);
    const teamSeed = cfg.get<string>('teamCode', '') || 'LAN';
    const weekly = getWeeklyBossForDate(Date.now(), teamSeed);
    const synced = lanSync ? lanP2P?.getSyncedBoss() : undefined;

    let bossSpecie = synced?.specie || weekly.specie;
    let bossName = synced?.name || weekly.name;
    const cfgSpecie = (cfg.get<string>('bossOverlaySpecies', 'auto') || 'auto').trim().toLowerCase();
    const cfgName = (cfg.get<string>('bossOverlayName', 'auto') || 'auto').trim();
    if (cfgSpecie !== 'auto') {
        bossSpecie = cfgSpecie;
    }
    if (cfgName !== 'auto') {
        bossName = cfgName;
    }
    const maxHp = Math.max(1, synced?.maxHp ?? weekly.maxHp);
    const curHp = Math.max(0, synced?.hp ?? maxHp);
    const hpPct = Math.max(0, Math.min(100, Math.round((curHp / maxHp) * 100)));
    const showBadge = cfg.get<boolean>('bossOverlayShowBadge', true);
    return { bossSpecie, bossName, hpPct, showBadge };
}

function postBossRaidState(): void {
    const { bossName, hpPct, showBadge } = resolveActiveBossInfo();
    const slayers = saveManager.save.pets.filter(p => p.isBossSlayer).map(p => p.name);
    const bossCharge = Math.max(0, Math.min(100, Math.floor(saveManager.save.bossCharge ?? 0)));
    const hasPortal = saveManager.save.decoration.some(d => d.name === 'boss_portal');
    webview.postMessage({
        type: 'boss_raid_state',
        bossCharge,
        bossName,
        hpPct,
        slayers,
        slayersCount: slayers.length,
        hasPortal,
        active: showBadge && (saveManager.save.pets.length > 0 || slayers.length > 0 || bossCharge > 0 || hasPortal),
    });
}

function handlePlaceBossPortal(message: any): void {
    const existing = saveManager.save.decoration.find(d => d.name === 'boss_portal');
    if (existing) {
        webview.postMessage({ type: 'show_message', text: 'You already built a ⚡ Boss Portal in your garden!' });
        return;
    }
    if (saveManager.save.money < BOSS_PORTAL_COST) {
        webview.postMessage({ type: 'show_message', text: `Need ${BOSS_PORTAL_COST}G to build the ⚡ Boss Portal!` });
        return;
    }
    const x = isFiniteNumber(message.x) ? Math.max(24, Math.round(message.x)) : 180;
    const y = isFiniteNumber(message.y) ? Math.max(24, Math.round(message.y)) : 68;
    saveManager.updateMoney(saveManager.save.money - BOSS_PORTAL_COST);
    telemetry.trackGoldSpent(BOSS_PORTAL_COST);
    addProgress('goldSpentTotal', BOSS_PORTAL_COST);
    const decor: Decoration = { x, y, category: 'buildings', name: 'boss_portal', note: '⚡ Boss Raid Portal' };
    saveManager.save.decoration.push(decor);
    saveManager.scheduleSave();
    webview.postMessage({ type: 'money', value: saveManager.save.money });
    loadDecor(decor);
    postBossRaidState();
    webview.postMessage({ type: 'show_message', text: '⚡ Boss Portal built! Hover or click it to inspect live Boss Raids.' });
}

function handleMoveBossPortal(message: any): void {
    const portal = saveManager.save.decoration.find(d => d.name === 'boss_portal');
    if (!portal) { return; }
    if (isFiniteNumber(message.x) && isFiniteNumber(message.y)) {
        portal.x = Math.max(0, Math.round(message.x));
        portal.y = Math.max(0, Math.round(message.y));
        saveManager.scheduleSave();
    }
}

function handleRemoveBossPortal(): void {
    const idx = saveManager.save.decoration.findIndex(d => d.name === 'boss_portal');
    if (idx < 0) { return; }
    saveManager.save.decoration.splice(idx, 1);
    const refund = Math.floor(BOSS_PORTAL_COST / 2);
    saveManager.updateMoney(saveManager.save.money + refund);
    saveManager.scheduleSave();
    webview.postMessage({ type: 'money', value: saveManager.save.money });
    postBossRaidState();
    webview.postMessage({ type: 'show_message', text: `⚡ Boss Portal demolished (+${refund}G refund).` });
}

function handleBossHoverInspect(message: any): void {
    const nativeUrl = getNativeArenaUrl();
    if (!nativeUrl) { return; }
    const cfg = vscode.workspace.getConfiguration('wpokemon');
    const { bossSpecie, bossName, hpPct } = resolveActiveBossInfo();
    const opacity = Math.max(0.05, Math.min(1.0, Number(cfg.get<number>('bossOverlayOpacity', 0.18))));
    const size = Math.max(32, Math.min(128, Math.round(Number(cfg.get<number>('bossOverlaySize', 52)))));
    const corner = cfg.get<'top-right' | 'top-left' | 'bottom-right' | 'bottom-left'>('bossOverlayCorner', 'top-right');
    const speed = Math.max(0.4, Math.min(3.0, Number(cfg.get<number>('bossOverlaySpeed', 1.0))));
    const showSlayers = cfg.get<boolean>('bossOverlayShowSlayers', true);
    const showHp = cfg.get<boolean>('bossOverlayShowHp', true);
    const showCharge = cfg.get<boolean>('bossOverlayShowCharge', true);
    const slayers = saveManager.save.pets.filter(p => p.isBossSlayer).map(p => p.name);
    const hasPortal = saveManager.save.decoration.some(d => d.name === 'boss_portal');
    const bossCharge = Math.max(0, Math.min(100, Math.floor(saveManager.save.bossCharge ?? 0)));
    const fighting = canDeployBossRaid(
        hasPortal,
        saveManager.save.pets.filter(p => p.isBossSlayer),
        bossCharge,
    ).ok;
    void sendNativeBossInspect(nativeUrl, {
        show: Boolean(message?.show),
        bossName,
        bossSpecie,
        bossPmdId: findPokemonForm(bossSpecie)?.pmdId,
        hpPct,
        bossCharge,
        fighting,
        hasPortal,
        slayers,
        opacity,
        size,
        corner,
        speed,
        showSlayers,
        showHp,
        showCharge,
    });
}

function handleToggleBossSlayer(message: any): void {
    const hasPortal = saveManager.save.decoration.some(d => d.name === 'boss_portal');
    const petIndex = message.petIndex;
    if (!isFiniteNumber(petIndex) || petIndex < 0 || petIndex >= saveManager.save.pets.length) { return; }
    const target = saveManager.save.pets[petIndex];
    const nextState = !target.isBossSlayer;
    if (nextState && !hasPortal) {
        webview.postMessage({
            type: 'show_message',
            text: 'Build ⚡ Boss Portal (5,000G) in your garden first to unlock Boss Slayers!',
        });
        return;
    }
    const res = assignExclusiveRole(
        saveManager.save.pets,
        saveManager.save.gyms,
        target.name,
        nextState ? 'boss_slayer' : 'none',
    );
    if (!res.ok) {
        webview.postMessage({ type: 'show_message', text: res.reason ?? 'Cannot assign Boss Slayer.' });
        return;
    }
    saveManager.scheduleSave();
    webview.postMessage({
        type: 'boss_slayer_updated',
        petIndex,
        isBossSlayer: nextState,
        petName: target.name,
    });
    postBossRaidState();
    webview.postMessage({
        type: 'show_message',
        text: nextState ? `⚡ ${target.name} joined the Boss Slayer Vanguard!` : `${target.name} stepped down from Boss Slayer.`,
    });
}

function handleToggleRaider(message: any): void {
    const petIndex = message.petIndex;
    if (!isFiniteNumber(petIndex) || petIndex < 0 || petIndex >= saveManager.save.pets.length) { return; }
    const target = saveManager.save.pets[petIndex];
    const nextState = !target.isRaider;
    const res = assignExclusiveRole(
        saveManager.save.pets,
        saveManager.save.gyms,
        target.name,
        nextState ? 'arena_leader' : 'none',
    );
    if (!res.ok) {
        webview.postMessage({ type: 'show_message', text: res.reason ?? 'Cannot set Arena Leader.' });
        return;
    }
    saveManager.scheduleSave();
    webview.postMessage({
        type: 'raider_updated',
        petIndex,
        isRaider: nextState,
        petName: target.name,
    });
    postBossRaidState();
    syncFromMcpBridge();
    lanP2P?.broadcastBeacon();
    void syncDesktopCompanion();
    webview.postMessage({
        type: 'show_message',
        text: nextState ? `★ ${target.name} is now your Arena Leader!` : `${target.name} is no longer Arena Leader.`,
    });
}

async function syncDesktopCompanion(): Promise<void> {
    const cfg = vscode.workspace.getConfiguration('wpokemon');
    const enabled = cfg.get<boolean>('desktopCompanion', false);
    const nativeUrl = getNativeArenaUrl();
    if (!nativeUrl) { return; }
    const leader = saveManager.save.pets.find(p => p.isRaider) ?? saveManager.save.pets[0];
    if (enabled) {
        await triggerNativeArenaAutoStart();
    }
    const leaderSpecie = (leader?.sprite || leader?.form || leader?.specie || 'pikachu').toLowerCase();
    const leaderForm = findPokemonForm(String(leader?.form || leader?.specie || leaderSpecie)) ?? findPokemonForm(leaderSpecie);
    await sendNativeCompanionUpdate(nativeUrl, {
        enabled: enabled && Boolean(leader),
        petName: leader?.name ?? 'Pikachu',
        specie: (leaderForm?.sprite || leaderSpecie).toLowerCase().replace(/\s+/g, '_'),
        pmdId: leaderForm?.pmdId,
        edge: cfg.get<'bottom' | 'top'>('desktopCompanionEdge', 'bottom'),
        opacity: Math.max(0.05, Math.min(1.0, Number(cfg.get<number>('desktopCompanionOpacity', 0.45)))),
        size: Math.max(24, Math.min(96, Math.round(Number(cfg.get<number>('desktopCompanionSize', 36))))),
        speed: Math.max(0.4, Math.min(3.0, Number(cfg.get<number>('desktopCompanionSpeed', 1.2)))),
        cursorGhostPx: Math.max(0, Math.min(150, Math.round(Number(cfg.get<number>('desktopCompanionCursorGhostPx', 60))))),
        stealthDoor: 'none',
        deepWork: Boolean(leader && (leader.friendship ?? 0) >= 120),
        hasCodeErrors: vscode.languages.getDiagnostics().some(([, diags]) => diags.some(d => d.severity === vscode.DiagnosticSeverity.Error)),
        aura: leader?.aura ?? 'none',
        friends: (lanP2P?.getActivePeers?.() ?? [])
            .filter(p => Boolean(p.raider?.specie))
            .slice(0, 6)
            .map(p => {
                const rawSpecie = String(p.raider?.sprite || p.raider?.specie || 'pikachu');
                const form = findPokemonForm(rawSpecie) ?? findPokemonForm(String(p.raider?.specie || rawSpecie));
                return {
                    name: p.displayName || p.trainerId,
                    specie: (form?.sprite || rawSpecie).toLowerCase().replace(/\s+/g, '_'),
                    pmdId: form?.pmdId,
                };
            }),
    });
    const health = await checkNativeArenaHealthInfo(nativeUrl);
    if (enabled && health.lastOverlayError) {
        log(`Native Overlay error: ${health.lastOverlayError}`);
    }
    webview?.postMessage({
        type: 'sendero_state',
        active: Boolean(enabled && leader && health.ok && !health.lastOverlayError),
        petName: leader?.name,
    });
}

let awayVisitingUntilMs = 0;

async function pollTrailEventsFromNative(): Promise<void> {
    if (!canEditGame()) { return; }
    const nativeUrl = getNativeArenaUrl();
    if (!nativeUrl) { return; }
    try {
        const res = await fetch(`${nativeUrl.replace(/\/+$/, '')}/companion/events`);
        if (!res.ok) { return; }
        const data = await res.json() as { events?: Array<{ kind?: string; detail?: string; goldDelta?: number; xpDelta?: number }> };
        const events = Array.isArray(data?.events) ? data.events : [];
        if (events.length === 0) { return; }
        let goldGain = 0;
        let xpGain = 0;
        let lastVisibleDetail = '';
        for (const ev of events) {
            if (ev.kind === 'friend_visit_request' && ev.detail && lanP2P) {
                if (Date.now() < awayVisitingUntilMs) { continue; }
                const visitResp = await lanP2P.requestTrailVisit(ev.detail, 12000);
                if (visitResp.accepted && visitResp.friendName) {
                    const rawSpecie = String(visitResp.friendSprite || visitResp.friendSpecie || 'pikachu');
                    const form = findPokemonForm(rawSpecie) ?? findPokemonForm(String(visitResp.friendSpecie || rawSpecie));
                    const spriteKey = (form?.sprite || rawSpecie).toLowerCase().replace(/\s+/g, '_');
                    await fetch(`${nativeUrl.replace(/\/+$/, '')}/companion/trail-visit`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            action: 'arrive',
                            friendName: visitResp.friendName,
                            friendSpecie: spriteKey,
                            friendPmdId: form?.pmdId,
                            durationMs: 10000,
                        }),
                    }).catch(() => {});
                }
                continue;
            }
            goldGain += Math.min(25, Math.max(0, Math.floor(Number(ev.goldDelta) || 0)));
            xpGain += Math.min(20, Math.max(0, Math.floor(Number(ev.xpDelta) || 0)));
            if (ev.detail) { lastVisibleDetail = ev.detail; }
        }
        if (goldGain > 0) {
            saveManager.updateMoney(saveManager.save.money + goldGain);
            webview.postMessage({ type: 'money', value: saveManager.save.money });
        }
        const leader = saveManager.save.pets.find(p => p.isRaider) ?? saveManager.save.pets[0];
        if (leader && xpGain > 0) {
            grantPetXpWithItem(leader, xpGain);
        }
        if (lastVisibleDetail) {
            webview.postMessage({ type: 'show_message', text: `🐾 ${lastVisibleDetail}` });
        }
        if (goldGain > 0 || xpGain > 0) {
            saveManager.scheduleSave();
        }
    } catch {
        // Native server not running
    }
}

function syncFromMcpBridge(): void {
    if (!canEditGame()) { return; }
    const res = consumePendingMcpEvents(saveManager.save.consumedMcpEventIds);
    let dirty = false;
    if (res.consumedEvents.length > 0) {
        saveManager.save.consumedMcpEventIds = res.nextConsumedIds;
        if (res.arenaDelta > 0) {
            saveManager.save.arenaCharge = Math.min(200, (saveManager.save.arenaCharge ?? 0) + res.arenaDelta);
            arenaCharge?.recordEvent('ai', Date.now(), Math.max(1, res.arenaDelta / 25));
        }
        if (res.gymDelta > 0) {
            saveManager.save.gymCharge = Math.min(100, (saveManager.save.gymCharge ?? 0) + res.gymDelta);
        }
        if (res.bossDelta > 0) {
            saveManager.save.bossCharge = Math.min(100, (saveManager.save.bossCharge ?? 0) + res.bossDelta);
        }
        dirty = true;
        saveManager.scheduleSave();
        postGymChargeState();
        postBossRaidState();
    }
    syncExtensionToMcpState({
        arenaCharge: saveManager.save.arenaCharge ?? 0,
        gymCharge: saveManager.save.gymCharge ?? 0,
        bossCharge: saveManager.save.bossCharge ?? 0,
    });
    if (dirty && res.consumedEvents.length > 0) {
        const last = res.consumedEvents[res.consumedEvents.length - 1];
        webview.postMessage({
            type: 'show_message',
            text: `🤖 ${last.agentName ?? 'Agent'} +${res.arenaDelta} Arena / +${res.bossDelta} Boss Charge!`,
        });
    }
}

async function ensureAutoCloudConfig(teamCodeOverride?: string): Promise<void> {
    const cfg = vscode.workspace.getConfiguration('wpokemon');
    const defaults = getDefaultCloudIdentity();
    const workerUrl = (cfg.get<string>('cloudWorkerUrl', '') ?? '').trim() || defaults.workerUrl;
    const trainerId = (cfg.get<string>('trainerId', '') ?? '').trim() || defaults.trainerId;
    const trainerName = (cfg.get<string>('trainerName', '') ?? '').trim() || defaults.trainerName;
    const token = cachedCloudToken.length >= 6 ? cachedCloudToken : defaults.token;

    await cfg.update('cloudWorkerUrl', workerUrl, vscode.ConfigurationTarget.Global);
    await cfg.update('trainerId', trainerId, vscode.ConfigurationTarget.Global);
    await cfg.update('trainerName', trainerName, vscode.ConfigurationTarget.Global);
    if (typeof teamCodeOverride === 'string' && teamCodeOverride.trim()) {
        await cfg.update('teamCode', teamCodeOverride.trim().toUpperCase(), vscode.ConfigurationTarget.Global);
    }
    cachedCloudToken = token;
    await extensionSecrets?.store('wpokemon.cloudToken', token);
    await extensionGlobalState?.update('wpokemon.cloudTokenFallback', token);
}

async function handleSaveCloudSetup(message: any): Promise<void> {
    const defaults = getDefaultCloudIdentity();
    const cfg = vscode.workspace.getConfiguration('wpokemon');
    const workerUrl = (typeof message.workerUrl === 'string' && message.workerUrl.trim())
        ? message.workerUrl.trim()
        : ((cfg.get<string>('cloudWorkerUrl', '') ?? '').trim() || defaults.workerUrl);
    const teamCode = typeof message.teamCode === 'string' ? message.teamCode.trim().toUpperCase() : '';
    const trainerId = (typeof message.trainerId === 'string' && message.trainerId.trim())
        ? message.trainerId.trim()
        : ((cfg.get<string>('trainerId', '') ?? '').trim() || defaults.trainerId);
    const trainerName = (typeof message.trainerName === 'string' && message.trainerName.trim())
        ? message.trainerName.trim()
        : ((cfg.get<string>('trainerName', '') ?? '').trim() || defaults.trainerName);
    const explicitToken = typeof message.token === 'string' ? message.token.trim() : '';
    const token = explicitToken.length >= 6
        ? explicitToken
        : (cachedCloudToken.length >= 6 ? cachedCloudToken : defaults.token);

    await cfg.update('cloudWorkerUrl', workerUrl, vscode.ConfigurationTarget.Global);
    await cfg.update('teamCode', teamCode, vscode.ConfigurationTarget.Global);
    await cfg.update('trainerId', trainerId, vscode.ConfigurationTarget.Global);
    await cfg.update('trainerName', trainerName, vscode.ConfigurationTarget.Global);
    if (getSyncBackend() === 'lan') {
        lanP2P?.broadcastBeacon();
        await handleRequestTeamSync();
        webview.postMessage({ type: 'show_message', text: `🌐 LAN Group '${teamCode}' saved! Discovering teammates...` });
        return;
    }
    cachedCloudToken = token;
    await extensionSecrets?.store('wpokemon.cloudToken', token);
    await extensionGlobalState?.update('wpokemon.cloudTokenFallback', token);
    cloudSync?.resetRegistration();
    await syncCloudTick(true);
}

async function handleRequestTeamSync(): Promise<void> {
    if (getSyncBackend() !== 'cloudflare') {
        const vsCfg = vscode.workspace.getConfiguration('wpokemon');
        const defaults = getDefaultCloudIdentity();
        const teamCode = (vsCfg.get<string>('teamCode', '') ?? '').trim();
        if (getSyncBackend() === 'lan' && lanP2P) {
            lanP2P.broadcastBeacon();
            await lanP2P.scanLocalhostPorts();
        }
        webview.postMessage({
            type: 'team_sync_state',
            backend: getSyncBackend(),
            configured: Boolean(teamCode),
            teamCode,
            trainerId: (vsCfg.get<string>('trainerId', '') ?? '').trim() || defaults.trainerId,
            trainerName: (vsCfg.get<string>('trainerName', '') ?? '').trim() || defaults.trainerName,
            lanPort: lanP2P?.getPort() ?? 0,
            lanPeers: lanP2P?.getActivePeers() ?? [],
        });
        return;
    }
    const cfg = readCloudConfig();
    if (!cfg || !cloudSync?.isConfigured()) {
        const vsCfg = vscode.workspace.getConfiguration('wpokemon');
        const defaults = getDefaultCloudIdentity();
        webview.postMessage({
            type: 'team_sync_state',
            configured: false,
            workerUrl: (vsCfg.get<string>('cloudWorkerUrl', '') ?? '').trim() || defaults.workerUrl,
            teamCode: vsCfg.get<string>('teamCode', ''),
            trainerId: (vsCfg.get<string>('trainerId', '') ?? '').trim() || defaults.trainerId,
            trainerName: (vsCfg.get<string>('trainerName', '') ?? '').trim() || defaults.trainerName,
        });
        return;
    }
    await syncCloudTick(true);
}

async function handleCloudSaveUpload(): Promise<void> {
    if (!cloudSync?.isConfigured()) {
        webview.postMessage({ type: 'show_message', text: t('Configure Team Sync first!') });
        return;
    }
    const res = await cloudSync.uploadCloudSave(JSON.stringify(saveManager.save));
    if (res.skipped) {
        webview.postMessage({ type: 'show_message', text: '☁ Cloud Save already up to date (0 writes).' });
        return;
    }
    webview.postMessage({
        type: 'show_message',
        text: res.ok
            ? (res.delta ? '☁ Cloud Save delta synced to D1!' : '☁ Cloud Save uploaded to Cloudflare D1!')
            : 'Cloud Save upload failed.',
    });
}

async function handleCreateTeam(message: any): Promise<void> {
    const code = typeof message.code === 'string' ? message.code.trim().toUpperCase() : '';
    const name = (typeof message.name === 'string' && message.name.trim()) ? message.name.trim() : code;
    if (!code) {
        webview.postMessage({ type: 'show_message', text: 'Enter a group name/code first!' });
        return;
    }
    if (getSyncBackend() === 'lan') {
        await vscode.workspace.getConfiguration('wpokemon').update('teamCode', code, vscode.ConfigurationTarget.Global);
        lanP2P?.broadcastBeacon();
        await handleRequestTeamSync();
        webview.postMessage({ type: 'show_message', text: `🌐 LAN Group '${code}' active!` });
        return;
    }
    await ensureAutoCloudConfig(code);
    cloudSync?.resetRegistration();
    if (!cloudSync?.isConfigured()) {
        webview.postMessage({ type: 'show_message', text: 'Could not initialize cloud identity.' });
        return;
    }
    const res = await cloudSync.createTeam(code, name, true);
    if (!res.ok) {
        webview.postMessage({ type: 'show_message', text: `❌ ${res.error ?? 'Could not create group'}` });
        return;
    }
    if (res.team?.code) {
        await vscode.workspace.getConfiguration('wpokemon').update('teamCode', res.team.code, vscode.ConfigurationTarget.Global);
    }
    webview.postMessage({ type: 'show_message', text: `✅ Group '${res.team?.name}' (${res.team?.code}) created & joined!` });
    await syncCloudTick(true);
}

async function handleJoinTeam(message: any): Promise<void> {
    const code = typeof message.code === 'string' ? message.code.trim().toUpperCase() : '';
    if (!code) {
        webview.postMessage({ type: 'show_message', text: 'Enter a group name/code first!' });
        return;
    }
    if (getSyncBackend() === 'lan') {
        await vscode.workspace.getConfiguration('wpokemon').update('teamCode', code, vscode.ConfigurationTarget.Global);
        lanP2P?.broadcastBeacon();
        await handleRequestTeamSync();
        webview.postMessage({ type: 'show_message', text: `🌐 Joined LAN Group '${code}'!` });
        return;
    }
    await ensureAutoCloudConfig(code);
    cloudSync?.resetRegistration();
    if (!cloudSync?.isConfigured()) {
        webview.postMessage({ type: 'show_message', text: 'Could not initialize cloud identity.' });
        return;
    }
    const res = await cloudSync.joinTeam(code);
    if (!res.ok) {
        webview.postMessage({ type: 'show_message', text: `❌ ${res.error ?? 'Group not found'}` });
        return;
    }
    if (res.team?.code) {
        await vscode.workspace.getConfiguration('wpokemon').update('teamCode', res.team.code, vscode.ConfigurationTarget.Global);
    }
    webview.postMessage({ type: 'show_message', text: `✅ Joined group '${res.team?.name}' (${res.team?.code})!` });
    await syncCloudTick(true);
}

async function handleSearchTeams(message: any): Promise<void> {
    if (!cloudSync?.isConfigured()) {
        webview.postMessage({ type: 'show_message', text: 'Save Worker URL, Trainer ID & Token first!' });
        return;
    }
    const query = typeof message.query === 'string' ? message.query.trim() : '';
    const teams = await cloudSync.searchTeams(query);
    webview.postMessage({ type: 'team_search_results', teams });
}

async function handleTriggerAutoTournament(): Promise<void> {
    if (!cloudSync?.isConfigured()) {
        webview.postMessage({ type: 'show_message', text: t('Configure Team Sync first!') });
        return;
    }
    const res = await cloudSync.triggerAutoTournament();
    if (res?.tournament?.summary) {
        webview.postMessage({ type: 'show_message', text: `🏆 ${res.tournament.summary}` });
        await syncCloudTick(true);
    }
}

function handlePetRestInHouse(message: any): void {
    const ownerName = typeof message.ownerName === 'string' ? message.ownerName : '';
    const pet = saveManager.save.pets.find(p => p.name === ownerName);
    if (!pet) { return; }
    const house = saveManager.save.houses.find(h => h.ownerName === ownerName);
    const level = Math.max(1, Math.min(3, house?.level ?? 1));
    const maxHp = getMaxHp(pet);
    const maxSta = getMaxStamina(pet);
    pet.hp = Math.min(maxHp, (pet.hp ?? maxHp) + 15 * level);
    pet.stamina = Math.min(maxSta, (pet.stamina ?? maxSta) + 20 * level);
    saveManager.scheduleSave();
    webview.postMessage({ type: 'pet_stats', value: buildPetStats() });
    webview.postMessage({ type: 'show_message', text: `${pet.name} rested at home (Lv.${level})! (+HP/+STA)` });
}

let lastShrineBlessingAt = 0;
let arenaWinStreak = 0;

function handleShrineBlessing(message: any): void {
    const shrineType = typeof message.shrineType === 'string' ? message.shrineType : 'elemental';
    const now = Date.now();
    if (now - lastShrineBlessingAt < 15000) {
        const waitSec = Math.ceil((15000 - (now - lastShrineBlessingAt)) / 1000);
        webview.postMessage({ type: 'show_message', text: `Shrine recharging (${waitSec}s)...` });
        return;
    }
    lastShrineBlessingAt = now;
    for (const pet of saveManager.save.pets) {
        grantPetXpWithItem(pet, 15);
        const maxHp = getMaxHp(pet);
        const maxSta = getMaxStamina(pet);
        pet.hp = Math.min(maxHp, (pet.hp ?? maxHp) + 10);
        pet.stamina = Math.min(maxSta, (pet.stamina ?? maxSta) + 15);
        pet.friendship = Math.min(255, (pet.friendship ?? 0) + 1);
    }
    saveManager.scheduleSave();
    webview.postMessage({ type: 'pet_stats', value: buildPetStats() });
    handleRequestPokedexSilent();
    const label = shrineType.charAt(0).toUpperCase() + shrineType.slice(1);
    webview.postMessage({ type: 'show_message', text: `${label} Shrine blessed your Pokémon! (+10 HP / +15 STA / +1 Friendship)` });
}

let lastTournamentMs = 0;

function handleUpdateDecorNote(message: any): void {
    if (!isValidIndex(message.index) || message.index >= saveManager.save.decoration.length) { return; }
    const rawNote = typeof message.note === 'string' ? message.note.trim().slice(0, 48) : '';
    const decor = saveManager.save.decoration[message.index];
    if (!decor) { return; }
    if (rawNote) {
        decor.note = rawNote;
    } else {
        delete decor.note;
    }
    saveManager.scheduleSave();
    webview.postMessage({ type: 'show_message', text: rawNote ? `📌 Signpost: "${rawNote}"` : 'Signpost note cleared.' });
}

function handleRunTournament(message: any): void {
    const petIndex = message.petIndex;
    if (!isValidIndex(petIndex) || petIndex >= saveManager.save.pets.length) { return; }
    const pet = saveManager.save.pets[petIndex];
    if (!pet) { return; }

    const now = Date.now();
    if (now - lastTournamentMs < 25_000) {
        const waitSec = Math.ceil((25_000 - (now - lastTournamentMs)) / 1000);
        webview.postMessage({ type: 'show_message', text: `Next tournament in ${waitSec}s!` });
        return;
    }
    lastTournamentMs = now;

    const stats = getCombatStats(pet);
    const power = stats.atk + stats.def + stats.spd + stats.level * 2;
    const rounds = [
        { trainer: 'Bug Catcher Joey', pokemon: 'Caterpie', difficulty: 32 },
        { trainer: 'Lass May', pokemon: 'Skitty', difficulty: 55 },
        { trainer: 'Ace Trainer Red', pokemon: 'Pikachu', difficulty: 82 },
    ];

    let wonRounds = 0;
    const log: string[] = [];
    for (let i = 0; i < rounds.length; i++) {
        const r = rounds[i];
        const roll = Math.floor(Math.random() * 18);
        const score = power + roll;
        if (score >= r.difficulty) {
            wonRounds++;
            log.push(`Round ${i + 1}: Beat ${r.trainer}'s ${r.pokemon}! (${score} vs ${r.difficulty})`);
        } else {
            log.push(`Round ${i + 1}: Lost to ${r.trainer}'s ${r.pokemon} (${score} vs ${r.difficulty}).`);
            break;
        }
    }

    const champion = wonRounds === rounds.length;
    if (champion) {
        awardVictorySpriteCoins(1);
    }
    const baseGold = wonRounds === 3 ? 80 : wonRounds === 2 ? 45 : wonRounds === 1 ? 20 : 5;
    const rewardGold = pet.heldItem === 'amulet_coin' ? baseGold * 2 : baseGold;
    const xpGain = wonRounds === 3 ? 50 : wonRounds === 2 ? 35 : wonRounds === 1 ? 20 : 10;
    const lvRes = grantPetXpWithItem(pet, xpGain);
    if (pet.heldItem === 'leftovers') {
        pet.hp = Math.min(getMaxHp(pet), (pet.hp ?? getMaxHp(pet)) + 10);
    }
    if (wonRounds > 0) {
        addFriendship(petIndex, wonRounds * 2);
    }

    saveManager.updateMoney(saveManager.save.money + rewardGold);
    telemetry.trackGoldEarned(rewardGold);
    addProgress('goldEarnedTotal', rewardGold);
    saveManager.scheduleSave();

    webview.postMessage({ type: 'money', value: saveManager.save.money, reward: rewardGold });
    handleRequestPokedexSilent();
    webview.postMessage({
        type: 'tournament_result',
        petName: pet.name,
        wonRounds,
        totalRounds: rounds.length,
        champion,
        rewardGold,
        xpGained: xpGain,
        leveledUp: lvRes.leveledUp,
        newLevel: lvRes.newLevel,
        log,
    });
}

function handleHouseNeighborVisit(message: any): void {
    const visitorIndex = message.visitorIndex;
    const ownerName = typeof message.ownerName === 'string' ? message.ownerName : '';
    if (!isValidIndex(visitorIndex) || visitorIndex >= saveManager.save.pets.length) { return; }
    const visitor = saveManager.save.pets[visitorIndex];
    if (!visitor || visitor.name === ownerName) { return; }

    visitor.friendship = Math.min(255, (visitor.friendship ?? 0) + (visitor.heldItem === 'soothe_bell' ? 3 : 2));
    grantPetXpWithItem(visitor, 15);
    const owner = saveManager.save.pets.find(p => p.name === ownerName);
    if (owner) {
        owner.friendship = Math.min(255, (owner.friendship ?? 0) + 2);
    }
    saveManager.scheduleSave();
    handleRequestPokedexSilent();
    webview.postMessage({ type: 'show_message', text: `${visitor.name} visited ${ownerName}'s house! (+2 Friendship)` });
}

function sendLayoutsSnapshot(): void {
    const slots = (saveManager.save.layoutSlots ?? [null, null, null]).map(s =>
        s ? { name: s.name, count: s.decoration.length } : null,
    );
    webview.postMessage({ type: 'layouts', value: slots });
}

function handleSaveLayout(message: any): void {
    const slot = message.slot;
    if (!isValidIndex(slot) || slot > 2) { return; }
    const name = typeof message.name === 'string' && message.name.trim()
        ? message.name.trim().slice(0, 24)
        : `Layout ${slot + 1}`;
    const copy = saveManager.save.decoration.map(d => ({ ...d }));
    saveManager.save.layoutSlots[slot] = { name, decoration: copy };
    saveManager.scheduleSave();
    sendLayoutsSnapshot();
    webview.postMessage({ type: 'show_message', text: `Saved ${name} (${copy.length} items)!` });
}

function handleLoadLayout(message: any): void {
    const slot = message.slot;
    if (!isValidIndex(slot) || slot > 2) { return; }
    const saved = saveManager.save.layoutSlots[slot];
    if (!saved) {
        webview.postMessage({ type: 'show_message', text: `Slot ${slot + 1} is empty!` });
        return;
    }
    saveManager.save.decoration = saved.decoration.map(d => ({ ...d }));
    saveManager.scheduleSave();
    webview.postMessage({ type: 'replace_decor', value: saveManager.save.decoration });
    webview.postMessage({ type: 'show_message', text: `Loaded ${saved.name}!` });
}

function handleUpgradeHouse(message: any): void {
    const id = typeof message.id === 'string' ? message.id : '';
    const house = saveManager.save.houses.find(h => h.id === id);
    if (!house || house.progress < 100) { return; }
    if (house.level >= 3) {
        webview.postMessage({ type: 'show_message', text: `${house.ownerName}'s house is already max level!` });
        return;
    }
    const cost = house.level === 1 ? 200 : 400;
    if (saveManager.save.money < cost) {
        webview.postMessage({ type: 'show_message', text: `Need ${cost}$ to upgrade house!` });
        return;
    }
    saveManager.updateMoney(saveManager.save.money - cost);
    house.level += 1;
    saveManager.scheduleSave();
    telemetry.trackGoldSpent(cost);
    addProgress('goldSpentTotal', cost);

    const ownerIdx = saveManager.save.pets.findIndex(p => p.name === house.ownerName);
    if (ownerIdx >= 0) {
        addFriendship(ownerIdx, 5);
    }

    webview.postMessage({ type: 'money', value: saveManager.save.money });
    webview.postMessage({ type: 'houses', value: saveManager.save.houses });
    webview.postMessage({ type: 'show_message', text: `${house.ownerName}'s house upgraded to Lv.${house.level}! (+5 ♥)` });
}

function handleEquipItemDirect(message: any): void {
    const petIndex = message.petIndex;
    const itemId = typeof message.itemId === 'string' ? message.itemId : '';
    const consumable = ConsumablesMap.get(itemId);
    if (!consumable || (consumable.category !== 'stone' && consumable.category !== 'held')) { return; }
    const currentCount = saveManager.save.inventory[consumable.id] ?? 0;
    if (currentCount <= 0) {
        webview.postMessage({ type: 'show_message', text: `You don't own any ${consumable.name}!` });
        return;
    }
    handleUseStone(consumable, petIndex, currentCount);
}

function handleUnequipItem(message: any): void {
    if (!isValidIndex(message.index) || message.index >= saveManager.save.pets.length) { return; }
    const uPet = saveManager.save.pets[message.index];
    if (!uPet?.heldItem) { return; }
    const returnedItem = uPet.heldItem;
    const prevCount = saveManager.getConsumableCount(returnedItem);
    saveManager.updateInventory(returnedItem, prevCount + 1);
    uPet.heldItem = undefined;
    saveManager.scheduleSave();
    webview.postMessage({ type: 'inventory', value: saveManager.save.inventory });
    refreshPokedex();
    const itemInfo = ConsumablesMap.get(returnedItem);
    vscode.window.showInformationMessage(
        `${uPet.name} dropped ${itemInfo?.name ?? returnedItem}. Returned to backpack.`,
    );
}

/** Dispatch table: webview message type → handler. */
const messageHandlers: Record<string, (message: any) => void | Promise<void>> = {
    init: () => {
        webview.postMessage({ type: 'reset' });
        initGame();
    },
    money_delta: handleMoneyDelta,
    spawn_wild_pokemon: handleSpawnWildPokemon,
    wild_pokemon_caught: handleWildPokemonCaught,
    ball_caught: handleBallCaught,
    pets_played: handlePetsPlayed,
    sparring_complete: handleSparringComplete,
    toy_interacted: handleToyInteracted,
    use_consumable: handleUseConsumable,
    buy_consumable: handleBuyConsumable,
    sell_consumable: handleSellConsumable,
    move_decor: handleMoveDecor,
    add_decor: handleAddDecor,
    remove_decor: handleRemoveDecor,
    add_plant: handleAddPlant,
    move_plant: handleMovePlant,
    remove_plant: handleRemovePlant,
    harvest_plant: handleHarvestPlant,
    water_plant: handleWaterPlant,
    weed_cleared: handleWeedCleared,
    pomodoro_complete: handlePomodoroComplete,
    apply_mulch: handleApplyMulch,
    request_rename_pet: () => renamePetCommand(),
    request_rename_specific_pet: handleRenameSpecificPet,
    rename_pet_inline: handleRenamePetInline,
    capture_pet: handleCapturePet,
    capture_wild_pokemon: handleCaptureWildPokemon,
    summon_captured_ball: handleSummonCapturedBall,
    pickup_captured_ball: handlePickupCapturedBall,
    move_captured_ball: handleMoveCapturedBall,
    set_night_hours: handleSetNightHours,
    set_time_scale: handleSetTimeScale,
    summon_stored_ball: handleSummonStoredBall,
    request_pokedex: () => refreshPokedex(),
    request_pokedex_silent: () => handleRequestPokedexSilent(),
    pet_affection: handlePetAffection,
    add_house: handleAddHouse,
    update_house_progress: handleUpdateHouseProgress,
    upgrade_house: handleUpgradeHouse,
    move_house: handleMoveHouse,
    remove_house: handleRemoveHouse,
    place_gym: handlePlaceGym,
    place_boss_portal: handlePlaceBossPortal,
    move_boss_portal: handleMoveBossPortal,
    remove_boss_portal: handleRemoveBossPortal,
    toggle_boss_slayer: handleToggleBossSlayer,
    assign_gym_pet: handleAssignGymPet,
    gym_challenge: handleGymChallenge,
    gym_challenge_pvp: (msg?: any) => { void handleGymChallengePvp(msg); },
    gym_toggle_auto_accept: handleGymToggleAutoAccept,
    gym_cancel_wait: () => handleGymCancelWait(),
    upgrade_gym: handleUpgradeGym,
    move_gym: handleMoveGym,
    remove_gym: handleRemoveGym,
    toggle_raider: handleToggleRaider,
    force_raid: (msg?: any) => {
        if (typeof msg?.targetId === 'string' && msg.targetId.trim().length > 0) {
            void handleForceRaid(msg);
            return;
        }
        const cur = arenaCharge?.getCharge() ?? 0;
        const need = getArenaChargeThreshold(getActiveRaiderRarity(), isActiveRaiderShiny());
        webview.postMessage({
            type: 'show_message',
            text: `⚡ Arena duels are 100% passive! Keep coding to fill Arena Charge (${cur}/${need}).`,
        });
    },
    install_native_arena: () => { void vscode.commands.executeCommand('wpokemon.installNativeArena'); },
    native_led_click: async () => {
        const url = getNativeArenaUrl();
        const remoteName = (vscode.env as unknown as { remoteName?: string }).remoteName;
        const support = getNativeArenaPlatformSupport(process.platform, process.arch, process.env, remoteName);
        if (!support.supported) {
            void vscode.window.showInformationMessage(`Native Overlay is not supported in this environment (${support.reason ?? 'headless/remote'}).`);
            return;
        }
        const [health, remoteVer] = await Promise.all([
            checkNativeArenaHealthInfo(url),
            fetchCloudflareArenaVersion(),
        ]);
        const expected = remoteVer || NATIVE_ARENA_EXPECTED_VERSION;
        if (!health.ok) {
            webview?.postMessage({ type: 'native_led_state', state: 'updating', tooltip: 'Starting Native Overlay...' });
            await vscode.commands.executeCommand('wpokemon.installNativeArena');
            refreshNativeArenaStatus();
            return;
        }
        if (health.lastOverlayError || (health.version && health.version !== expected)) {
            webview?.postMessage({ type: 'native_led_state', state: 'updating', tooltip: 'Updating Native Overlay from Cloudflare...' });
            await vscode.commands.executeCommand('wpokemon.forceUpdateNativeArena');
            refreshNativeArenaStatus();
            return;
        }
        const pick = await vscode.window.showQuickPick(
            [
                { label: '🐾 Toggle El Sendero', id: 'toggle' },
                { label: '🩺 Check Native Overlay Diagnostics', id: 'diag' },
                { label: '🔄 Force Update Binary', id: 'update' },
            ],
            { placeHolder: `Native Overlay v${health.version ?? expected} is active` },
        );
        if (pick?.id === 'toggle') {
            await vscode.commands.executeCommand('wpokemon.toggleDesktopCompanion');
        } else if (pick?.id === 'diag') {
            await vscode.commands.executeCommand('wpokemon.checkNativeOverlay');
        } else if (pick?.id === 'update') {
            webview?.postMessage({ type: 'native_led_state', state: 'updating', tooltip: 'Updating Native Overlay...' });
            await vscode.commands.executeCommand('wpokemon.forceUpdateNativeArena');
        }
        refreshNativeArenaStatus();
    },
    hide_arena: () => { void vscode.commands.executeCommand('wpokemon.hideArena'); },
    open_mystery_capsule: (message: { tier?: 'normal' | 'golden'; count?: 1 | 5 }) => {
        if (!canEditGame()) { return; }
        const tier = message.tier === 'golden' ? 'golden' : 'normal';
        const count = message.count === 5 ? 5 : 1;
        const res = openMysteryCapsule(saveManager.save, tier, count);
        if (!res.ok) {
            webview.postMessage({ type: 'show_message', text: `Need more Gold for ${tier} capsule!` });
            return;
        }
        saveManager.updateMoney(saveManager.save.money);
        saveManager.scheduleSave();
        webview.postMessage({ type: 'money', value: saveManager.save.money });
        webview.postMessage({ type: 'sprite_coins', value: saveManager.save.spriteCoins });
        webview.postMessage({
            type: 'patron_sink_state',
            cashbackGoldSpent: saveManager.save.cashbackGoldSpent ?? 0,
            cashbackStep: PATRON_CASHBACK_STEP,
            prestigeLevel: saveManager.save.prestigeLevel ?? 0,
            autoHarvestCharges: saveManager.save.autoHarvestCharges ?? 0,
        });
        const cbTxt = res.cashbackCoins > 0 ? ` (+${res.cashbackCoins} 💎 Cashback!)` : '';
        webview.postMessage({ type: 'show_message', text: `🎁 Opened ${count}x: ${res.rewards.join(', ')}${cbTxt}` });
    },
    claim_golden_prestige: () => {
        if (!canEditGame()) { return; }
        const res = claimGoldenPrestige(saveManager.save);
        if (!res.ok) {
            webview.postMessage({ type: 'show_message', text: 'Need 500,000 G for Golden Prestige!' });
            return;
        }
        saveManager.updateMoney(saveManager.save.money);
        saveManager.scheduleSave();
        webview.postMessage({ type: 'money', value: saveManager.save.money });
        webview.postMessage({ type: 'sprite_coins', value: saveManager.save.spriteCoins });
        webview.postMessage({
            type: 'patron_sink_state',
            cashbackGoldSpent: saveManager.save.cashbackGoldSpent ?? 0,
            cashbackStep: PATRON_CASHBACK_STEP,
            prestigeLevel: res.prestigeLevel,
            autoHarvestCharges: saveManager.save.autoHarvestCharges ?? 0,
        });
        webview.postMessage({ type: 'show_message', text: `👑 Golden Prestige Lv.${res.prestigeLevel}! +${res.spriteCoinsAwarded} 💎 & Shiny Egg!` });
    },
    buy_auto_harvest_pack: () => {
        if (!canEditGame()) { return; }
        const res = buyAutoHarvestPack(saveManager.save);
        if (!res.ok) {
            webview.postMessage({ type: 'show_message', text: 'Need 30,000 G for +100 Auto-Harvests!' });
            return;
        }
        saveManager.updateMoney(saveManager.save.money);
        saveManager.scheduleSave();
        webview.postMessage({ type: 'money', value: saveManager.save.money });
        webview.postMessage({ type: 'sprite_coins', value: saveManager.save.spriteCoins });
        webview.postMessage({
            type: 'patron_sink_state',
            cashbackGoldSpent: saveManager.save.cashbackGoldSpent ?? 0,
            cashbackStep: PATRON_CASHBACK_STEP,
            prestigeLevel: saveManager.save.prestigeLevel ?? 0,
            autoHarvestCharges: res.charges,
        });
        webview.postMessage({ type: 'show_message', text: `🤖 +100 Auto-Harvest Charges! (Total: ${res.charges})` });
    },
    buy_cosmetic_aura: (message: { petIndex?: number; aura?: 'gold' | 'flame' | 'starlight' }) => {
        if (!canEditGame()) { return; }
        const idx = typeof message.petIndex === 'number' ? message.petIndex : 0;
        const aura = message.aura ?? 'gold';
        const res = buyCosmeticAura(saveManager.save, idx, aura);
        if (!res.ok) {
            webview.postMessage({ type: 'show_message', text: res.reason === 'invalid_pet' ? 'No Pokémon selected.' : 'Need 40,000 G for Cosmetic Aura!' });
            return;
        }
        saveManager.updateMoney(saveManager.save.money);
        saveManager.scheduleSave();
        webview.postMessage({ type: 'money', value: saveManager.save.money });
        webview.postMessage({ type: 'sprite_coins', value: saveManager.save.spriteCoins });
        void syncDesktopCompanion();
        webview.postMessage({ type: 'show_message', text: `✨ Equipped ${aura} aura!` });
    },
    sponsor_team_boost: async (message: { kind?: 'xp' | 'boss_damage' }) => {
        if (!canEditGame()) { return; }
        const cost = 50_000;
        if ((saveManager.save.money ?? 0) < cost) {
            webview.postMessage({ type: 'show_message', text: 'Need 50,000 G to sponsor a 24h Team Boost!' });
            return;
        }
        saveManager.updateMoney(saveManager.save.money - cost);
        const cb = applyPatronCashback(saveManager.save, cost);
        saveManager.scheduleSave();
        webview.postMessage({ type: 'money', value: saveManager.save.money });
        webview.postMessage({ type: 'sprite_coins', value: saveManager.save.spriteCoins });
        const kind = message.kind === 'boss_damage' ? 'boss_damage' : 'xp';
        const cfg = vscode.workspace.getConfiguration('wpokemon');
        const workerUrl = cfg.get<string>('cloudWorkerUrl', '').trim();
        const teamCode = cfg.get<string>('teamCode', '').trim();
        const trainerId = cfg.get<string>('trainerId', '').trim();
        const token = await extContext?.secrets.get('wpokemon.cloudToken') ?? extContext?.globalState.get<string>('wpokemon.cloudTokenFallback');
        if (workerUrl && teamCode && trainerId && token) {
            try {
                await fetch(`${workerUrl.replace(/\/+$/, '')}/api/team/boost`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-team-code': teamCode, 'x-trainer-id': trainerId, 'x-trainer-token': token },
                    body: JSON.stringify({ kind, patronName: cfg.get<string>('trainerDisplayName', '') || trainerId }),
                });
            } catch { /* ignore */ }
        }
        const cbTxt = cb.coinsAwarded > 0 ? ` (+${cb.coinsAwarded} 💎 Cashback!)` : '';
        webview.postMessage({ type: 'show_message', text: `🤝 Sponsored 24h Team Boost (${kind === 'boss_damage' ? '+15% Boss DMG' : '+20% Garden XP'})!${cbTxt}` });
    },
    save_cloud_setup: handleSaveCloudSetup,
    request_team_sync: handleRequestTeamSync,
    cloud_save_upload: handleCloudSaveUpload,
    create_team: handleCreateTeam,
    join_team: handleJoinTeam,
    search_teams: handleSearchTeams,
    trigger_auto_tournament: handleTriggerAutoTournament,
    pet_rest_in_house: handlePetRestInHouse,
    house_neighbor_visit: handleHouseNeighborVisit,
    shrine_blessing: handleShrineBlessing,
    run_tournament: handleRunTournament,
    update_decor_note: handleUpdateDecorNote,
    open_fullscreen_tab: () => { void webview.openFullscreenTab(); },
    garden_snapshot_data: (msg: any) => { void handleSaveGardenSnapshot(msg); },
    request_daily_deals: () => {
        webview.postMessage({ type: 'daily_deals', deals: getDailyMerchantDeals() });
    },
    buy_mystery_egg: handleBuyMysteryEgg,
    buy_prismatic_ball: handleBuyPrismaticBall,
    warm_egg: handleWarmEgg,
    request_layouts: () => sendLayoutsSnapshot(),
    save_layout: handleSaveLayout,
    load_layout: handleLoadLayout,
    request_badges: () => handleRequestBadges(),
    request_trainer_card: () => handleRequestTrainerCard(),
    claim_calendar_day: handleClaimCalendarDay,
    unequip_item: handleUnequipItem,
    equip_item_direct: handleEquipItemDirect,
    boss_hover_inspect: handleBossHoverInspect,
    request_extended_catalog: () => { sendExtendedCatalogSnapshot(); },
    unlock_or_summon_extended: (msg: any) => handleUnlockOrSummonExtended(msg),
    exchange_gold_for_coin: () => handleExchangeGoldForCoin(),
    set_virtual_fence: (msg: any) => {
        if (!msg?.fence) {
            saveManager.save.virtualFence = null;
        } else {
            const f = msg.fence;
            if (Number.isFinite(f.x) && Number.isFinite(f.y) && Number.isFinite(f.w) && Number.isFinite(f.h) && f.w >= 32 && f.h >= 32) {
                saveManager.save.virtualFence = {
                    x: Math.max(0, Math.round(f.x)),
                    y: Math.max(0, Math.round(f.y)),
                    w: Math.max(32, Math.round(f.w)),
                    h: Math.max(32, Math.round(f.h)),
                };
            }
        }
        saveManager.scheduleSave();
        webview.postMessage({ type: 'virtual_fence', fence: saveManager.save.virtualFence ?? null });
    },
};

async function handleWebviewMessage(message: any): Promise<void> {
    if (shuttingDown) { return; }
    if (typeof message?.type !== 'string') { return; }
    const msgType = message.type.toLowerCase();
    const userActionTypes = new Set(['request_team_sync', 'save_cloud_setup', 'create_team', 'join_team', 'search_teams', 'toggle_raider', 'toggle_boss_slayer', 'place_boss_portal']);
    if (!canEditGame() && (userActionTypes.has(msgType) || (msgType === 'force_raid' && typeof message?.targetId === 'string'))) {
        gameSession?.setFocused(true);
    }
    const readOnlyAllowed = new Set([
        'init',
        'request_team_sync',
        'request_pokedex',
        'request_pokedex_silent',
        'request_badges',
        'request_trainer_card',
        'request_extended_catalog',
        'request_layouts',
        'request_daily_deals',
    ]);
    if (!canEditGame() && !readOnlyAllowed.has(msgType)) {
        if (userActionTypes.has(msgType)) {
            void vscode.window.showInformationMessage('wPokemon is switching to this window — click again in a moment.');
        }
        return;
    }
    const handler = messageHandlers[msgType];
    if (!handler) { return; }
    try {
        await handler(message);
    } catch (err) {
        log(`Error handling webview message '${message.type}':`, err);
    }
}

// ── Commands ────────────────────────────────────────────────────────────

async function addPetCommand(): Promise<void> {
    const revision = ownershipRevision;
    if (saveManager.save.pets.length >= saveManager.maxPokemon) {
        vscode.window.showWarningMessage(
            `You can only summon up to ${saveManager.maxPokemon} Pokémon at once. Increase "wpokemon.maxPokemon" in Settings (up to 100) or remove one first.`,
        );
        return;
    }

    const catalog = getExtendedCatalog();
    const extras = buildUnlockedExtrasList(catalog, saveManager.save.unlockedExtendedSpecies ?? []);
    const extrasLabel = `⭐ Extras (${extras.length} unlocked)`;
    const generationOptions = [extrasLabel, ...Object.keys(Pokemons)];

    const generation = await vscode.window.showQuickPick(generationOptions, {
        title: 'Select a Pokémon generation',
        placeHolder: 'Generation or Unlocked Extras',
    });
    if (generation === undefined) { return; }

    if (generation === extrasLabel) {
        await addPetFromExtrasCommand(extras, revision);
        return;
    }
    // Menu of selection Pokémon species, showing number of evolutions
    const pokemonItems = Pokemons[generation].map((poke, idx) =>
        new PetItem(idx, poke.name, `${poke.forms.length} Possible Evolutions`),
    );
    const selectedPokemon = await vscode.window.showQuickPick(pokemonItems, {
        title: 'Select a Pokémon',
        placeHolder: 'Pokémon',
    });
    if (selectedPokemon === undefined) { return; }
    const pokemonData = Pokemons[generation][selectedPokemon.index];

    // Only allow adding base forms (candyCost === 0); evolutions are earned in-game
    const baseForms = pokemonData.forms
        .map((form, idx) => ({ form, idx }))
        .filter(({ form }) => form.candyCost === 0);

    let formData: typeof pokemonData.forms[number];
    if (baseForms.length === 1) {
        formData = baseForms[0].form;
    } else {
        const formItems = baseForms.map(({ form, idx }) =>
            new PetItem(idx, form.name, 'Base form'),
        );
        const selectedForm = await vscode.window.showQuickPick(formItems, {
            title: `Select a form for ${pokemonData.name}`,
            placeHolder: 'Form',
        });
        if (selectedForm === undefined) { return; }
        formData = pokemonData.forms[selectedForm.index];
    }

    const tmpname = formData.name;
    const name = await vscode.window.showInputBox({
        title: 'Choose a name for your Pokémon',
        placeHolder: 'Name',
        value: tmpname,
        valueSelection: [0, tmpname.length],
        validateInput: text => {
            if (text === '') { return 'Please input a name for your Pokémon'; }
            if (text.length > 20) { return 'Max 20 characters'; }
            return null;
        },
    });
    if (name === undefined) { return; }

    const pet: Pet = {
        specie: pokemonData.name,
        name,
        color: generation,
        form: formData.name,
        sprite: formData.sprite,
        spriteSize: formData.spriteSize,
        candyFed: formData.candyCost,
    };

    // Initialize HP/Stamina at max for the pet's level
    pet.hp = getMaxHp(pet);
    pet.stamina = getMaxStamina(pet);

    // Initialize friendship to random neutral value (50–99) and random nature
    pet.friendship = randomStartingFriendship();
    pet.nature = PET_NATURES[Math.floor(Math.random() * PET_NATURES.length)];
    pet.isShiny = Math.random() < (1 / 64);

    if (!canEditGame() || revision !== ownershipRevision) { return; }
    const added = saveManager.addPet(pet);
    if (!added) {
        vscode.window.showWarningMessage(
            `You can only summon up to ${saveManager.maxPokemon} Pokémon at once. Remove one first.`,
        );
        return;
    }

    loadPet(pet);
    telemetry.trackPokemonAdded(pokemonData.name);
    noteFormOwned(formData.name);
    bumpProgress('petsSummoned');
    vscode.window.showInformationMessage(`Say hi to ${name} the ${formData.name}!`);
}

function sendExtendedCatalogSnapshot(): void {
    if (!webview) { return; }
    const catalog = getExtendedCatalog();
    const todayKey = new Date().toISOString().slice(0, 10);
    webview.postMessage({
        type: 'extended_catalog',
        species: catalog,
        unlocked: saveManager.save.unlockedExtendedSpecies ?? [],
        spriteCoins: saveManager.save.spriteCoins ?? 0,
        petCount: saveManager.save.pets.length,
        maxPokemon: saveManager.maxPokemon,
        goldExchange: getGoldExchangeQuote(saveManager.save.goldExchange, todayKey),
    });
}

function handleExchangeGoldForCoin(): void {
    if (!saveManager || !canEditGame()) { return; }
    const todayKey = new Date().toISOString().slice(0, 10);
    const res = executeGoldToSpriteCoinExchange({
        currentGold: saveManager.save.money,
        currentSpriteCoins: saveManager.save.spriteCoins ?? 0,
        state: saveManager.save.goldExchange,
        todayKey,
    });
    if (!res.ok) {
        const msg = res.reason === 'daily_limit'
            ? `Daily Gold → 💎 limit reached (${res.quote.dailyLimit}/day). Come back tomorrow!`
            : `Need ${res.quote.finalPrice.toLocaleString()}G to exchange for 1 💎 Sprite Coin!`;
        webview?.postMessage({ type: 'show_message', text: msg });
        return;
    }
    saveManager.save.goldExchange = res.nextState;
    saveManager.save.spriteCoins = res.newSpriteCoins;
    saveManager.updateMoney(res.newGold);
    saveManager.saveGame();
    webview?.postMessage({ type: 'money', value: saveManager.save.money, reward: -res.spentGold });
    webview?.postMessage({ type: 'sprite_coins', value: saveManager.save.spriteCoins });
    const discTag = res.quote.discountRemaining > 0 ? ` (-80% Newcomer: ${res.quote.discountRemaining} left)` : '';
    webview?.postMessage({
        type: 'show_message',
        text: `💱 Exchanged ${res.spentGold.toLocaleString()}G → +1 💎 Sprite Coin! (${res.nextState.dailyCount}/${res.quote.dailyLimit} today)${discTag}`,
    });
    sendExtendedCatalogSnapshot();
}

async function executeExtendedUnlockOrSummon(specieName: string, customName?: string): Promise<boolean> {
    const catalog = getExtendedCatalog();
    const res = resolveExtendedUnlockOrSummon({
        catalog,
        specieName,
        customName,
        currentSpriteCoins: saveManager.save.spriteCoins ?? 0,
        unlockedSpecies: saveManager.save.unlockedExtendedSpecies ?? [],
        currentPetCount: saveManager.save.pets.length,
        maxPokemon: saveManager.maxPokemon,
    });

    if (!res.ok || !res.species || !res.baseForm || !res.pet) {
        if (res.reason === 'garden_full') {
            void vscode.window.showWarningMessage(
                `Your garden is full (${saveManager.save.pets.length}/${saveManager.maxPokemon}). Increase "wpokemon.maxPokemon" in Settings or remove one first.`,
            );
        } else if (res.reason === 'insufficient_coins' && res.species) {
            void vscode.window.showWarningMessage(
                `Need ${res.species.spriteCoinCost} Sprite Coins to unlock ${res.species.name} (you have ${res.newSpriteCoins}). Win passive Arena battles to earn more!`,
            );
        }
        return false;
    }

    if (res.newlyUnlocked) {
        saveManager.save.spriteCoins = res.newSpriteCoins;
        const unlocked = new Set(saveManager.save.unlockedExtendedSpecies ?? []);
        unlocked.add(res.species.name);
        saveManager.save.unlockedExtendedSpecies = [...unlocked];
        webview.postMessage({ type: 'sprite_coins', value: saveManager.save.spriteCoins });
    }

    if (spriteCache) {
        await spriteCache.ensureSpriteCached(res.baseForm.sprite, res.baseForm.pmdId);
        sendSpriteUriOverrides();
    }

    if (!saveManager.addPet(res.pet)) {
        void vscode.window.showWarningMessage(
            `You can only summon up to ${saveManager.maxPokemon} Pokémon at once. Increase "wpokemon.maxPokemon" in Settings or remove one first.`,
        );
        return false;
    }

    loadPet(res.pet);
    telemetry.trackPokemonAdded(res.species.name);
    noteFormOwned(res.baseForm.name);
    addProgress('petsAdded');
    bumpProgress('petsSummoned');
    evaluateAchievements();
    refreshPokedex();
    saveManager.scheduleSave();
    sendExtendedCatalogSnapshot();

    const verb = res.newlyUnlocked ? 'unlocked & joined' : 'joined';
    void vscode.window.showInformationMessage(`✨ ${res.pet.name} (${res.species.name}) ${verb} your garden!`);
    return true;
}

async function handleUnlockOrSummonExtended(msg: any): Promise<void> {
    if (!canEditGame()) { return; }
    const specieName = typeof msg?.specieName === 'string' ? msg.specieName : '';
    if (!specieName) { return; }
    const customName = typeof msg?.customName === 'string' ? msg.customName : undefined;
    await executeExtendedUnlockOrSummon(specieName, customName);
}

async function addPetFromExtrasCommand(extras: ExtendedSpeciesEntry[], revision: number): Promise<void> {
    type ExtrasPick = vscode.QuickPickItem & { action: 'summon' | 'unlock' | 'shop'; species?: ExtendedSpeciesEntry };
    const picks: ExtrasPick[] = extras.map(sp => ({
        label: `✅ ${sp.name}`,
        description: `${sp.rarityTier.toUpperCase()} · Gen ${sp.generation}`,
        detail: `Types: ${sp.types.join(', ')} · Free to summon (already unlocked)`,
        action: 'summon',
        species: sp,
    }));
    picks.push(
        {
            label: '🖼 Open Visual Extended Shop...',
            description: 'Preview sprites, filter by type/generation/rarity',
            action: 'shop',
        },
        {
            label: '🔓 Unlock more with Sprite Coins...',
            description: `Balance: ${saveManager.save.spriteCoins ?? 0} Sprite Coins`,
            action: 'unlock',
        },
    );

    const picked = await vscode.window.showQuickPick(picks, {
        title: `⭐ Extras — Unlocked Extended Pokémon (${extras.length})`,
        placeHolder: extras.length > 0 ? 'Select an unlocked Pokémon to summon, or unlock more' : 'No unlocked extras yet — open shop or unlock with Sprite Coins',
        matchOnDescription: true,
        matchOnDetail: true,
    });
    if (!picked) { return; }
    if (picked.action === 'shop') {
        sendExtendedCatalogSnapshot();
        webview.postMessage({ type: 'open_extended_shop' });
        return;
    }
    if (picked.action === 'unlock') {
        await vscode.commands.executeCommand('wpokemon.unlockExtendedPokemon');
        return;
    }
    if (!picked.species) { return; }

    const defaultName = picked.species.forms[0]?.name ?? picked.species.name;
    const customName = await vscode.window.showInputBox({
        title: `Choose a name for your ${picked.species.name}`,
        placeHolder: 'Name',
        value: defaultName,
        valueSelection: [0, defaultName.length],
        validateInput: text => {
            if (text === '') { return 'Please input a name for your Pokémon'; }
            if (text.length > 20) { return 'Max 20 characters'; }
            return null;
        },
    });
    if (customName === undefined || !canEditGame() || revision !== ownershipRevision) { return; }
    await executeExtendedUnlockOrSummon(picked.species.name, customName);
}

async function removePetCommand(): Promise<void> {
    const revision = ownershipRevision;
    const pets = [...saveManager.save.pets];
    const items: PetItem[] = saveManager.save.pets.map((pet, i) =>
        new PetItem(i, pet.name, `${pet.color} ${pet.form ?? pet.specie}`),
    );

    const selected = await vscode.window.showQuickPick(items, {
        title: 'Select a pet to remove',
        placeHolder: 'Pet',
        matchOnDescription: true,
    });
    if (selected === undefined) { return; }

    if (!canEditGame() || revision !== ownershipRevision || saveManager.save.pets[selected.index] !== pets[selected.index]) { return; }
    saveManager.removePet(selected.index);
    webview.postMessage({ type: 'remove_pet', index: selected.index });
    vscode.window.showInformationMessage('Bye ' + selected.label + '!');
}

async function renamePetCommand(): Promise<void> {
    const revision = ownershipRevision;
    const pets = [...saveManager.save.pets];
    if (pets.length === 0) {
        vscode.window.showInformationMessage('No Pokémon to rename.');
        return;
    }

    const items: PetItem[] = pets.map((pet, i) =>
        new PetItem(i, pet.name, `${pet.color} ${pet.form ?? pet.specie}`),
    );

    const selected = await vscode.window.showQuickPick(items, {
        title: 'Select a Pokémon to rename',
        placeHolder: 'Pokémon',
        matchOnDescription: true,
    });
    if (selected === undefined) { return; }

    const pet = pets[selected.index];
    if (!pet || !canEditGame() || revision !== ownershipRevision || saveManager.save.pets[selected.index] !== pet) { return; }

    const newName = await vscode.window.showInputBox({
        title: 'New name',
        prompt: `Rename ${selected.label}`,
        value: selected.label,
        validateInput: (v) => v.trim().length === 0 ? 'Name cannot be empty' : undefined,
    });
    if (!newName || !canEditGame() || revision !== ownershipRevision || saveManager.save.pets[selected.index] !== pet) { return; }

    const trimmed = newName.trim().slice(0, 20);
    pet.name = trimmed;
    saveManager.scheduleSave();
    webview.postMessage({ type: 'rename_pet', index: selected.index, name: trimmed });
    vscode.window.showInformationMessage(`Renamed to ${trimmed}!`);
}

async function exportSaveCommand(): Promise<void> {
    try {
        const saveJson = JSON.stringify(saveManager.save, null, 2);
        await vscode.env.clipboard.writeText(saveJson);
        vscode.window.showInformationMessage('Save data copied to clipboard!');
    } catch (err) {
        log('Failed to export save:', err);
        vscode.window.showErrorMessage('Failed to copy save data to clipboard.');
    }
}

/** Sanitizes clipboard-imported save data into a fresh Save. Throws on invalid input. */
function sanitizeImportedSave(clipText: string): Save {
    const imported = JSON.parse(clipText);
    if (typeof imported !== 'object' || imported === null || Array.isArray(imported) || !Array.isArray(imported.pets)) {
        throw new Error('Invalid save format');
    }
    if (typeof imported.version === 'number' && imported.version > SAVE_VERSION) {
        throw new Error(`Save is from a newer version (${imported.version})`);
    }

    // Only accept known Save fields to prevent excess property injection
    const sanitized = new Save();
    if (typeof imported.money === 'number' && Number.isFinite(imported.money)) {
        sanitized.money = Math.min(MAX_MONEY, Math.max(0, Math.floor(imported.money)));
    }
    if (Array.isArray(imported.pets)) {
        sanitized.pets = (imported.pets as unknown[])
            .map(sanitizeImportedPet)
            .filter((p): p is Pet => p !== undefined);
    }
    if (Array.isArray(imported.decoration)) {
        sanitized.decoration = imported.decoration
            .filter((d: any) => typeof d === 'object' && d !== null && typeof d.category === 'string' && typeof d.name === 'string'
                && typeof d.x === 'number' && Number.isFinite(d.x) && typeof d.y === 'number' && Number.isFinite(d.y))
            .slice(0, MAX_DECORATIONS)
            .map((d: any) => {
                const dec: Decoration = { x: d.x, y: d.y, category: d.category, name: d.name };
                if (typeof d.note === 'string' && d.note.trim()) {
                    dec.note = d.note.trim().slice(0, 48);
                }
                return dec;
            });
    }
    if (Array.isArray(imported.houses)) {
        const validStyles = new Set(['wood', 'stone', 'tent']);
        sanitized.houses = imported.houses
            .filter((h: any) => typeof h === 'object' && h !== null && typeof h.id === 'string' && h.id.length > 0
                && typeof h.x === 'number' && Number.isFinite(h.x) && typeof h.y === 'number' && Number.isFinite(h.y)
                && typeof h.ownerName === 'string')
            .map((h: any) => ({
                id: h.id,
                x: h.x,
                y: h.y,
                style: validStyles.has(h.style) ? h.style : 'wood',
                ownerName: h.ownerName,
                progress: typeof h.progress === 'number' && Number.isFinite(h.progress) ? Math.min(100, Math.max(0, Math.floor(h.progress))) : 0,
                level: typeof h.level === 'number' && Number.isFinite(h.level) ? Math.max(1, Math.min(3, Math.floor(h.level))) : 1,
            }));
    }
    if (Array.isArray(imported.gyms)) {
        sanitized.gyms = imported.gyms
            .filter((g: any) => typeof g === 'object' && g !== null && typeof g.id === 'string' && g.id.length > 0
                && typeof g.x === 'number' && Number.isFinite(g.x) && typeof g.y === 'number' && Number.isFinite(g.y)
                && typeof g.name === 'string')
            .map((g: any) => ({ ...g }));
    }
    if (Array.isArray(imported.capturedBalls)) {
        sanitized.capturedBalls = imported.capturedBalls
            .filter((b: any) => typeof b === 'object' && b !== null && typeof b.id === 'string'
                && typeof b.x === 'number' && Number.isFinite(b.x) && typeof b.y === 'number' && Number.isFinite(b.y)
                && sanitizeImportedPet(b.pet) !== undefined)
            .map((b: any) => ({ ...b, pet: sanitizeImportedPet(b.pet)! }));
    }
    if (Array.isArray(imported.storedBalls)) {
        sanitized.storedBalls = (imported.storedBalls as unknown[])
            .map(sanitizeImportedPet)
            .filter((p): p is Pet => p !== undefined);
    }
    if (Array.isArray(imported.eggs)) {
        sanitized.eggs = imported.eggs.filter((e: any) => typeof e === 'object' && e !== null && typeof e.specie === 'string');
    }
    if (Array.isArray(imported.layoutSlots)) {
        sanitized.layoutSlots = imported.layoutSlots.filter((s: any) => typeof s === 'object' && s !== null && typeof s.name === 'string');
    }
    // Security: plain-JSON clipboard imports never accept protected currencies or unlocks.
    // Protected economy fields (spriteCoins, raidStars, defenseMedals, unlockedExtendedSpecies)
    // can only be transferred via AES-256-GCM authenticated `.wpk` backups.
    if (Array.isArray(imported.plants)) {
        sanitized.plants = imported.plants
            .filter((p: any) => typeof p === 'object' && p !== null && typeof p.plantId === 'string' && PlantTypesMap.has(p.plantId))
            .slice(0, MAX_PLANTS)
            .map((p: any) => {
                const maxPhase = PlantTypesMap.get(p.plantId)!.growthHours.length - 1;
                const plant: PlantInstance = {
                    x: typeof p.x === 'number' && Number.isFinite(p.x) ? p.x : 0,
                    y: typeof p.y === 'number' && Number.isFinite(p.y) ? p.y : 0,
                    plantId: p.plantId,
                    phase: typeof p.phase === 'number' && Number.isFinite(p.phase)
                        ? Math.min(Math.max(0, Math.floor(p.phase)), maxPhase)
                        : 0,
                    phaseStartTime: typeof p.phaseStartTime === 'string' ? p.phaseStartTime : new Date().toISOString(),
                };
                // Preserve mulch the player paid for
                if (typeof p.mulch === 'string' && VALID_MULCH_IDS.has(p.mulch)) {
                    plant.mulch = p.mulch as PlantInstance['mulch'];
                    if (typeof p.mulchAppliedAt === 'string') { plant.mulchAppliedAt = p.mulchAppliedAt; }
                }
                return plant;
            });
    }
    if (typeof imported.inventory === 'object' && imported.inventory !== null && !Array.isArray(imported.inventory)) {
        for (const [key, val] of Object.entries(imported.inventory)) {
            // Only accept known consumable ids
            if (!ConsumablesMap.has(key)) { continue; }
            if (typeof val === 'number' && val > 0 && Number.isFinite(val)) {
                sanitized.inventory[key] = Math.min(999999, Math.floor(val));
            }
        }
    }
    if (typeof imported.streak === 'object' && imported.streak !== null && !Array.isArray(imported.streak)) {
        sanitized.streak = {
            currentStreak: typeof imported.streak.currentStreak === 'number' ? Math.max(0, Math.floor(imported.streak.currentStreak)) : 0,
            lastClaimDate: typeof imported.streak.lastClaimDate === 'string' ? imported.streak.lastClaimDate : '',
            longestStreak: typeof imported.streak.longestStreak === 'number' ? Math.max(0, Math.floor(imported.streak.longestStreak)) : 0,
            totalRewardsClaimed: typeof imported.streak.totalRewardsClaimed === 'number' ? Math.max(0, Math.floor(imported.streak.totalRewardsClaimed)) : 0,
        };
    }
    const safeRecord = (v: unknown): { [k: string]: number } => {
        if (typeof v !== 'object' || v === null || Array.isArray(v)) { return {}; }
        const out: { [k: string]: number } = {};
        for (const [k, n] of Object.entries(v)) {
            if (typeof k === 'string' && typeof n === 'number' && Number.isFinite(n)) { out[k] = Math.max(0, Math.floor(n)); }
        }
        return out;
    };
    if (typeof imported.progress === 'object' && imported.progress !== null && !Array.isArray(imported.progress)) {
        const pr = imported.progress;
        sanitized.progress.counters = safeRecord(pr.counters);
        for (const key of Object.keys(safeRecord(pr.formsOwned))) {
            sanitized.progress.formsOwned[key] = 1;
        }
        if (typeof pr.unlocked === 'object' && pr.unlocked !== null && !Array.isArray(pr.unlocked)) {
            const knownIds = new Set(Achievements.map(a => a.id));
            for (const [id, date] of Object.entries(pr.unlocked)) {
                if (knownIds.has(id) && typeof date === 'string') {
                    sanitized.progress.unlocked[id] = date;
                }
            }
        }
    }
    if (typeof imported.calendar === 'object' && imported.calendar !== null && !Array.isArray(imported.calendar)) {
        sanitized.calendar = {
            month: typeof imported.calendar.month === 'string' ? imported.calendar.month.slice(0, 7) : '',
            claimedDays: Array.isArray(imported.calendar.claimedDays)
                ? Array.from(new Set<number>(imported.calendar.claimedDays
                    .filter((d: unknown): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 31)))
                : [],
        };
    }
    if (typeof imported.telemetry === 'object' && imported.telemetry !== null && !Array.isArray(imported.telemetry)) {
        const t = imported.telemetry;
        const safeNum = (v: unknown): number => typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
        sanitized.telemetry = {
            pokemonAdded: safeRecord(t.pokemonAdded),
            pokemonEvolved: safeRecord(t.pokemonEvolved),
            candyFed: safeNum(t.candyFed),
            wildPokemonCaught: safeNum(t.wildPokemonCaught),
            decorationsPlaced: safeNum(t.decorationsPlaced),
            goldEarned: safeNum(t.goldEarned),
            goldSpent: safeNum(t.goldSpent),
            sessionsCount: safeNum(t.sessionsCount),
            lastSessionDate: typeof t.lastSessionDate === 'string' ? t.lastSessionDate.slice(0, 10) : '',
        };
    }
    if (typeof imported.autoFeed === 'boolean') {
        sanitized.autoFeed = imported.autoFeed;
    }
    return sanitized;
}

async function exportPokemonCommand(): Promise<void> {
    const pets = saveManager.save.pets;
    if (pets.length === 0) {
        vscode.window.showInformationMessage('No Pokémon to export.');
        return;
    }

    const items: PetItem[] = pets.map((pet, i) =>
        new PetItem(i, pet.name, `${pet.color} ${pet.form ?? pet.specie}`),
    );
    const selected = await vscode.window.showQuickPick(items, {
        title: 'Select a Pokémon to share as a gift code',
        placeHolder: 'Pokémon',
        matchOnDescription: true,
    });
    if (selected === undefined) { return; }
    const pet = pets[selected.index];
    if (!pet) { return; }

    try {
        await vscode.env.clipboard.writeText(encodeGiftCode(pet));
        vscode.window.showInformationMessage(
            `🎁 Gift code for ${pet.name} copied to clipboard - send it to a friend! (${pet.name} stays with you.)`,
        );
    } catch (err) {
        log('Failed to export gift code:', err);
        vscode.window.showErrorMessage('Failed to copy the gift code to the clipboard.');
    }
}

async function importPokemonCommand(): Promise<void> {
    const revision = ownershipRevision;
    if (saveManager.save.pets.length >= saveManager.maxPokemon) {
        vscode.window.showWarningMessage(
            `You can only have up to ${saveManager.maxPokemon} Pokémon at once. Remove one first.`,
        );
        return;
    }

    let clipText: string;
    try {
        clipText = await vscode.env.clipboard.readText();
    } catch {
        vscode.window.showErrorMessage('Failed to read clipboard.');
        return;
    }

    if (!canEditGame() || revision !== ownershipRevision) { return; }
    const pet = decodeGiftCode(clipText);
    if (!pet) {
        vscode.window.showErrorMessage('The clipboard does not contain a valid Pokémon gift code.');
        return;
    }
    const extMatch = getExtendedCatalog().find(s => s.name.toLowerCase() === pet.specie.toLowerCase());
    if (extMatch && !(saveManager.save.unlockedExtendedSpecies ?? []).includes(extMatch.name)) {
        vscode.window.showWarningMessage(
            `${extMatch.name} is an Extended Pokédex species (${extMatch.spriteCoinCost} Sprite Coins). Unlock it first before importing!`,
        );
        return;
    }

    // Initialize derived fields for the new arrival
    pet.hp = Math.min(getMaxHp(pet), pet.hp ?? getMaxHp(pet));
    pet.stamina = Math.min(getMaxStamina(pet), pet.stamina ?? getMaxStamina(pet));
    pet.friendship = pet.friendship ?? randomStartingFriendship();
    pet.nature = pet.nature ?? PET_NATURES[Math.floor(Math.random() * PET_NATURES.length)];

    if (!saveManager.addPet(pet)) {
        vscode.window.showWarningMessage(
            `You can only have up to ${saveManager.maxPokemon} Pokémon at once. Remove one first.`,
        );
        return;
    }

    loadPet(pet);
    telemetry.trackPokemonAdded(pet.specie);
    noteFormOwned(pet.form ?? pet.specie);
    bumpProgress('petsSummoned');
    webview.postMessage({ type: 'pet_stats', value: buildPetStats() });
    vscode.window.showInformationMessage(`🎁 ${pet.name} joined your team!`);
}

async function exportWpkBackupCommand(): Promise<void> {
    try {
        const cfg = vscode.workspace.getConfiguration('wpokemon');
        const trainerId = (cfg.get<string>('trainerId', '') || cfg.get<string>('trainerName', '') || 'local-trainer').trim();
        const passphrase = await vscode.window.showInputBox({
            prompt: 'Optional passphrase for cross-machine restore (leave blank to bind to your trainerId)',
            password: true,
            ignoreFocusOut: true,
        });
        if (passphrase === undefined) { return; }

        const uri = await vscode.window.showSaveDialog({
            defaultUri: vscode.Uri.file(`wpokemon-backup-${new Date().toISOString().slice(0, 10)}.wpk`),
            filters: { 'wPokemon Encrypted Vault': ['wpk'] },
            saveLabel: 'Export Encrypted .wpk Backup',
        });
        if (!uri) { return; }

        const encrypted = encryptWpkBackup({
            save: saveManager.save,
            wallet: {
                spriteCoins: saveManager.save.spriteCoins ?? 0,
                unlockedExtendedSpecies: saveManager.save.unlockedExtendedSpecies ?? [],
                raidStars: saveManager.save.raidStars ?? 0,
                defenseMedals: saveManager.save.defenseMedals ?? 0,
                prismaticBalls: saveManager.save.prismaticBalls ?? 0,
            },
            trainerId,
            passphrase: passphrase || undefined,
        });
        await vscode.workspace.fs.writeFile(uri, Buffer.from(encrypted, 'utf8'));
        vscode.window.showInformationMessage(`Encrypted .wpk backup saved to ${path.basename(uri.fsPath)}!`);
    } catch (err) {
        log('Failed to export .wpk backup:', err);
        vscode.window.showErrorMessage('Failed to export encrypted .wpk backup.');
    }
}

async function importWpkBackupCommand(): Promise<void> {
    const revision = ownershipRevision;
    const uris = await vscode.window.showOpenDialog({
        canSelectMany: false,
        filters: { 'wPokemon Encrypted Vault': ['wpk'] },
        openLabel: 'Import Encrypted .wpk Backup',
    });
    if (!uris || uris.length === 0) { return; }

    let raw: string;
    try {
        const bytes = await vscode.workspace.fs.readFile(uris[0]);
        raw = Buffer.from(bytes).toString('utf8');
    } catch {
        vscode.window.showErrorMessage('Failed to read .wpk backup file.');
        return;
    }

    const cfg = vscode.workspace.getConfiguration('wpokemon');
    const trainerId = (cfg.get<string>('trainerId', '') || cfg.get<string>('trainerName', '') || 'local-trainer').trim();
    const passphrase = await vscode.window.showInputBox({
        prompt: 'Enter backup passphrase (leave blank if exported without passphrase on same trainerId)',
        password: true,
        ignoreFocusOut: true,
    });
    if (passphrase === undefined) { return; }

    let decrypted;
    try {
        decrypted = decryptWpkBackup(raw, {
            expectedTrainerId: trainerId,
            passphrase: passphrase || undefined,
            importedBackupIds: saveManager.save.importedBackupIds,
        });
    } catch (err) {
        log('Failed to decrypt .wpk backup:', err);
        vscode.window.showErrorMessage(err instanceof Error ? err.message : 'Invalid or tampered .wpk backup.');
        return;
    }

    if (!canEditGame() || revision !== ownershipRevision) { return; }
    let restored: Save;
    try {
        restored = sanitizeImportedSave(JSON.stringify(decrypted.save));
    } catch {
        vscode.window.showErrorMessage('Corrupted save payload inside .wpk backup.');
        return;
    }
    restored.spriteCoins = Math.max(0, Math.floor(decrypted.wallet.spriteCoins || 0));
    restored.raidStars = Math.max(0, Math.floor(decrypted.wallet.raidStars || 0));
    restored.defenseMedals = Math.max(0, Math.floor(decrypted.wallet.defenseMedals || 0));
    restored.prismaticBalls = Math.max(0, Math.floor(decrypted.wallet.prismaticBalls || 0));
    restored.unlockedExtendedSpecies = Array.from(new Set(decrypted.wallet.unlockedExtendedSpecies ?? []));
    restored.importedBackupIds = recordImportedBackupId(saveManager.save.importedBackupIds, decrypted.backupId);

    if (!saveManager.replaceSave(restored)) {
        vscode.window.showErrorMessage('Failed to apply restored .wpk backup.');
        return;
    }
    syncAutoFeedState();
    ownershipRevision++;
    webview.postMessage({ type: 'reset' });
    initGame();
    ensureCalendarMonth();
    evaluateAchievements();
    postBadgesData();
    void syncSaveBackup();
    vscode.window.showInformationMessage('Encrypted .wpk backup restored successfully!');
}

async function importSaveCommand(): Promise<void> {
    const revision = ownershipRevision;
    const confirm = await vscode.window.showWarningMessage(
        'This will replace your current save with data from the clipboard. Continue?',
        { modal: true },
        'Import',
    );
    if (confirm !== 'Import') { return; }

    let clipText: string;
    try {
        clipText = await vscode.env.clipboard.readText();
    } catch {
        vscode.window.showErrorMessage('Failed to read clipboard.');
        return;
    }

    // Parse and sanitize first - the current save is only replaced when the
    // clipboard data is actually valid.
    let sanitized: Save;
    try {
        sanitized = sanitizeImportedSave(clipText);
    } catch (err) {
        log('Failed to import save:', err);
        vscode.window.showErrorMessage('Failed to import save - invalid JSON or format.');
        return;
    }

    if (!canEditGame() || revision !== ownershipRevision) { return; }
    // Preserve wPokemon-exclusive wallet & progression fields when importing older/legacy JSONs.
    const currentSave = saveManager.save;
    sanitized.spriteCoins = Math.max(sanitized.spriteCoins ?? 0, currentSave.spriteCoins ?? 0);
    sanitized.raidStars = Math.max(sanitized.raidStars ?? 0, currentSave.raidStars ?? 0);
    sanitized.defenseMedals = Math.max(sanitized.defenseMedals ?? 0, currentSave.defenseMedals ?? 0);
    sanitized.arenaCharge = Math.max(sanitized.arenaCharge ?? 0, currentSave.arenaCharge ?? 0);
    sanitized.unlockedExtendedSpecies = Array.from(new Set([
        ...(currentSave.unlockedExtendedSpecies ?? []),
        ...(sanitized.unlockedExtendedSpecies ?? []),
    ]));
    if ((!sanitized.gyms || sanitized.gyms.length === 0) && currentSave.gyms.length > 0) {
        sanitized.gyms = currentSave.gyms;
    }
    if (!sanitized.virtualFence && currentSave.virtualFence) {
        sanitized.virtualFence = currentSave.virtualFence;
    }
    if (!saveManager.replaceSave(sanitized)) {
        vscode.window.showErrorMessage('Import failed - your previous game is unchanged. Check the Pokemon Pets output for details.');
        return;
    }
    syncAutoFeedState();

    ownershipRevision++;
    webview.postMessage({ type: 'reset' });
    initGame();
    // Re-check achievements against the imported counters and refresh the
    // badges view so nothing shows as "complete but locked"
    ensureCalendarMonth();
    evaluateAchievements();
    postBadgesData();
    void syncSaveBackup();
    vscode.window.showInformationMessage('Save imported successfully! 🎉');
}

function showStatsCommand(): void {
    if (!telemetry.isEnabled()) {
        vscode.window.showInformationMessage(
            'Telemetry is disabled. Enable it in settings: wpokemon.telemetry',
        );
        return;
    }
    const summary = telemetry.getSummary();
    const streak = streakService.getData();
    const fullSummary = summary + `\nCoding streak: ${streak.currentStreak} days (best: ${streak.longestStreak})`;
    vscode.window.showInformationMessage(fullSummary, { modal: true });
}

function toggleAutoFeedCommand(): void {
    autoFeedEnabled = !autoFeedEnabled;
    saveManager.save.autoFeed = autoFeedEnabled;
    saveManager.scheduleSave();
    void vscode.commands.executeCommand('setContext', 'wpokemon.autoFeedOn', autoFeedEnabled);
    vscode.window.showInformationMessage(`Auto Feed: ${autoFeedEnabled ? 'ON' : 'OFF'}`);
}

// ── Configuration changes ───────────────────────────────────────────────

function handleConfigurationChange(event: vscode.ConfigurationChangeEvent): void {
    if (shuttingDown) { return; }
    if (!event.affectsConfiguration('wpokemon')) { return; }
    config = vscode.workspace.getConfiguration('wpokemon');

    if (event.affectsConfiguration('wpokemon.background')) {
        webview.postMessage({ type: 'background', value: config.get('background') });
    }
    if (event.affectsConfiguration('wpokemon.scale')) {
        webview.postMessage({ type: 'scale', value: config.get('scale') });
    }
    if (event.affectsConfiguration('wpokemon.menuScale')) {
        webview.postMessage({ type: 'menu_scale', value: config.get('menuScale') });
    }
    if (event.affectsConfiguration('wpokemon.filter')) {
        webview.postMessage({ type: 'filter', value: config.get('filter') });
    }
    if (event.affectsConfiguration('wpokemon.desktopCompanion')
        || event.affectsConfiguration('wpokemon.desktopCompanionEdge')
        || event.affectsConfiguration('wpokemon.desktopCompanionOpacity')
        || event.affectsConfiguration('wpokemon.desktopCompanionSize')
        || event.affectsConfiguration('wpokemon.desktopCompanionSpeed')
        || event.affectsConfiguration('wpokemon.desktopCompanionCursorGhostPx')) {
        void syncDesktopCompanion();
    }
    if (event.affectsConfiguration('wpokemon.bossOverlayName')
        || event.affectsConfiguration('wpokemon.bossOverlaySpecies')
        || event.affectsConfiguration('wpokemon.bossOverlayOpacity')
        || event.affectsConfiguration('wpokemon.bossOverlaySize')
        || event.affectsConfiguration('wpokemon.bossOverlayCorner')
        || event.affectsConfiguration('wpokemon.bossOverlaySpeed')
        || event.affectsConfiguration('wpokemon.bossOverlayShowSlayers')
        || event.affectsConfiguration('wpokemon.bossOverlayShowHp')
        || event.affectsConfiguration('wpokemon.bossOverlayShowCharge')
        || event.affectsConfiguration('wpokemon.bossOverlayShowBadge')
        || event.affectsConfiguration('wpokemon.bossLanSync')
        || event.affectsConfiguration('wpokemon.bossBaseHp')) {
        postBossRaidState();
    }
    if (event.affectsConfiguration('wpokemon.wild')) {
        webview.postMessage({ type: 'wild_pokemons', value: config.get('wild') });
    }
    if (event.affectsConfiguration('wpokemon.enableEggs')) {
        webview.postMessage({ type: 'eggs', value: config.get<boolean>('enableEggs', false) ? saveManager.save.eggs : [] });
    }
    if (event.affectsConfiguration('wpokemon.telemetry')) {
        telemetry.setEnabled(config.get<boolean>('telemetry', false));
    }
    if (event.affectsConfiguration('wpokemon.dayNightCycle')) {
        if (config.get<boolean>('dayNightCycle', true)) {
            sendDayNightTint();
            startDayNightTimer();
        } else {
            stopDayNightTimer();
            webview.postMessage({ type: 'day_night', timeOfDay: 'day', opacity: 0 });
        }
    }
    if (event.affectsConfiguration('wpokemon.enablePetChat')
        || event.affectsConfiguration('wpokemon.enablePetRename')
        || event.affectsConfiguration('wpokemon.enableLocalSpar')) {
        webview.postMessage({ type: 'ui_flags', uiFlags: getUiFlags() });
    }
    if (event.affectsConfiguration('wpokemon.defaultBallTier')
        || event.affectsConfiguration('wpokemon.weather')
        || event.affectsConfiguration('wpokemon.season')
        || event.affectsConfiguration('wpokemon.timeOfDayMode')
        || event.affectsConfiguration('wpokemon.gameSpeed')
        || event.affectsConfiguration('wpokemon.soundSfx')
        || event.affectsConfiguration('wpokemon.loFiBgm')
        || event.affectsConfiguration('wpokemon.graphicsQuality')
        || event.affectsConfiguration('wpokemon.enableSparkles')
        || event.affectsConfiguration('wpokemon.enableAmbientCritters')
        || event.affectsConfiguration('wpokemon.deepWorkLock')) {
        webview.postMessage({ type: 'preferences', preferences: getWebviewPreferences() });
    }
    if (event.affectsConfiguration('wpokemon.maxPokemon')) {
        saveManager.maxPokemon = readMaxPokemon();
        // Existing pets stay in both the save and view; only additions are capped.
    }
    if (event.affectsConfiguration('wpokemon.nativeArenaAutoStart')
        || event.affectsConfiguration('wpokemon.nativeArenaAutoDownload')
        || event.affectsConfiguration('wpokemon.nativeArenaUrl')) {
        void triggerNativeArenaAutoStart();
    }
}

async function triggerNativeArenaAutoStart(): Promise<void> {
    const cfg = vscode.workspace.getConfiguration('wpokemon');
    const res = await ensureNativeArenaRunning({
        nativeArenaUrl: getNativeArenaUrl(),
        autoStart: cfg.get<boolean>('nativeArenaAutoStart', true),
        autoDownload: cfg.get<boolean>('nativeArenaAutoDownload', true),
        expectedVersion: NATIVE_ARENA_EXPECTED_VERSION,
        isBaselineMode: studyManager?.isBaselineMode() ?? false,
        remoteName: (vscode.env as unknown as { remoteName?: string }).remoteName,
        logFn: msg => log(msg),
    });
    if (res.status === 'started' || res.status === 'already_running') {
        refreshNativeArenaStatus();
    } else if (res.status === 'skipped') {
        log(`Native Arena auto-start skipped (${res.reason ?? 'unknown'})`);
    }
}

// ── Activation / Deactivation ───────────────────────────────────────────

export function activate(context: vscode.ExtensionContext): void {
    shuttingDown = false;
    const output = vscode.window.createOutputChannel('Pokemon Pets');
    setLogSink(output);
    context.subscriptions.push(output, { dispose: () => setLogSink(undefined) });
    log('Pokemon Pets is now active 😽');

    // Initialize save manager (auto-migrating upstream Anasfiguigui.pokemon-pets save on fresh install)
    extContext = context;
    const legacyMigration = migrateLegacySaveIfNeeded(context.globalStorageUri.fsPath);
    if (legacyMigration.migrated) {
        log(`Migrated upstream save from ${legacyMigration.sourceFile}`);
        void context.globalState?.update('wpokemon.legacyImported', true);
        void vscode.window.showInformationMessage('🎉 Welcome to wPokemon! Your farm, decorations, coins, and Pokémon were automatically migrated from Pokemon-Pets.');
    } else if (!context.globalState?.get<boolean>('wpokemon.legacyImported') && findLegacyStorageDir(context.globalStorageUri.fsPath)) {
        void vscode.window.showInformationMessage(
            'Found an existing Pokemon-Pets (Anasfiguigui) farm with items, decorations & Pokémon. Import it into wPokemon?',
            'Import Farm Now',
            'Later',
        ).then(choice => {
            if (choice === 'Import Farm Now') {
                void vscode.commands.executeCommand('wpokemon.importLegacySave');
            } else if (choice === 'Later') {
                void context.globalState?.update('wpokemon.legacyImported', true);
            }
        });
    }
    if (vscode.extensions?.getExtension?.(LEGACY_EXTENSION_ID) && !context.globalState?.get<boolean>('wpokemon.legacyNoticeShown')) {
        void context.globalState?.update('wpokemon.legacyNoticeShown', true);
        void vscode.window.showInformationMessage(
            'Both Pokemon-Pets (Anasfiguigui) and wPokemon are installed. Disable the older Pokemon-Pets extension to avoid duplicate panels.',
        );
    }
    saveManager = new SaveManager(context.globalStorageUri.fsPath);
    saveManager.maxPokemon = readMaxPokemon();
    saveManager.onSaveError = message => {
        void vscode.window.showErrorMessage(`Pokemon Pets could not save your progress: ${message}`);
    };
    log(`Save location: ${saveManager.getSavePath()}`);

    // Settings Sync: sync the backup key across machines, and restore it on
    // a fresh install (never over an existing local save)
    context.globalState.setKeysForSync([SAVE_BACKUP_KEY]);
    let sessionError: string | undefined;
    gameSession = new WindowSession(context.globalStorageUri.fsPath, {
        focused: () => vscode.window.state.focused,
        acquired: () => {
            saveManager.readOnly = false;
            try { saveManager.loadGame(); }
            catch (err) { saveManager.readOnly = true; throw err; }
            ownershipRevision++;
            syncAutoFeedState();
            webview.postMessage({ type: 'reset' });
            initGame();
            startOwnerActivity();
        },
        releasing: () => {
            if (!saveManager.flushSave()) { return false; }
            ownershipRevision++;
            saveManager.readOnly = true;
            clearTimeout(streakToastTimer);
            clearTimeout(dailyReminderTimer);
            webview.postMessage({ type: 'session_state', readOnly: true });
            return true;
        },
        following: () => {
            if (!saveManager.hasDiskChanged()) { return; }
            saveManager.loadGame();
            syncAutoFeedState();
            webview.postMessage({ type: 'reset' });
            initGame();
        },
        error: err => {
            const message = err instanceof Error ? err.message : String(err);
            if (message !== sessionError) {
                log('Window save coordination failed:', err);
                sessionError = message;
                void vscode.window.showErrorMessage(`Pokemon Pets could not synchronize this window: ${message}`);
            }
        },
    });
    try {
        saveManager.readOnly = !gameSession.initialize(vscode.window.state.focused);
        const backup = config.get<boolean>('syncSaveBackup', true)
            ? context.globalState.get<string>(SAVE_BACKUP_KEY) : undefined;
        saveManager.loadGame(typeof backup === 'string' ? backup : undefined);
    } catch (err) {
        gameSession.dispose();
        log('Save loading failed; game stopped to protect existing progress:', err);
        void vscode.window.showErrorMessage(
            `Pokemon Pets could not load your save. No new game was created. ${err instanceof Error ? err.message : String(err)}. Save: ${saveManager.getSavePath()}`,
            'Open save',
        ).then(action => {
            if (action === 'Open save') {
                void vscode.commands.executeCommand('vscode.open', vscode.Uri.file(saveManager.getSavePath()));
            }
        });
        return;
    }
    if (saveManager.recoverySource) {
        log(`Recovered save from ${saveManager.recoverySource}`);
        void vscode.window.showInformationMessage(`Pokemon Pets recovered your save from ${saveManager.recoverySource}.`);
    }
    syncAutoFeedState();

    // Seed the backup baseline right away
    syncSaveBackup();

    // Initialize services
    const telemetryEnabled = config.get<boolean>('telemetry', false);
    telemetry = new TelemetryService(saveManager, telemetryEnabled);
    evolution = new EvolutionService(saveManager);
    streakService = new StreakService(saveManager);
    rewardsTracker = new CodingRewardsTracker();
    extensionSecrets = context.secrets;
    extensionGlobalState = context.globalState;
    cloudSync = new CloudSyncService(() => readCloudConfig());
    lanP2P = new LanP2PService(
        () => {
            const vsCfg = vscode.workspace.getConfiguration('wpokemon');
            const defaults = getDefaultCloudIdentity();
            return {
                teamCode: (vsCfg.get<string>('teamCode', '') ?? '').trim(),
                trainerId: (vsCfg.get<string>('trainerId', '') ?? '').trim() || defaults.trainerId,
                displayName: (vsCfg.get<string>('trainerName', '') ?? '').trim() || defaults.trainerName,
                raider: getActiveRaiderPayload(),
                gymStatus: getLocalGymStatus(),
            };
        },
        async (raid: LanIncomingRaid): Promise<LanRaidOutcome> => {
            let defender = saveManager.save.pets.find(p => p.isRaider) ?? saveManager.save.pets[0];
            let bestPower = defender ? (getCombatStats(defender).atk + getCombatStats(defender).def + getPetLevel(defender) * 2) : 0;
            if (!saveManager.save.pets.some(p => p.isRaider)) {
                for (const pet of saveManager.save.pets) {
                    const s = getCombatStats(pet);
                    const p = s.atk + s.def + getPetLevel(pet) * 2;
                    if (p >= bestPower) { bestPower = p; defender = pet; }
                }
            }
            const defenderName = defender ? defender.name : 'Wild Guard';
            const defNorm = defender ? normalizePet(defender) : { form: 'eevee', sprite: 'eevee', spriteSize: 32 };
            const defenderSpecie = defender ? defender.specie : 'eevee';
            const defenderCodingBuff = (saveManager.save.streak?.currentStreak ?? 0) > 0;
            const combat = resolveElementalCombat(
                { specie: raid.raiderSpecie, power: raid.raiderPower, codingBuff: raid.raiderCodingBuff, critBonus: raid.raiderCritBonus },
                { specie: defenderSpecie, power: Math.max(25, bestPower), restedBuff: Boolean(defender?.restedUntilMs && defender.restedUntilMs > Date.now()), codingBuff: defenderCodingBuff, critBonus: getAiCritBonusFraction() },
                createSeededRng(raid.raidId),
            );
            let defenderLevelUp = false;
            let defenderNewLevel = defender ? getPetLevel(defender) : 1;
            if (defender) {
                const xpRes = grantPetXp(defender, combat.defenderXpGain);
                defenderLevelUp = xpRes.leveledUp;
                defenderNewLevel = xpRes.newLevel;
            }
            const battleDurationMs = getArenaBattleDurationMs();
            let defenderSpriteCoins = 0;
            if (combat.defenderWon) {
                arenaWinStreak++;
                saveManager.save.defenseMedals = (saveManager.save.defenseMedals ?? 0) + 1;
                defenderSpriteCoins = awardVictorySpriteCoins(0, false);
            } else {
                arenaWinStreak = 0;
                defenderSpriteCoins = awardDefeatSpriteCoins(false);
            }
            saveManager.scheduleSave();
            webview.postMessage({ type: 'pokedex_silent', pets: saveManager.save.pets });

            const formMatch = findPokemonForm(raid.raiderSpecie);
            void ensureOpponentSpriteCached(raid.raiderSpecie);
            const defFormMatch = findPokemonForm(defenderSpecie);
            const defConsolation = defenderSpriteCoins > 0 ? ` · +${defenderSpriteCoins} 💎` : '';
            const summary = combat.defenderWon
                ? `🏆 ${defenderName} defeated ${raid.attackerName}'s ${raid.raiderName} (+${defenderSpriteCoins} 💎)!`
                : `⚔ ${raid.attackerName}'s ${raid.raiderName} defeated ${defenderName}${defConsolation}!`;

            showActiveDuelControls(battleDurationMs);
            void routeDuel({
                nativeArenaUrl: getNativeArenaUrl(),
                payload: {
                    ...getNativeArenaDisplayOptions(),
                    type: 'arena_battle_start',
                    raidId: raid.raidId,
                    durationMs: battleDurationMs,
                    attackerOwner: raid.attackerName,
                    attackerPetName: raid.raiderName,
                    attackerSpecie: raid.raiderSpecie,
                    attackerSprite: raid.raiderSprite ?? formMatch?.sprite ?? raid.raiderSpecie.toLowerCase().replaceAll(' ', '_'),
                    attackerSpriteSize: raid.raiderSpriteSize ?? formMatch?.spriteSize ?? 32,
                    defenderOwner: 'You',
                    defenderPetName: defenderName,
                    defenderSpecie,
                    defenderShiny: Boolean(defender?.isShiny),
                    defenderSprite: defNorm.sprite ?? defFormMatch?.sprite ?? defenderSpecie.toLowerCase().replaceAll(' ', '_'),
                    defenderSpriteSize: defNorm.spriteSize ?? defFormMatch?.spriteSize ?? 32,
                    defenderWon: combat.defenderWon,
                    attackerElement: combat.attackerElement,
                    defenderElement: combat.defenderElement,
                    attackerEffectiveness: combat.attackerEffectiveness,
                    defenderEffectiveness: combat.defenderEffectiveness,
                    rounds: combat.rounds,
                    weather: combat.weather,
                    wagerCoins: 0,
                    defenderCodingBuff,
                    defenderStreak: arenaWinStreak,
                    summary,
                },
                postToFarm: (msg) => webview.postMessage(msg),
            }).then(mode => {
                if (mode === 'native') {
                    webview.postMessage({
                        type: 'raider_departed',
                        petName: defenderName,
                        targetName: raid.attackerName,
                        durationMs: battleDurationMs,
                    });
                }
            });
            return {
                raidId: raid.raidId,
                defenderWon: combat.defenderWon,
                defenderName,
                defenderSpecie,
                defenderSprite: defNorm.sprite ?? defFormMatch?.sprite ?? defenderSpecie.toLowerCase().replaceAll(' ', '_'),
                defenderSpriteSize: defNorm.spriteSize ?? defFormMatch?.spriteSize ?? 32,
                wagerCoins: 0,
                winnerSpriteCoins: defenderSpriteCoins,
                combat,
                summary,
            };
        },
        (outcome: LanRaidOutcome) => {
            if (notifiedResolvedRaidIds.has(`outcome:${outcome.raidId}`)) { return; }
            trackBoundedId(notifiedResolvedRaidIds, `outcome:${outcome.raidId}`);
            const won = !outcome.defenderWon;
            const raiderPet = saveManager.save.pets.find(p => p.isRaider) ?? saveManager.save.pets[0];
            let leveledUp = false;
            let newLevel = raiderPet ? getPetLevel(raiderPet) : 1;
            if (raiderPet) {
                const xpRes = grantPetXp(raiderPet, won ? 22 : 8);
                leveledUp = xpRes.leveledUp;
                newLevel = xpRes.newLevel;
            }
            let attackerSpriteCoins = 0;
            if (won) {
                arenaWinStreak++;
                saveManager.save.raidStars = (saveManager.save.raidStars ?? 0) + 1;
                attackerSpriteCoins = awardVictorySpriteCoins(0, false);
            } else {
                arenaWinStreak = 0;
                attackerSpriteCoins = awardDefeatSpriteCoins(false);
            }
            const loserConsolation = !won && attackerSpriteCoins > 0 ? ` · +${attackerSpriteCoins} 💎` : '';
            const receiptSummary = won
                ? `🏆 Won vs ${outcome.defenderName}! +${attackerSpriteCoins} 💎 Sprite Coins`
                : `⚔ Lost vs ${outcome.defenderName}${loserConsolation}${outcome.winnerSpriteCoins ? ` · Winner +${outcome.winnerSpriteCoins} 💎` : ''}`;
            if (outcome.combat && !notifiedResolvedRaidIds.has(`duel:${outcome.raidId}`) && raiderPet) {
                trackBoundedId(notifiedResolvedRaidIds, `duel:${outcome.raidId}`);
                const atkNorm = normalizePet(raiderPet);
                const battleDurationMs = getArenaBattleDurationMs();
                showActiveDuelControls(battleDurationMs);
                void routeDuel({
                    nativeArenaUrl: getNativeArenaUrl(),
                    payload: {
                        ...getNativeArenaDisplayOptions(),
                        type: 'arena_battle_start',
                        raidId: outcome.raidId,
                        durationMs: battleDurationMs,
                        attackerOwner: 'You',
                        attackerPetName: raiderPet.name,
                        attackerSpecie: raiderPet.specie,
                        attackerSprite: atkNorm.sprite,
                        attackerSpriteSize: atkNorm.spriteSize,
                        attackerShiny: Boolean(raiderPet.isShiny),
                        defenderOwner: 'LAN Peer',
                        defenderPetName: outcome.defenderName,
                        defenderSpecie: outcome.defenderSpecie,
                        defenderSprite: outcome.defenderSprite ?? outcome.defenderSpecie.toLowerCase().replaceAll(' ', '_'),
                        defenderSpriteSize: outcome.defenderSpriteSize ?? 32,
                        defenderWon: outcome.defenderWon,
                        attackerElement: outcome.combat.attackerElement,
                        defenderElement: outcome.combat.defenderElement,
                        attackerEffectiveness: outcome.combat.attackerEffectiveness,
                        defenderEffectiveness: outcome.combat.defenderEffectiveness,
                        rounds: outcome.combat.rounds,
                        weather: outcome.combat.weather,
                        wagerCoins: 0,
                        attackerStreak: arenaWinStreak,
                        summary: receiptSummary,
                    },
                    postToFarm: (msg) => webview.postToArena(msg),
                });
            }
            saveManager.scheduleSave();
            webview.postMessage({ type: 'pokedex_silent', pets: saveManager.save.pets });
            webview.postMessage({ type: 'show_message', text: receiptSummary });
            webview.postMessage({
                type: 'raider_returned',
                raidId: outcome.raidId,
                won,
                leveledUp,
                newLevel,
                summary: receiptSummary,
            });
        },
        handleIncomingLanGymChallenge,
    );
    lanP2P.setTrailVisitHandler(async (req) => {
        if (!canEditGame() || Date.now() < awayVisitingUntilMs) {
            return { accepted: false };
        }
        const vsCfg = vscode.workspace.getConfiguration('wpokemon');
        if (!vsCfg.get<boolean>('desktopCompanion', false)) {
            return { accepted: false };
        }
        const leader = saveManager.save.pets.find(p => p.isRaider) ?? saveManager.save.pets[0];
        if (!leader) {
            return { accepted: false };
        }
        const nativeUrl = getNativeArenaUrl();
        if (!nativeUrl) {
            return { accepted: false };
        }
        const durMs = Math.max(6000, Math.min(20000, Math.floor(req.durationMs || 12000)));
        awayVisitingUntilMs = Date.now() + durMs;
        const ok = await fetch(`${nativeUrl.replace(/\/+$/, '')}/companion/trail-visit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action: 'depart',
                targetName: req.requesterName || 'Teammate',
                durationMs: durMs,
            }),
            signal: AbortSignal.timeout(800),
        }).then(r => r.ok).catch(() => false);
        if (!ok) {
            awayVisitingUntilMs = 0;
            return { accepted: false };
        }
        const norm = normalizePet(leader);
        const defaults = getDefaultCloudIdentity();
        const myName = (vsCfg.get<string>('trainerName', '') ?? '').trim() || defaults.trainerName;
        return {
            accepted: true,
            friendName: myName,
            friendSpecie: leader.specie,
            friendSprite: norm.sprite,
        };
    });
    if (getSyncBackend() === 'lan') {
        void lanP2P.start(true);
    }
    const fallbackTok = context.globalState?.get<string>('wpokemon.cloudTokenFallback');
    if (fallbackTok) { cachedCloudToken = fallbackTok; }
    void context.secrets?.get('wpokemon.cloudToken')?.then(tok => {
        if (tok) { cachedCloudToken = tok; }
    });

    // Initialize webview provider (before the streak toast so the deferred
    // money refresh has a provider to talk to)
    cachedExtensionUri = context.extensionUri;
    webview = new WebViewProvider(context);
    studyManager = new StudyManager(context.globalState);
    arenaCharge = new ArenaChargeTracker(saveManager.save.arenaCharge);
    gymCharge = new GymChargeTracker(saveManager.save.gymCharge ?? 0);
    spriteCache = new SpriteCache(context.globalStorageUri.fsPath);
    getExtendedCatalog(context.extensionUri);
    // Non-blocking startup config refresh (stale-while-revalidate)
    if (!process.env.VITEST) {
        void (async () => {
            if (!studyManager) { return; }
            const st = await studyManager.refreshConfig();
            const cfg = vscode.workspace.getConfiguration('wpokemon');
            await studyManager.applyRemoteDefaults(
                st.defaultConfig,
                key => {
                    const inspected = cfg.inspect(key);
                    return inspected?.globalValue !== undefined
                        || inspected?.workspaceValue !== undefined
                        || inspected?.workspaceFolderValue !== undefined;
                },
                (key, val) => cfg.update(key, val, vscode.ConfigurationTarget.Global),
            );
            void triggerNativeArenaAutoStart();
            if (studyManager.getConsent() === 'unset' && !shuttingDown) {
                studyOptInTimer = setTimeout(async () => {
                    studyOptInTimer = undefined;
                    if (!studyManager || shuttingDown || studyManager.getConsent() !== 'unset') { return; }
                    const pick = await vscode.window.showInformationMessage(
                        '🔬 Join the anonymous 1-month wPokemon productivity study? Your garden and arena stay fully active (zero source code or prompts collected).',
                        'Participate',
                        'No, thanks',
                    );
                    if (pick === 'Participate') {
                        const enrolled = await studyManager.enroll(saveManager.save.pets.length > 0);
                        if (enrolled) {
                            void vscode.window.showInformationMessage(
                                `✅ Study started! Cohort ${enrolled.cohort} · Your garden and arena remain active.`,
                            );
                        }
                    } else if (pick === 'No, thanks') {
                        await studyManager.setConsent('declined');
                    }
                }, 5000);
            }
        })();
    }
    webview.setMessageHandler(handleWebviewMessage);
    webview.setVisibilityHandler(() => {
        refreshNativeArenaStatus();
        if (config.get<boolean>('dayNightCycle', true)) {
            sendDayNightTint();
        }
        const leader = saveManager.save.pets.find(p => p.isRaider) ?? saveManager.save.pets[0];
        if (leader) {
            const f = findPokemonForm(leader.form ?? leader.specie);
            webview.postToArena({
                type: 'arena_idle_leader',
                name: leader.name,
                specie: leader.specie,
                sprite: leader.sprite ?? f?.sprite ?? leader.specie.toLowerCase().replaceAll(' ', '_'),
                spriteSize: leader.spriteSize ?? f?.spriteSize ?? 32,
                isShiny: Boolean(leader.isShiny),
            });
        }
    });

    let sessionStarted = false;
    function startOwnerActivity(): void {
        if (!sessionStarted) { telemetry.trackSession(); }
        // Claim daily streak reward
        try {
            const reward = streakService.claimDaily();
            if (reward) {
                saveManager.updateMoney(saveManager.save.money + reward.gold);
                telemetry.trackGoldEarned(reward.gold);
                addProgress('goldEarnedTotal', reward.gold);
                streakToastTimer = setTimeout(() => {
                    streakToastTimer = undefined;
                    vscode.window.showInformationMessage(reward.message);
                    webview.postMessage({ type: 'money', value: saveManager.save.money });
                }, 2000);
            }
        } catch (err) {
            log('Failed to claim daily streak:', err);
        }

        try {
            evaluateAiMilestonesAndAutoDuel();
        } catch (err) {
            log('AI Focus evaluation skipped:', err);
        }

        // Calendar month rollover + achievement catch-up (also unlocks badges
        // retroactively for veterans whose counters were seeded from telemetry)
        ensureCalendarMonth();
        evaluateAchievements();

        // Gentle daily-reward reminder when today's calendar day is unclaimed
        if (!sessionStarted && !saveManager.save.calendar.claimedDays.includes(new Date().getDate())) {
            dailyReminderTimer = setTimeout(() => {
                dailyReminderTimer = undefined;
                vscode.window.showInformationMessage(
                    '📅 Your daily reward is ready - open Badges from the Actions menu to claim it!',
                );
            }, 5000);
        }
        sessionStarted = true;
    }
    if (canEditGame()) { startOwnerActivity(); }
    gameSession.start();

    const nativeArenaPollTimer = setInterval(() => {
        if (typeof webview?.isWebviewVisible === 'function' && webview.isWebviewVisible()) { refreshNativeArenaStatus(); }
        syncFromMcpBridge();
        void pollTrailEventsFromNative();
    }, 15_000);
    if (!studyManager) {
        void triggerNativeArenaAutoStart();
    }
    const aiMilestonePollTimer = setInterval(() => {
        try { evaluateAiMilestonesAndAutoDuel(); } catch { /* ignore */ }
    }, 60_000);
    context.subscriptions.push(
        { dispose: () => { clearInterval(nativeArenaPollTimer); clearInterval(aiMilestonePollTimer); clearActiveDuelControls(); hideDuelStatusBarItem?.dispose(); hideDuelStatusBarItem = undefined; } },
        webview,
        vscode.window.registerWebviewViewProvider(WebViewProvider.viewType, webview),
        vscode.commands.registerCommand('wpokemon.hideArena', async () => {
            clearActiveDuelControls();
            const url = getNativeArenaUrl();
            if (url) {
                await hideNativeArena(url);
            }
            webview.postMessage({ type: 'hide_farm_duel' });
        }),
        vscode.commands.registerCommand('wpokemon.checkNativeOverlay', async () => {
            const url = getNativeArenaUrl();
            const remoteName = (vscode.env as unknown as { remoteName?: string }).remoteName;
            const support = getNativeArenaPlatformSupport(process.platform, process.arch, process.env, remoteName);
            const info = getNativeArenaInstallInfo();
            const binExists = fs.existsSync(info.binaryPath);
            const health = await checkNativeArenaHealthInfo(url);
            const summary = [
                `Platform: ${process.platform}/${process.arch} (${support.supported ? 'supported' : support.reason ?? 'unsupported'})`,
                `Binary: ${binExists ? 'installed' : 'missing'} (${info.binaryPath})`,
                `Daemon: ${health.ok ? `running v${health.version ?? '?'}` : 'not reachable'} (${url || 'no URL'})`,
                `El Sendero: ${health.companionAlive ? 'active' : 'inactive'}`,
                health.lastOverlayError ? `Last error: ${health.lastOverlayError}` : undefined,
            ].filter(Boolean).join(' | ');
            log(`[Native Overlay Check] ${summary}`);
            if (!support.supported || !health.ok || health.lastOverlayError) {
                const action = await vscode.window.showWarningMessage(summary, 'Install / Restart Overlay');
                if (action === 'Install / Restart Overlay') {
                    await vscode.commands.executeCommand('wpokemon.installNativeArena');
                }
            } else {
                void vscode.window.showInformationMessage(`✅ ${summary}`);
            }
        }),
        vscode.commands.registerCommand('wpokemon.forceUpdateNativeArena', async () => {
            const url = getNativeArenaUrl();
            const info = getNativeArenaInstallInfo();
            const versionFile = path.join(info.installDir, '.wpokemon-arena.version');
            const health = await checkNativeArenaHealthInfo(url);
            if (health.ok) {
                try { await fetch(`${url.replace(/\/+$/, '')}/shutdown`, { method: 'POST' }); } catch { /* ignore */ }
                await new Promise(r => setTimeout(r, 300));
            }
            try { if (fs.existsSync(versionFile)) { fs.unlinkSync(versionFile); } } catch { /* ignore */ }
            const res = await ensureNativeArenaRunning({
                nativeArenaUrl: url,
                autoStart: true,
                autoDownload: true,
                expectedVersion: NATIVE_ARENA_EXPECTED_VERSION,
                logFn: (msg) => log(msg),
            });
            if (res.status === 'started' || res.status === 'already_running') {
                await syncDesktopCompanion();
                void vscode.window.showInformationMessage(`✅ Native Arena updated to v${NATIVE_ARENA_EXPECTED_VERSION} and restarted!`);
            } else {
                const pick = await vscode.window.showWarningMessage(
                    `Force update failed (${res.reason ?? res.status}). Copy manual install command?`,
                    'Copy Install Command',
                );
                if (pick === 'Copy Install Command') {
                    await vscode.env.clipboard.writeText(info.installCommand);
                }
            }
        }),
        vscode.commands.registerCommand('wpokemon.installNativeArena', async () => {
            const url = getNativeArenaUrl();
            const health = await checkNativeArenaHealthInfo(url);
            if (health.ok && health.version === NATIVE_ARENA_EXPECTED_VERSION) {
                await syncDesktopCompanion();
                void vscode.window.showInformationMessage(`✅ Native Arena v${health.version} is active at ${url}`);
                return;
            }
            if (health.ok) {
                try { await fetch(`${url.replace(/\/+$/, '')}/shutdown`, { method: 'POST' }); } catch { /* ignore */ }
            }
            const res = await ensureNativeArenaRunning({
                nativeArenaUrl: url,
                autoStart: true,
                autoDownload: true,
                expectedVersion: NATIVE_ARENA_EXPECTED_VERSION,
                logFn: (msg) => log(msg),
            });
            if (res.status === 'started' || res.status === 'already_running') {
                await syncDesktopCompanion();
                void vscode.window.showInformationMessage(`✅ Native Arena (${res.status}) is now running and updated!`);
            } else {
                const info = getNativeArenaInstallInfo();
                const pick = await vscode.window.showWarningMessage(
                    `Could not auto-start Native Arena (${res.reason ?? res.status}). Copy manual install command?`,
                    'Copy Install Command',
                );
                if (pick === 'Copy Install Command') {
                    await vscode.env.clipboard.writeText(info.installCommand);
                }
            }
        }),

        // Listen for configuration changes
        vscode.workspace.onDidChangeConfiguration(handleConfigurationChange),
        vscode.window.onDidChangeWindowState(state => gameSession?.setFocused(state.focused)),

        // Register commands
        registerGameCommand('wpokemon.addPet', addPetCommand),
        registerGameCommand('wpokemon.removePet', removePetCommand),
        registerGameCommand('wpokemon.toggleAutoFeed', toggleAutoFeedCommand),
        registerGameCommand('wpokemon.toggleAutoFeedOff', toggleAutoFeedCommand),
        vscode.commands.registerCommand('wpokemon.buildMode', () => {
            webview.postMessage({ type: 'toggle_build_mode' });
        }),
        vscode.commands.registerCommand('wpokemon.actions', () => {
            webview.postMessage({ type: 'actions' });
        }),
        vscode.commands.registerCommand('wpokemon.openGardenTab', () => {
            void webview.openFullscreenTab();
        }),
        vscode.commands.registerCommand('wpokemon.toggleTopBar', () => {
            webview.postMessage({ type: 'toggle_topbar' });
        }),
        vscode.commands.registerCommand('wpokemon.settings', () => {
            vscode.commands.executeCommand('workbench.action.openSettings', '@ext:wpipe.wpokemon');
        }),
        registerGameCommand('wpokemon.importLegacySave', async () => {
            const legacyDir = findLegacyStorageDir(context.globalStorageUri.fsPath);
            if (!legacyDir) {
                void vscode.window.showInformationMessage('No Anasfiguigui.pokemon-pets save was found in VS Code globalStorage.');
                return;
            }
            const legacySave = path.join(legacyDir, 'save.json');
            const legacyPets = path.join(legacyDir, 'pets.json');
            const fsMod = await import('node:fs');
            const currentSavePath = saveManager.getSavePath();
            const prevState = saveManager.save;
            const prevCoins = Math.max(0, Math.floor(prevState.spriteCoins ?? 0));
            const prevRaidStars = Math.max(0, Math.floor(prevState.raidStars ?? 0));
            const prevDefenseMedals = Math.max(0, Math.floor(prevState.defenseMedals ?? 0));
            const prevArenaCharge = Math.max(0, Math.floor(prevState.arenaCharge ?? 0));
            const prevUnlocked = Array.isArray(prevState.unlockedExtendedSpecies) ? [...prevState.unlockedExtendedSpecies] : [];
            const prevGyms = Array.isArray(prevState.gyms) ? [...prevState.gyms] : [];
            const prevFence = prevState.virtualFence ? { ...prevState.virtualFence } : null;
            const prevLayoutSlots = Array.isArray(prevState.layoutSlots) ? [...prevState.layoutSlots] : [];

            if (prevCoins > 0 || prevUnlocked.length > 0 || prevGyms.length > 0) {
                const choice = await vscode.window.showWarningMessage(
                    'Import legacy Pokemon-Pets save? Your garden and Pokémon will be replaced (a backup is saved to save.pre-import.json), while your Sprite Coins and purchased Pokémon will be preserved.',
                    { modal: true },
                    'Import Legacy Garden',
                );
                if (choice !== 'Import Legacy Garden') { return; }
            }

            let backupCreated = false;
            if (fsMod.existsSync(currentSavePath)) {
                fsMod.copyFileSync(currentSavePath, path.join(context.globalStorageUri.fsPath, 'save.pre-import.json'));
                backupCreated = true;
            }
            if (fsMod.existsSync(legacySave)) {
                saveManager.cancelPendingSave();
                fsMod.mkdirSync(context.globalStorageUri.fsPath, { recursive: true });
                fsMod.copyFileSync(legacySave, currentSavePath);
                saveManager.loadGame();
            } else if (fsMod.existsSync(legacyPets)) {
                saveManager.cancelPendingSave();
                fsMod.copyFileSync(legacyPets, path.join(context.globalStorageUri.fsPath, 'pets.json'));
                if (fsMod.existsSync(currentSavePath)) {
                    fsMod.unlinkSync(currentSavePath);
                }
                saveManager.loadGame();
            }
            const s = saveManager.save;
            s.spriteCoins = Math.max(s.spriteCoins ?? 0, prevCoins);
            s.raidStars = Math.max(s.raidStars ?? 0, prevRaidStars);
            s.defenseMedals = Math.max(s.defenseMedals ?? 0, prevDefenseMedals);
            s.arenaCharge = Math.max(s.arenaCharge ?? 0, prevArenaCharge);
            s.unlockedExtendedSpecies = Array.from(new Set([...prevUnlocked, ...(s.unlockedExtendedSpecies ?? [])]));
            if ((!s.gyms || s.gyms.length === 0) && prevGyms.length > 0) { s.gyms = prevGyms; }
            if (!s.virtualFence && prevFence) { s.virtualFence = prevFence; }
            if ((!s.layoutSlots || s.layoutSlots.length === 0) && prevLayoutSlots.length > 0) { s.layoutSlots = prevLayoutSlots; }
            saveManager.saveGame();
            void context.globalState?.update('wpokemon.legacyImported', true);
            ownershipRevision++;
            arenaCharge = new ArenaChargeTracker(saveManager.save.arenaCharge);
    gymCharge = new GymChargeTracker(saveManager.save.gymCharge ?? 0);
            webview.postMessage({ type: 'reset' });
            syncAutoFeedState();
            initGame();
            ensureCalendarMonth();
            evaluateAchievements();
            const backupNote = backupCreated ? ' (Backup: save.pre-import.json)' : '';
            void vscode.window.showInformationMessage(
                `✅ Imported ${s.pets.length} Pokémon, ${s.decoration.length} decorations, ${s.plants.length} plants & ${s.money}$ from Pokemon-Pets! (Sprite Coins preserved: ${s.spriteCoins})${backupNote}`
            );
        }),
        vscode.commands.registerCommand('wpokemon.openSaveFile', () => {
            vscode.commands.executeCommand('vscode.open', vscode.Uri.file(saveManager.getSavePath()));
        }),
        registerGameCommand('wpokemon.reloadSaveFile', () => {
            // Discard pending in-memory writes - this command exists to pick
            // up external edits, so the disk is the source of truth here
            saveManager.cancelPendingSave();
            try {
                saveManager.loadGame();
            } catch (err) {
                log('Could not reload save:', err);
                void vscode.window.showErrorMessage('Could not reload the save. Your current game is still displayed and disk writes are paused. Fix the save file and try Reload save file again.');
                return;
            }
            ownershipRevision++;
            arenaCharge = new ArenaChargeTracker(saveManager.save.arenaCharge);
    gymCharge = new GymChargeTracker(saveManager.save.gymCharge ?? 0);
            webview.postMessage({ type: 'reset' });
            syncAutoFeedState();
            initGame();
            ensureCalendarMonth();
            evaluateAchievements();
            postBadgesData();
            void syncSaveBackup();
        }),
        vscode.commands.registerCommand('wpokemon.exportSave', exportSaveCommand),
        vscode.commands.registerCommand('wpokemon.exportWpkBackup', exportWpkBackupCommand),
        registerGameCommand('wpokemon.importWpkBackup', importWpkBackupCommand),
        vscode.commands.registerCommand('wpokemon.exportGardenPng', () => {
            webview.postMessage({ type: 'request_garden_snapshot' });
        }),
        registerGameCommand('wpokemon.importSave', importSaveCommand),
        vscode.commands.registerCommand('wpokemon.exportPokemon', exportPokemonCommand),
        registerGameCommand('wpokemon.importPokemon', importPokemonCommand),
        vscode.commands.registerCommand('wpokemon.showStats', showStatsCommand),
        vscode.commands.registerCommand('wpokemon.toggleDesktopCompanion', async () => {
            const cfg = vscode.workspace.getConfiguration('wpokemon');
            const next = !cfg.get<boolean>('desktopCompanion', false);
            await cfg.update('desktopCompanion', next, vscode.ConfigurationTarget.Global);
            await syncDesktopCompanion();
            vscode.window.showInformationMessage(
                next
                    ? 'Desktop Edge Companion enabled — your Leader Pokémon is now walking discreetly along the bottom edge.'
                    : 'Desktop Edge Companion disabled.',
            );
        }),
        vscode.commands.registerCommand('wpokemon.showProductivityReport', async () => {
            const cfg = vscode.workspace.getConfiguration('wpokemon');
            const trainerName = (cfg.get<string>('trainerName', '') || 'Developer').trim();
            const isoWeek = getIsoWeekKey();
            const metrics = createEmptyWeeklyMetrics(isoWeek);
            metrics.commits = Math.max(0, Math.floor(saveManager.save.telemetry?.sessionsCount ?? 0));
            const md = renderWeeklyMarkdownSummary(metrics, trainerName);
            const choice = await vscode.window.showInformationMessage(
                `wPokemon ${isoWeek} Productivity Report ready.`,
                'Copy Markdown Summary',
                'Export SVG Card',
            );
            if (choice === 'Copy Markdown Summary') {
                await vscode.env.clipboard.writeText(md);
                vscode.window.showInformationMessage('Weekly Markdown Summary copied to clipboard!');
            } else if (choice === 'Export SVG Card') {
                const svg = renderWeeklySvgCard(metrics, trainerName);
                const uri = await vscode.window.showSaveDialog({
                    defaultUri: vscode.Uri.file(`wpokemon-report-${isoWeek}.svg`),
                    filters: { 'SVG Image': ['svg'] },
                });
                if (uri) {
                    await vscode.workspace.fs.writeFile(uri, Buffer.from(svg, 'utf8'));
                    vscode.window.showInformationMessage(`Saved Productivity Card to ${path.basename(uri.fsPath)}`);
                }
            }
        }),
        vscode.commands.registerCommand('wpokemon.studyStatus', async () => {
            if (!studyManager) { return; }
            const state = studyManager.getRemoteState();
            const consent = studyManager.getConsent();
            if (consent !== 'accepted' || !state.enrolled || state.optedOut) {
                const choice = await vscode.window.showInformationMessage(
                    '🔬 Join the anonymous 1-month wPokemon productivity study? (10 active days Normal + 10 active days Control, zero source code or prompts collected).',
                    'Join Study',
                    'Cancel',
                );
                if (choice === 'Join Study') {
                    const enrolled = await studyManager.enroll(saveManager.save.pets.length > 0);
                    if (enrolled) {
                        await webview.refreshViews();
                        void vscode.window.showInformationMessage(
                            `✅ Enrolled in Cohort ${enrolled.cohort} (Phase ${enrolled.phase}: ${enrolled.studyMode}).`,
                        );
                    } else {
                        void vscode.window.showWarningMessage('Could not reach study server. Please try again later.');
                    }
                }
                return;
            }
            const statusText = state.completed
                ? `🎉 Study Completed! (${state.activeDaysPhase1} + ${state.activeDaysPhase2} active days, Cohort ${state.cohort})`
                : `🔬 Cohort ${state.cohort} · Phase ${state.phase} (${state.studyMode}) · P1: ${state.activeDaysPhase1}/${state.targetActiveDays}d · P2: ${state.activeDaysPhase2}/${state.targetActiveDays}d`;
            const action = await vscode.window.showInformationMessage(statusText, 'Sync Now', 'Opt Out');
            if (action === 'Sync Now') {
                await studyManager.flushDelta();
                await studyManager.refreshConfig();
                await webview.refreshViews();
            } else if (action === 'Opt Out') {
                await studyManager.optOut();
                await webview.refreshViews();
                void vscode.window.showInformationMessage('You have opted out of the study. Normal wPokemon mode restored.');
            }
        }),
        registerGameCommand('wpokemon.unlockExtendedPokemon', async () => {
            if (saveManager.save.pets.length >= saveManager.maxPokemon) {
                void vscode.window.showWarningMessage(
                    `Your garden is full (${saveManager.save.pets.length}/${saveManager.maxPokemon}). Increase "wpokemon.maxPokemon" in Settings or remove a Pokémon first.`,
                );
                return;
            }
            const catalog = getExtendedCatalog(context.extensionUri);
            if (catalog.length === 0) {
                void vscode.window.showWarningMessage('Extended Pokédex catalog is unavailable.');
                return;
            }
            const coins = saveManager.save.spriteCoins ?? 0;
            const unlocked = new Set(saveManager.save.unlockedExtendedSpecies ?? []);
            const picks = catalog.map(sp => {
                const isUnlocked = unlocked.has(sp.name);
                return {
                    label: `${isUnlocked ? '✅' : '🔒'} ${sp.name}`,
                    description: `${sp.rarityTier.toUpperCase()} · ${isUnlocked ? 'Unlocked' : `${sp.spriteCoinCost} Sprite Coins`} (Gen ${sp.generation})`,
                    detail: `Types: ${sp.types.join(', ')} · ${sp.forms.length} form(s)`,
                    species: sp,
                    isUnlocked,
                };
            });
            const picked = await vscode.window.showQuickPick(picks, {
                title: `Extended Pokédex — Balance: ${coins} Sprite Coins`,
                placeHolder: 'Select an extended Pokémon family to unlock or add to your garden',
                matchOnDescription: true,
                matchOnDetail: true,
            });
            if (!picked) { return; }
            await executeExtendedUnlockOrSummon(picked.species.name);
        }),
        vscode.commands.registerCommand('wpokemon.openExtendedShop', () => {
            sendExtendedCatalogSnapshot();
            webview.postMessage({ type: 'open_extended_shop' });
        }),
        vscode.commands.registerCommand('wpokemon.uninstallNativeArena', async () => {
            const nativeUrl = getNativeArenaUrl();
            if (nativeUrl) {
                await fetch(`${nativeUrl.replace(/\/+$/, '')}/shutdown`, { method: 'POST', signal: AbortSignal.timeout(800) }).catch(() => {});
            }
            const installDir = path.dirname(getNativeArenaInstallInfo().binaryPath);
            if (fs.existsSync(installDir)) {
                await fs.promises.rm(installDir, { recursive: true, force: true }).catch(() => {});
            }
            vscode.window.showInformationMessage('wPokemon Native Arena daemon stopped and binary removed.');
        }),
        vscode.commands.registerCommand('wpokemon.configureKeybindings', () =>
            vscode.commands.executeCommand('workbench.action.openGlobalKeybindings', 'wpokemon')
        ),
        registerGameCommand('wpokemon.renamePet', renamePetCommand),

        // ── Coding activity rewards ─────────────────────────────────────
        ...(typeof vscode.workspace.onDidChangeTextDocument === 'function'
            ? [vscode.workspace.onDidChangeTextDocument(e => {
                if (!canEditGame()) { return; }
                if (e.document.uri.scheme !== 'file') { return; }
                hadCodingActivityThisTick = true;
                flowTracker.recordKeystrokes(e.contentChanges.length);
            })]
            : []),
        vscode.workspace.onDidSaveTextDocument(doc => {
            if (!canEditGame()) { return; }
            // Only reward real file saves (not settings, untitled buffers, etc.)
            if (doc.uri.scheme !== 'file') { return; }
            if (doc.uri.fsPath.toLowerCase().startsWith(context.globalStorageUri.fsPath.toLowerCase() + path.sep)) { return; }
            hadCodingActivityThisTick = true;
            studyManager?.recordSave();
            const cfg = getRewardsConfig();
            const codingReward = rewardsTracker.onFileSave(
                doc.uri.toString(), saveManager.save.pets.length, cfg,
            );
            if (codingReward) {
                applyReward(codingReward);
                bumpProgress('savesRewarded');
            }
            const gateDelta = qualityGates.evaluateSavedFile(doc.uri.fsPath, doc.getText());
            if (gateDelta.cleanRefactorAchieved) {
                studyManager?.recordQualityGate({ cleanRefactors: 1 });
                chargeArenaAndMaybeDuel('wpipe_clean_refactor');
            }
            if (gateDelta.suppressionsRemoved > 0) {
                studyManager?.recordQualityGate({ suppressionsRemoved: gateDelta.suppressionsRemoved });
                chargeArenaAndMaybeDuel('wpipe_clean_refactor');
            }
            syncAmbientWeatherFromGates();
        }),
        ...(vscode.tasks?.onDidEndTaskProcess ? [vscode.tasks.onDidEndTaskProcess(e => {
            if (!canEditGame()) { return; }
            const passed = e.exitCode === 0;
            studyManager?.recordTaskResult(passed);
            const taskLabel = `${e.execution?.task?.name ?? ''} ${e.execution?.task?.source ?? ''}`.trim();
            handleGateCommandOutcome(taskLabel, '', e.exitCode);
            if (!passed) { return; }
            chargeArenaAndMaybeDuel('task');
            const reward = rewardsTracker.onTaskSuccess(saveManager.save.pets.length, getRewardsConfig());
            if (reward) {
                applyReward({ ...reward, gold: 0 });
                cloudSync?.queueActivity({ testsPassed: 1 });
                if (!isInFlowNow) {
                    webview.postMessage({ type: 'show_message', text: '✅ Task passed! (+Arena Charge)' });
                }
            }
        })] : []),
        ...(((vscode.window as unknown as {
            onDidEndTerminalShellExecution?: (cb: (e: {
                execution?: { commandLine?: { value?: string }; read?: () => AsyncIterable<string> };
                exitCode?: number;
            }) => void) => vscode.Disposable;
        }).onDidEndTerminalShellExecution)
            ? [(vscode.window as unknown as {
                onDidEndTerminalShellExecution: (cb: (e: {
                    execution?: { commandLine?: { value?: string }; read?: () => AsyncIterable<string> };
                    exitCode?: number;
                }) => void) => vscode.Disposable;
            }).onDidEndTerminalShellExecution(async e => {
                if (!canEditGame()) { return; }
                const cmd = e.execution?.commandLine?.value ?? '';
                if (!cmd) { return; }
                let outputText = '';
                if (typeof e.execution?.read === 'function') {
                    try {
                        for await (const chunk of e.execution.read()) {
                            outputText += chunk;
                            if (outputText.length > 16_384) {
                                outputText = outputText.slice(-8192);
                            }
                        }
                    } catch { /* ignore unreadable stream */ }
                }
                handleGateCommandOutcome(cmd, outputText, e.exitCode);
            })]
            : []),
        ...(vscode.languages?.onDidChangeDiagnostics ? [(() => {
            let lastErrorCount = 0;
            return vscode.languages.onDidChangeDiagnostics(() => {
                if (!canEditGame()) { return; }
                let totalErrors = 0;
                for (const [, diags] of vscode.languages.getDiagnostics()) {
                    for (const d of diags) {
                        if (d.severity === vscode.DiagnosticSeverity.Error) { totalErrors++; }
                    }
                }
                const reward = rewardsTracker.onErrorsCleared(
                    lastErrorCount, totalErrors, saveManager.save.pets.length, getRewardsConfig(),
                );
                lastErrorCount = totalErrors;
                if (reward) {
                    studyManager?.recordErrorCleared();
                    chargeArenaAndMaybeDuel('errors');
                    applyReward({ ...reward, gold: 0 });
                    cloudSync?.queueActivity({ bugFixes: 1 });
                    webview.postMessage({ type: 'show_message', text: '✨ All errors fixed! (+Arena Charge)' });
                }
            });
        })()] : []),
    );

    // Watch for git commits & pushes (non-critical - logs and continues if unavailable)
    watchGitActivity(context).catch(err => log('Git activity watcher unavailable:', err));

    // Start day/night cycle if enabled
    if (config.get<boolean>('dayNightCycle', true)) {
        startDayNightTimer();
    }

    // Start unified tick (handles stamina drain + plant growth + day/night)
    ensureUnifiedTick();
}

export async function deactivate(): Promise<void> {
    lanP2P?.stop();
    // No new changes or handoffs may occur after the final snapshot. Keep the
    // session lock until the already queued Settings Sync requests complete.
    shuttingDown = true;
    ownershipRevision++;
    gameSession?.stop();
    if (streakToastTimer !== undefined) {
        clearTimeout(streakToastTimer);
        streakToastTimer = undefined;
    }
    if (dailyReminderTimer !== undefined) {
        clearTimeout(dailyReminderTimer);
        dailyReminderTimer = undefined;
    }
    if (studyOptInTimer !== undefined) {
        clearTimeout(studyOptInTimer);
        studyOptInTimer = undefined;
    }
    stopUnifiedTick();
    const nativeUrl = getNativeArenaUrl();
    if (nativeUrl) {
        void sendNativeCompanionUpdate(nativeUrl, { enabled: false, petName: 'Pikachu', specie: 'pikachu' }).catch(() => false);
    }
    try {
        await studyManager?.flushDelta();
        if (saveManager?.flushSave()) { await syncSaveBackup(); }
    } catch (err) {
        log('Failed to flush save on deactivate:', err);
    } finally {
        if (saveManager) { saveManager.readOnly = true; }
        gameSession?.dispose();
    }
}
