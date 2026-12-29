import { describe, it, expect } from 'vitest';
import { Save } from '../models';
import { encryptWpkBackup, decryptWpkBackup, recordImportedBackupId } from '../wpk-vault';

describe('wpk-vault (AES-256-GCM encrypted backup)', () => {
    function makeSampleSave(): Save {
        const save = new Save();
        save.money = 12500;
        save.spriteCoins = 42;
        save.raidStars = 7;
        save.defenseMedals = 5;
        save.unlockedExtendedSpecies = ['lucario', 'gengar'];
        return save;
    }

    it('encrypts and decrypts a full Save + Wallet roundtrip preserving currencies', () => {
        const save = makeSampleSave();
        const raw = encryptWpkBackup({
            save,
            wallet: {
                spriteCoins: 42,
                unlockedExtendedSpecies: ['lucario', 'gengar'],
                raidStars: 7,
                defenseMedals: 5,
                prismaticBalls: 2,
            },
            trainerId: 'trainer-alice',
        });

        // Raw encrypted container must not leak plaintext currency keys
        expect(raw).not.toContain('12500');
        expect(raw).not.toContain('lucario');

        const restored = decryptWpkBackup(raw, { expectedTrainerId: 'trainer-alice' });
        expect(restored.save.money).toBe(12500);
        expect(restored.wallet.spriteCoins).toBe(42);
        expect(restored.wallet.unlockedExtendedSpecies).toEqual(['lucario', 'gengar']);
        expect(restored.wallet.prismaticBalls).toBe(2);
    });

    it('rejects any single-byte tampering in ciphertext or authTag', () => {
        const save = makeSampleSave();
        const raw = encryptWpkBackup({
            save,
            wallet: { spriteCoins: 42, unlockedExtendedSpecies: [], raidStars: 7, defenseMedals: 5 },
            trainerId: 'trainer-alice',
        });
        const env = JSON.parse(raw);
        const bytes = Buffer.from(env.ciphertext, 'base64');
        bytes[0] = bytes[0] ^ 0xff;
        env.ciphertext = bytes.toString('base64');

        expect(() => decryptWpkBackup(JSON.stringify(env), { expectedTrainerId: 'trainer-alice' }))
            .toThrow(/authentication failed/i);
    });

    it('rejects replayed backupId via anti-replay history', () => {
        const save = makeSampleSave();
        const raw = encryptWpkBackup({
            save,
            wallet: { spriteCoins: 10, unlockedExtendedSpecies: [], raidStars: 0, defenseMedals: 0 },
            trainerId: 'trainer-bob',
            backupId: 'backup-123',
        });
        const imported = recordImportedBackupId([], 'backup-123');
        expect(() => decryptWpkBackup(raw, {
            expectedTrainerId: 'trainer-bob',
            importedBackupIds: imported,
        })).toThrow(/anti-replay/i);
    });

    it('supports cross-machine import when passphrase matches', () => {
        const save = makeSampleSave();
        const raw = encryptWpkBackup({
            save,
            wallet: { spriteCoins: 99, unlockedExtendedSpecies: ['mewtwo'], raidStars: 3, defenseMedals: 1 },
            trainerId: 'trainer-machine-a',
            passphrase: 'my-secret-passphrase',
        });

        const restored = decryptWpkBackup(raw, {
            expectedTrainerId: 'trainer-machine-b',
            passphrase: 'my-secret-passphrase',
        });
        expect(restored.wallet.spriteCoins).toBe(99);
        expect(() => decryptWpkBackup(raw, {
            expectedTrainerId: 'trainer-machine-b',
            passphrase: 'wrong-passphrase',
        })).toThrow(/authentication failed/i);
    });
});
