import * as assert from 'assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'vitest';
import { computeGymDefenderPower, getGymUpgradeCost, simulateGymChallenge } from '../gym';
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
});
