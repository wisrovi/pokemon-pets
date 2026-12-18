import * as assert from 'assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'vitest';
import { findLegacyStorageDir, migrateLegacySaveIfNeeded } from '../legacy-migration';
import { SaveManager } from '../save-manager';

describe('Upstream Anasfiguigui.pokemon-pets automatic migration', () => {
    /**
     * Validates that migrateLegacySaveIfNeeded copies save.json (preserving money, pets,
     * decorations, and plants) from a sibling anasfiguigui.pokemon-pets globalStorage folder
     * on a fresh install without modifying the original legacy file.
     */
    it('migrates save.json from sibling anasfiguigui.pokemon-pets folder on fresh install', () => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wp-mig-'));
        try {
            const legacyDir = path.join(root, 'anasfiguigui.pokemon-pets');
            const targetDir = path.join(root, 'wpipe.wpokemon');
            fs.mkdirSync(legacyDir, { recursive: true });

            const upstreamSave = {
                version: 1,
                money: 4250,
                pets: [{ specie: 'pikachu', name: 'Sparky', color: 'generation 1' }],
                decoration: [{ x: 40, y: 80, category: 'plants', name: 'bush' }],
                plants: [],
                inventory: {},
            };
            fs.writeFileSync(path.join(legacyDir, 'save.json'), JSON.stringify(upstreamSave), 'utf8');

            assert.strictEqual(findLegacyStorageDir(targetDir), legacyDir);
            const res = migrateLegacySaveIfNeeded(targetDir);
            assert.strictEqual(res.migrated, true);
            assert.ok(fs.existsSync(path.join(targetDir, 'save.json')));
            assert.ok(fs.existsSync(path.join(legacyDir, 'save.json')), 'original legacy save must stay intact');

            const mgr = new SaveManager(targetDir);
            mgr.loadGame();
            assert.strictEqual(mgr.save.money, 4250);
            assert.strictEqual(mgr.save.pets.length, 1);
            assert.strictEqual(mgr.save.pets[0].name, 'Sparky');
            assert.strictEqual(mgr.save.decoration.length, 1);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    /**
     * Validates that migrateLegacySaveIfNeeded never overwrites an existing wPokemon save.json.
     */
    it('does not overwrite an existing wPokemon save.json', () => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wp-mig-keep-'));
        try {
            const legacyDir = path.join(root, 'anasfiguigui.pokemon-pets');
            const targetDir = path.join(root, 'wpipe.wpokemon');
            fs.mkdirSync(legacyDir, { recursive: true });
            fs.mkdirSync(targetDir, { recursive: true });

            fs.writeFileSync(path.join(legacyDir, 'save.json'), JSON.stringify({ version: 1, money: 9999, pets: [] }), 'utf8');
            fs.writeFileSync(path.join(targetDir, 'save.json'), JSON.stringify({ version: 1, money: 123, pets: [] }), 'utf8');

            const res = migrateLegacySaveIfNeeded(targetDir);
            assert.strictEqual(res.migrated, false);
            const current = JSON.parse(fs.readFileSync(path.join(targetDir, 'save.json'), 'utf8'));
            assert.strictEqual(current.money, 123);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });
});
