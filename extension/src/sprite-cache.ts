import * as fs from 'node:fs';
import * as https from 'node:https';
import * as path from 'node:path';

export const PMD_SPRITE_BASE_URL = 'https://raw.githubusercontent.com/PMDCollab/SpriteCollab/master/sprite';

function downloadHttpsBytes(url: string, timeoutMs = 8000, maxRedirects = 5): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        const req = https.get(url, { timeout: timeoutMs, headers: { 'User-Agent': 'wpokemon-sprite-cache/1.0' } }, res => {
            if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume();
                if (maxRedirects <= 0) {
                    reject(new Error('Too many redirects'));
                    return;
                }
                try {
                    const nextUrl = new URL(res.headers.location, url).toString();
                    downloadHttpsBytes(nextUrl, timeoutMs, maxRedirects - 1).then(resolve, reject);
                } catch (err) {
                    reject(err);
                }
                return;
            }
            if (res.statusCode !== 200) {
                res.resume();
                reject(new Error(`HTTP ${res.statusCode ?? 500}`));
                return;
            }
            const chunks: Buffer[] = [];
            res.on('data', c => chunks.push(Buffer.from(c)));
            res.on('end', () => resolve(Buffer.concat(chunks)));
        });
        req.on('error', reject);
        req.on('timeout', () => req.destroy(new Error('Sprite download timeout')));
    });
}

/**
 * Lazily downloads and caches extended PMDCollab Walk-Anim sprites into
 * `<globalStorage>/sprites/<spriteKey>.png` so the VSIX stays lightweight
 * and cached sprites work offline forever.
 */
export class SpriteCache {
    public readonly cacheDir: string;
    public readonly maxCachedSprites: number;
    private readonly inFlight = new Map<string, Promise<string | null>>();

    constructor(globalStorageFsPath: string, maxCachedSprites = 80) {
        this.cacheDir = path.join(globalStorageFsPath, 'sprites');
        this.maxCachedSprites = Math.max(1, Math.floor(maxCachedSprites));
    }

    public getCachedPath(spriteKey: string): string {
        const safe = spriteKey.replace(/[^a-zA-Z0-9_-]/g, '');
        return path.join(this.cacheDir, `${safe}.png`);
    }

    public hasCachedSprite(spriteKey: string): boolean {
        const safe = spriteKey.replace(/[^a-zA-Z0-9_-]/g, '');
        if (!safe) { return false; }
        return fs.existsSync(this.getCachedPath(safe));
    }

    public listCachedSprites(): string[] {
        if (!fs.existsSync(this.cacheDir)) { return []; }
        return fs.readdirSync(this.cacheDir)
            .filter(f => f.endsWith('.png') && f.length > 4)
            .map(f => f.slice(0, -4));
    }

    public async ensureSpriteCached(
        spriteKey: string,
        pmdId: string,
        fetcher: (url: string) => Promise<Buffer> = downloadHttpsBytes,
    ): Promise<string | null> {
        const safe = spriteKey.replace(/[^a-zA-Z0-9_-]/g, '');
        const cleanPmdId = pmdId.trim();
        if (!safe || !cleanPmdId) { return null; }

        const dest = this.getCachedPath(safe);
        if (fs.existsSync(dest)) {
            try {
                const now = new Date();
                fs.utimesSync(dest, now, now);
            } catch { /* ignore touch error */ }
            return dest;
        }

        const existing = this.inFlight.get(safe);
        if (existing) { return existing; }

        const task = (async (): Promise<string | null> => {
            const tmp = `${dest}.${process.pid}.${Date.now()}.tmp`;
            try {
                fs.mkdirSync(this.cacheDir, { recursive: true });
                const url = `${PMD_SPRITE_BASE_URL}/${encodeURIComponent(cleanPmdId)}/Walk-Anim.png`;
                const bytes = await fetcher(url);
                if (bytes.length < 64) { return null; }
                fs.writeFileSync(tmp, bytes);
                fs.renameSync(tmp, dest);
                this.evictOldestIfNeeded(dest);
                return dest;
            } catch {
                try { fs.unlinkSync(tmp); } catch { /* ignore cleanup error */ }
                return null;
            } finally {
                this.inFlight.delete(safe);
            }
        })();

        this.inFlight.set(safe, task);
        return task;
    }

    private evictOldestIfNeeded(keepPath: string): void {
        try {
            if (!fs.existsSync(this.cacheDir)) { return; }
            const files = fs.readdirSync(this.cacheDir)
                .filter(f => f.endsWith('.png') && f.length > 4)
                .map(f => {
                    const full = path.join(this.cacheDir, f);
                    return { full, mtimeMs: fs.statSync(full).mtimeMs };
                })
                .filter(entry => entry.full !== keepPath);
            const total = files.length + (fs.existsSync(keepPath) ? 1 : 0);
            if (total <= this.maxCachedSprites) { return; }
            files.sort((a, b) => a.mtimeMs - b.mtimeMs);
            const toRemove = total - this.maxCachedSprites;
            for (let i = 0; i < toRemove && i < files.length; i++) {
                try { fs.unlinkSync(files[i].full); } catch { /* ignore */ }
            }
        } catch {
            // Ignore eviction errors
        }
    }
}
