import * as crypto from 'crypto';
import { Save } from './models';

export const WPK_FORMAT = 'WPK2';
export const WPK_VERSION = 2;
const KEY_BYTES = 32;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const MAX_IMPORTED_BACKUP_IDS = 100;

export interface WpkWalletSnapshot {
    spriteCoins: number;
    unlockedExtendedSpecies: string[];
    raidStars: number;
    defenseMedals: number;
    prismaticBalls?: number;
}

export interface WpkVaultEnvelope {
    format: typeof WPK_FORMAT;
    version: typeof WPK_VERSION;
    backupId: string;
    trainerId: string;
    timestamp: string;
    salt: string;
    iv: string;
    authTag: string;
    ciphertext: string;
}

export interface WpkDecryptedPayload {
    save: Save;
    wallet: WpkWalletSnapshot;
    trainerId: string;
    backupId: string;
    timestamp: string;
}

function deriveKey(trainerId: string, salt: Buffer, passphrase?: string): Buffer {
    const secret = `${trainerId}::${passphrase && passphrase.trim() ? passphrase.trim() : 'wpokemon-vault-v2'}`;
    return crypto.scryptSync(secret, salt, KEY_BYTES);
}

function buildAad(trainerId: string, backupId: string, timestamp: string): Buffer {
    return Buffer.from(`${WPK_FORMAT}|${trainerId}|${backupId}|${timestamp}`, 'utf8');
}

/**
 * Encrypts a full Save + Wallet snapshot into an authenticated AES-256-GCM `.wpk` backup.
 */
export function encryptWpkBackup(params: {
    save: Save;
    wallet: WpkWalletSnapshot;
    trainerId: string;
    passphrase?: string;
    backupId?: string;
    timestamp?: string;
}): string {
    const trainerId = (params.trainerId || 'local-trainer').trim();
    const backupId = params.backupId || crypto.randomUUID();
    const timestamp = params.timestamp || new Date().toISOString();
    const salt = crypto.randomBytes(SALT_BYTES);
    const iv = crypto.randomBytes(IV_BYTES);
    const key = deriveKey(trainerId, salt, params.passphrase);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv, { authTagLength: AUTH_TAG_BYTES });
    cipher.setAAD(buildAad(trainerId, backupId, timestamp));

    const innerPayload = JSON.stringify({
        save: params.save,
        wallet: params.wallet,
        trainerId,
        backupId,
        timestamp,
    });

    const encrypted = Buffer.concat([cipher.update(innerPayload, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    const envelope: WpkVaultEnvelope = {
        format: WPK_FORMAT,
        version: WPK_VERSION,
        backupId,
        trainerId,
        timestamp,
        salt: salt.toString('base64'),
        iv: iv.toString('base64'),
        authTag: authTag.toString('base64'),
        ciphertext: encrypted.toString('base64'),
    };
    return JSON.stringify(envelope, null, 2);
}

/**
 * Decrypts and authenticates a `.wpk` backup, rejecting any tampered payload or replayed backupId.
 */
export function decryptWpkBackup(
    raw: string,
    options?: {
        expectedTrainerId?: string;
        passphrase?: string;
        importedBackupIds?: string[];
    },
): WpkDecryptedPayload {
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        throw new Error('Invalid .wpk backup: malformed container.');
    }

    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('Invalid .wpk backup: invalid container.');
    }
    const env = parsed as Partial<WpkVaultEnvelope>;
    if (env.format !== WPK_FORMAT || env.version !== WPK_VERSION) {
        throw new Error('Invalid .wpk backup: unsupported format or version.');
    }
    if (typeof env.backupId !== 'string' || !env.backupId
        || typeof env.trainerId !== 'string' || !env.trainerId
        || typeof env.timestamp !== 'string' || !env.timestamp
        || typeof env.salt !== 'string'
        || typeof env.iv !== 'string'
        || typeof env.authTag !== 'string'
        || typeof env.ciphertext !== 'string') {
        throw new Error('Invalid .wpk backup: missing cryptographic fields.');
    }

    if (options?.importedBackupIds?.includes(env.backupId)) {
        throw new Error('Backup already imported (anti-replay check failed).');
    }

    if (options?.expectedTrainerId && !options.passphrase && env.trainerId !== options.expectedTrainerId) {
        throw new Error('Backup belongs to a different trainerId. Provide the export passphrase to import.');
    }

    const salt = Buffer.from(env.salt, 'base64');
    const iv = Buffer.from(env.iv, 'base64');
    const authTag = Buffer.from(env.authTag, 'base64');
    const ciphertext = Buffer.from(env.ciphertext, 'base64');

    if (salt.length !== SALT_BYTES || iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES) {
        throw new Error('Invalid .wpk backup: corrupted cryptographic header.');
    }

    const key = deriveKey(env.trainerId, salt, options?.passphrase);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: AUTH_TAG_BYTES });
    decipher.setAAD(buildAad(env.trainerId, env.backupId, env.timestamp));
    decipher.setAuthTag(authTag);

    let plaintext: string;
    try {
        plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    } catch {
        throw new Error('Backup authentication failed: file was tampered or wrong passphrase.');
    }

    const inner = JSON.parse(plaintext) as Partial<WpkDecryptedPayload>;
    if (!inner.save || !inner.wallet || inner.backupId !== env.backupId || inner.trainerId !== env.trainerId) {
        throw new Error('Invalid .wpk backup: inner payload mismatch.');
    }
    return inner as WpkDecryptedPayload;
}

/**
 * Appends a backupId to the bounded anti-replay history list.
 */
export function recordImportedBackupId(existing: string[] | undefined, backupId: string): string[] {
    const list = Array.isArray(existing) ? existing.filter((id) => typeof id === 'string' && id.length > 0) : [];
    if (!list.includes(backupId)) {
        list.push(backupId);
    }
    return list.slice(-MAX_IMPORTED_BACKUP_IDS);
}
