import * as fs from 'node:fs';
import * as path from 'node:path';

export const LEGACY_EXTENSION_ID = 'Anasfiguigui.pokemon-pets';
export const LEGACY_STORAGE_FOLDER_LOWER = 'anasfiguigui.pokemon-pets';

export interface LegacyMigrationResult {
    migrated: boolean;
    sourceDir?: string;
    sourceFile?: string;
    error?: string;
}

/**
 * Finds the sibling VS Code globalStorage directory created by the upstream
 * Anasfiguigui.pokemon-pets extension (case-insensitive match), if it holds a save.
 */
export function findLegacyStorageDir(currentStorageDir: string): string | undefined {
    try {
        const parent = path.dirname(currentStorageDir);
        const selfBase = path.basename(currentStorageDir).toLowerCase();
        if (!fs.existsSync(parent)) { return undefined; }

        const entries = fs.readdirSync(parent, { withFileTypes: true });
        for (const entry of entries) {
            if (!entry.isDirectory()) { continue; }
            const lower = entry.name.toLowerCase();
            if (lower === selfBase || lower !== LEGACY_STORAGE_FOLDER_LOWER) { continue; }
            const candidate = path.join(parent, entry.name);
            if (fs.existsSync(path.join(candidate, 'save.json')) || fs.existsSync(path.join(candidate, 'pets.json'))) {
                return candidate;
            }
        }
    } catch {
        // Ignore inaccessible parent directories
    }
    return undefined;
}

/**
 * Automatically copies the upstream Pokemon-Pets save.json (or legacy pets.json)
 * into wPokemon's storage folder on a fresh install, leaving the original untouched.
 */
export function migrateLegacySaveIfNeeded(currentStorageDir: string): LegacyMigrationResult {
    const targetSave = path.join(currentStorageDir, 'save.json');
    const targetPets = path.join(currentStorageDir, 'pets.json');
    if (fs.existsSync(targetSave) || fs.existsSync(targetPets)) {
        return { migrated: false };
    }

    const legacyDir = findLegacyStorageDir(currentStorageDir);
    if (!legacyDir) {
        return { migrated: false };
    }

    try {
        fs.mkdirSync(currentStorageDir, { recursive: true });
        const legacySave = path.join(legacyDir, 'save.json');
        if (fs.existsSync(legacySave)) {
            fs.copyFileSync(legacySave, targetSave);
            return { migrated: true, sourceDir: legacyDir, sourceFile: legacySave };
        }
        const legacyPets = path.join(legacyDir, 'pets.json');
        if (fs.existsSync(legacyPets)) {
            fs.copyFileSync(legacyPets, targetPets);
            return { migrated: true, sourceDir: legacyDir, sourceFile: legacyPets };
        }
    } catch (err) {
        return { migrated: false, sourceDir: legacyDir, error: String(err) };
    }
    return { migrated: false };
}
