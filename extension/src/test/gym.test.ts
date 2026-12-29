import * as assert from 'assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'vitest';
import { GymChargeTracker, GYM_CHARGE_RATE, GYM_CHARGE_THRESHOLD } from '../arena-charge';
import { computeGymDefenderPower, computeGymGoldLoot, getGymUpgradeCost, simulateGymChallenge, simulateGymPvpBattle } from '../gym';
import { LanP2PService } from '../lan-p2p';
import { Pet, PokemonGym, SAVE_VERSION } from '../models';
import { SaveManager } from '../save-manager';

function makePet(name: string, xp = 100): Pet {
    return {
        name,
        specie: 'pikachu',
        color: 'default',
        xp,
        friendship: 50,
    };
}

function makeGym(overrides: Partial<PokemonGym> = {}): PokemonGym {
    return {
        id: 'gym_1',
        x: 100,
        y: 60,
        name: 'Test Gym',
        level: 1,
        assignedPets: ['Sparky'],
        prestige: 0,
        wins: 0,
        medals: 0,
        ...overrides,
    };
}

describe('gym', () => {
    it('returns zero defender power when no pets are assigned', () => {
        const gym = makeGym({ assignedPets: [] });
        assert.strictEqual(computeGymDefenderPower(gym, [makePet('Sparky')]), 0);
    });

    it('scales defender power with assigned pets and gym level', () => {
        const pets = [makePet('Sparky', 120), makePet('Blaze', 120)];
        const lv1 = computeGymDefenderPower(makeGym({ level: 1, assignedPets: ['Sparky'] }), pets);
        const lv2 = computeGymDefenderPower(makeGym({ level: 2, assignedPets: ['Sparky'] }), pets);
        const twoPets = computeGymDefenderPower(makeGym({ level: 1, assignedPets: ['Sparky', 'Blaze'] }), pets);
        assert.ok(lv1 > 0);
        assert.ok(lv2 > lv1);
        assert.ok(twoPets > lv1);
    });

    it('awards gold, xp, prestige and a medal every 3rd win', () => {
        const pets = [makePet('Sparky', 200)];
        const gym = makeGym({ level: 2, wins: 2, assignedPets: ['Sparky'] });
        // rng = 0.0 -> low difficultyFactor -> guaranteed defender win
        const result = simulateGymChallenge(gym, pets, () => 0.0);
        assert.strictEqual(result.won, true);
        assert.strictEqual(result.medalEarned, true);
        assert.strictEqual(result.goldReward, 25 * 2 + 50);
        assert.strictEqual(result.xpPerDefender, 24);
        assert.strictEqual(result.prestigeDelta, 10);
    });

    it('computes upgrade costs cleanly across levels', () => {
        assert.strictEqual(getGymUpgradeCost(1), 400);
        assert.strictEqual(getGymUpgradeCost(2), 800);
        assert.strictEqual(getGymUpgradeCost(3), 0);
    });

    it('validates and clamps gym fields in SaveManager', () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemon-gym-test-'));
        const savePath = path.join(dir, 'save.json');
        fs.writeFileSync(savePath, JSON.stringify({
            version: SAVE_VERSION,
            money: 1000,
            pets: [makePet('Sparky')],
            gyms: [
                {
                    id: 'gym_1',
                    x: 80,
                    y: 70,
                    name: 'Arena',
                    level: 99,
                    assignedPets: ['Sparky', 'Sparky', 'A', 'B', 'C'],
                    prestige: -5,
                    wins: -2,
                    medals: -1,
                },
                { bad: true },
            ],
        }));
        const manager = new SaveManager(dir);
        manager.loadGame();
        assert.strictEqual(manager.save.gyms.length, 1);
        assert.strictEqual(manager.save.gyms[0].level, 3);
        assert.deepStrictEqual(manager.save.gyms[0].assignedPets, ['Sparky', 'A', 'B']);
        assert.strictEqual(manager.save.gyms[0].prestige, 0);
        assert.strictEqual(manager.save.gyms[0].wins, 0);
        assert.strictEqual(manager.save.gyms[0].medals, 0);
        manager.cancelPendingSave();
        fs.rmSync(dir, { recursive: true, force: true });
    });

    /**
     * Validates that GymChargeTracker fills at 0.2x (5x slower than Arena),
     * requires an armed gym, and resets cleanly upon consume().
     */
    it('tracks 5x slower gym battery charge and consumes only when full', () => {
        const tracker = new GymChargeTracker(0);
        assert.strictEqual(tracker.addFromArenaDelta(25, false), 0);
        assert.strictEqual(tracker.getCharge(), 0);

        const added = tracker.addFromArenaDelta(25, true);
        assert.strictEqual(added, 25 * GYM_CHARGE_RATE);
        assert.strictEqual(tracker.isReady(), false);
        assert.strictEqual(tracker.consume(), false);

        tracker.addFromArenaDelta(500, true);
        assert.strictEqual(tracker.getCharge(), GYM_CHARGE_THRESHOLD);
        assert.strictEqual(tracker.getPercent(), 100);
        assert.strictEqual(tracker.isReady(), true);
        assert.strictEqual(tracker.consume(), true);
        assert.strictEqual(tracker.getCharge(), 0);
    });

    /**
     * Validates safe gold loot calculation (10% clamped to [50, 250], capped
     * at the loser's actual gold when < 50G, and 0 when loser has 0G).
     */
    it('computes safe gold loot without negative balances', () => {
        assert.strictEqual(computeGymGoldLoot(0), 0);
        assert.strictEqual(computeGymGoldLoot(30), 30);
        assert.strictEqual(computeGymGoldLoot(400), 50);
        assert.strictEqual(computeGymGoldLoot(1500), 150);
        assert.strictEqual(computeGymGoldLoot(10000), 250);
    });

    /**
     * Validates 3v3 relay Gym PvP combat, 2x Sprite Coins reward, and
     * consolation XP for the losing team.
     */
    it('simulates 3v3 relay Gym PvP with 2x Sprite Coins and gold loot', () => {
        const res = simulateGymPvpBattle({
            battleId: 'gym_test_1',
            challengerOwner: 'William',
            defenderOwner: 'Raul',
            challengerGymName: 'Gym William',
            defenderGymName: 'Gym Raul',
            challengerGymLevel: 2,
            defenderGymLevel: 3,
            challengerTeam: [
                { name: 'Mewtwo', specie: 'mewtwo', level: 50, power: 180 },
                { name: 'Zapdos', specie: 'zapdos', level: 45, power: 160 },
                { name: 'Charmander', specie: 'charmander', level: 30, power: 110 },
            ],
            defenderTeam: [
                { name: 'Pikachu', specie: 'pikachu', level: 10, power: 55 },
                { name: 'Eevee', specie: 'eevee', level: 10, power: 50 },
                { name: 'Squirtle', specie: 'squirtle', level: 10, power: 55 },
            ],
            challengerGold: 1000,
            defenderGold: 1200,
        });

        assert.strictEqual(res.winnerSide, 'challenger');
        assert.strictEqual(res.rounds.length, 3);
        assert.strictEqual(res.winnerSpriteCoins, 6); // 2x Lv.3
        assert.strictEqual(res.goldLoot, 120); // 10% of 1200
        assert.strictEqual(res.loserXpPerDefender, 5);
    });

    /**
     * Validates LAN P2P /gym-challenge handshake between two local instances,
     * including BUSY/rejection when not auto-accepting and success when ready.
     */
    it('exchanges Gym PvP challenges over LAN P2P HTTP', async () => {
        let autoAccept = false;
        const defender = new LanP2PService(
            () => ({
                teamCode: 'TEAM1',
                trainerId: 't_def',
                displayName: 'Raul',
                raider: null,
                gymStatus: {
                    ready: true,
                    waiting: false,
                    autoAccept,
                    busy: false,
                    gymName: 'Gym Raul',
                    gymLevel: 2,
                    defenderCount: 1,
                },
            }),
            async () => ({ raidId: 'x', defenderWon: true, defenderName: 'A', defenderSpecie: 'pikachu', summary: 'ok' }),
            () => {},
            async (req) => {
                if (!autoAccept) { return { accepted: false, reason: 'Manual only' }; }
                const result = simulateGymPvpBattle({
                    battleId: req.battleId,
                    challengerOwner: req.challengerName,
                    defenderOwner: 'Raul',
                    challengerGymName: req.challengerGymName,
                    defenderGymName: 'Gym Raul',
                    challengerGymLevel: req.challengerGymLevel,
                    defenderGymLevel: 2,
                    challengerTeam: req.challengerTeam,
                    defenderTeam: [{ name: 'Pikachu', specie: 'pikachu', level: 10, power: 60 }],
                    challengerGold: req.challengerGold,
                    defenderGold: 600,
                });
                return { accepted: true, result };
            },
        );
        const challenger = new LanP2PService(
            () => ({
                teamCode: 'TEAM1',
                trainerId: 't_atk',
                displayName: 'William',
                raider: null,
            }),
            async () => ({ raidId: 'y', defenderWon: true, defenderName: 'B', defenderSpecie: 'eevee', summary: 'ok' }),
            () => {},
        );

        const defPort = await defender.start(false);
        await challenger.start(false);
        try {
            challenger.registerManualPeer({
                instanceId: defender.instanceId,
                trainerId: 't_def',
                displayName: 'Raul',
                teamCode: 'TEAM1',
                host: '127.0.0.1',
                port: defPort,
                gymStatus: {
                    ready: true,
                    waiting: false,
                    autoAccept: false,
                    busy: false,
                    gymName: 'Gym Raul',
                    gymLevel: 2,
                    defenderCount: 1,
                },
            });
            const denied = await challenger.sendGymChallengeToPeer({
                battleId: 'gym_lan_1',
                challengerGymName: 'Gym William',
                challengerGymLevel: 1,
                challengerTeam: [{ name: 'Charmander', specie: 'charmander', level: 20, power: 90 }],
                challengerGold: 500,
            });
            assert.strictEqual(denied.ok, false);

            autoAccept = true;
            challenger.registerManualPeer({
                instanceId: defender.instanceId,
                trainerId: 't_def',
                displayName: 'Raul',
                teamCode: 'TEAM1',
                host: '127.0.0.1',
                port: defPort,
                gymStatus: {
                    ready: true,
                    waiting: false,
                    autoAccept: true,
                    busy: false,
                    gymName: 'Gym Raul',
                    gymLevel: 2,
                    defenderCount: 1,
                },
            });
            const accepted = await challenger.sendGymChallengeToPeer({
                battleId: 'gym_lan_2',
                challengerGymName: 'Gym William',
                challengerGymLevel: 1,
                challengerTeam: [{ name: 'Charmander', specie: 'charmander', level: 20, power: 90 }],
                challengerGold: 500,
            });
            assert.strictEqual(accepted.ok, true);
            assert.strictEqual(accepted.response?.accepted, true);
            assert.ok(accepted.response?.result);
        } finally {
            await defender.stop();
            await challenger.stop();
        }
    });
});
