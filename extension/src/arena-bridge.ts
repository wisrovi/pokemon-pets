import * as childProcess from 'node:child_process';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as https from 'node:https';
import * as os from 'node:os';
import * as path from 'node:path';

export const NATIVE_ARENA_EXPECTED_VERSION = '2.2.0';

let cachedCloudflareArenaVersion: { version?: string; fetchedAt: number } = { fetchedAt: 0 };

/**
 * Fetches the latest published Native Arena binary version from Cloudflare Worker `/health`
 * with a 10-minute in-memory cache so the Smart LED can detect updates immediately.
 */
export async function fetchCloudflareArenaVersion(
    workerBaseUrl = 'https://wpokemon-team-worker.wisrovi-rodriguez.workers.dev',
    timeoutMs = 1500,
): Promise<string | undefined> {
    const now = Date.now();
    if (cachedCloudflareArenaVersion.fetchedAt > 0 && now - cachedCloudflareArenaVersion.fetchedAt < 10 * 60_000) {
        return cachedCloudflareArenaVersion.version;
    }
    try {
        const res = await fetch(`${workerBaseUrl.replace(/\/+$/, '')}/health`, {
            signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) { return cachedCloudflareArenaVersion.version; }
        const data = await res.json() as { arenaVersion?: string };
        const ver = typeof data?.arenaVersion === 'string' && data.arenaVersion ? data.arenaVersion : undefined;
        cachedCloudflareArenaVersion = { version: ver, fetchedAt: now };
        return ver;
    } catch {
        return cachedCloudflareArenaVersion.version;
    }
}

export interface NativeArenaInstallInfo {
    binaryName: string;
    installDir: string;
    binaryPath: string;
    downloadUrl: string;
    installCommand: string;
}

export interface NativeArenaHealthInfo {
    ok: boolean;
    version?: string;
    companionAlive?: boolean;
    lastOverlayError?: string;
}

/**
 * Checks whether the optional native Arena overlay binary is running at `baseUrl/health`
 * and returns its reported version and overlay diagnostics if available.
 */
export function checkNativeArenaHealthInfo(baseUrl: string, timeoutMs = 220): Promise<NativeArenaHealthInfo> {
    if (!baseUrl || !baseUrl.trim()) { return Promise.resolve({ ok: false }); }
    return new Promise(resolve => {
        try {
            const url = new URL('/health', baseUrl.trim());
            const client = url.protocol === 'https:' ? https : http;
            const req = client.get(url, { timeout: timeoutMs }, res => {
                const chunks: Buffer[] = [];
                res.on('data', c => chunks.push(Buffer.from(c)));
                res.on('end', () => {
                    if (res.statusCode !== 200) {
                        resolve({ ok: false });
                        return;
                    }
                    try {
                        const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
                            ok?: boolean;
                            version?: string;
                            companionAlive?: boolean;
                            lastOverlayError?: string;
                        };
                        resolve({
                            ok: body.ok !== false,
                            version: typeof body.version === 'string' ? body.version : undefined,
                            companionAlive: typeof body.companionAlive === 'boolean' ? body.companionAlive : undefined,
                            lastOverlayError: typeof body.lastOverlayError === 'string' && body.lastOverlayError ? body.lastOverlayError : undefined,
                        });
                    } catch {
                        resolve({ ok: true });
                    }
                });
            });
            req.on('error', () => resolve({ ok: false }));
            req.on('timeout', () => { req.destroy(); resolve({ ok: false }); });
        } catch {
            resolve({ ok: false });
        }
    });
}

/**
 * Checks whether the optional native Arena overlay binary is running at `baseUrl/health`.
 */
export async function checkNativeArenaHealth(baseUrl: string, timeoutMs = 220): Promise<boolean> {
    const info = await checkNativeArenaHealthInfo(baseUrl, timeoutMs);
    return info.ok;
}

/**
 * Requests a graceful shutdown of an idle Native Arena daemon (`POST /shutdown`)
 * so an outdated binary can be safely upgraded without interrupting an active duel.
 */
export function requestNativeArenaShutdown(baseUrl: string, timeoutMs = 500): Promise<boolean> {
    if (!baseUrl || !baseUrl.trim()) { return Promise.resolve(false); }
    return new Promise(resolve => {
        try {
            const url = new URL('/shutdown', baseUrl.trim());
            const client = url.protocol === 'https:' ? https : http;
            const req = client.request(
                url,
                { method: 'POST', timeout: timeoutMs, headers: { 'Content-Length': 0 } },
                res => {
                    res.resume();
                    resolve((res.statusCode ?? 500) >= 200 && (res.statusCode ?? 500) < 300);
                },
            );
            req.on('error', () => resolve(false));
            req.on('timeout', () => { req.destroy(); resolve(false); });
            req.end();
        } catch {
            resolve(false);
        }
    });
}

/**
 * Sends POST /duel/hide to the Native Arena binary without relying on global fetch.
 */
export function hideNativeArena(baseUrl: string, timeoutMs = 500): Promise<boolean> {
    if (!baseUrl || !baseUrl.trim()) { return Promise.resolve(false); }
    return new Promise(resolve => {
        try {
            const url = new URL('/duel/hide', baseUrl.trim());
            const client = url.protocol === 'https:' ? https : http;
            const req = client.request(
                url,
                { method: 'POST', timeout: timeoutMs, headers: { 'Content-Length': 0 } },
                res => {
                    res.resume();
                    resolve((res.statusCode ?? 500) >= 200 && (res.statusCode ?? 500) < 300);
                },
            );
            req.on('error', () => resolve(false));
            req.on('timeout', () => { req.destroy(); resolve(false); });
            req.end();
        } catch {
            resolve(false);
        }
    });
}

/**
 * Dispatches a duel payload to the native Arena overlay binary (`POST /duel/start`).
 */
export function dispatchDuelToNativeArena(baseUrl: string, payload: unknown, timeoutMs = 800): Promise<boolean> {
    if (!baseUrl || !baseUrl.trim()) { return Promise.resolve(false); }
    return new Promise(resolve => {
        try {
            const url = new URL('/duel/start', baseUrl.trim());
            const body = JSON.stringify(payload);
            const client = url.protocol === 'https:' ? https : http;
            const req = client.request(
                url,
                {
                    method: 'POST',
                    timeout: timeoutMs,
                    headers: {
                        'Content-Type': 'application/json',
                        'Content-Length': Buffer.byteLength(body),
                    },
                },
                res => {
                    res.resume();
                    resolve((res.statusCode ?? 500) >= 200 && (res.statusCode ?? 500) < 300);
                },
            );
            req.on('error', () => resolve(false));
            req.on('timeout', () => { req.destroy(); resolve(false); });
            req.write(body);
            req.end();
        } catch {
            resolve(false);
        }
    });
}

/**
 * Routes a duel: if the native Arena binary is active, runs it there (leaving a flag in the farm);
 * otherwise runs the duel directly inside the sidebar farm canvas.
 */
export async function routeDuel(opts: {
    nativeArenaUrl: string;
    payload: unknown;
    postToFarm: (msg: unknown) => void;
}): Promise<'native' | 'farm'> {
    const alive = await checkNativeArenaHealth(opts.nativeArenaUrl);
    if (alive) {
        const sent = await dispatchDuelToNativeArena(opts.nativeArenaUrl, opts.payload);
        if (sent) { return 'native'; }
    }
    opts.postToFarm(opts.payload);
    return 'farm';
}

/**
 * Builds platform-specific Cloudflare R2/Pages download URL and shell install command.
 */
export function getNativeArenaInstallInfo(
    platform: NodeJS.Platform = process.platform,
    baseUrl = 'https://wpokemon-team-worker.wisrovi-rodriguez.workers.dev/arena/download',
    homeDir = os.homedir(),
): NativeArenaInstallInfo {
    const isWin = platform === 'win32';
    const binaryName = isWin ? 'wpokemon-arena-win-x64.exe' : 'wpokemon-arena-linux-x64';
    const targetFile = isWin ? 'wpokemon-arena.exe' : 'wpokemon-arena';
    const installDir = path.join(homeDir, '.wpokemon', 'bin');
    const binaryPath = path.join(installDir, targetFile);
    const downloadUrl = `${baseUrl.replace(/\/$/, '')}/${binaryName}`;
    const installCommand = isWin
        ? `mkdir "${installDir}" -Force; Invoke-WebRequest "${downloadUrl}" -OutFile "${binaryPath}"; Start-Process "${binaryPath}"`
        : `mkdir -p "${installDir}" && curl -fsSL "${downloadUrl}" -o "${binaryPath}" && chmod +x "${binaryPath}" && "${binaryPath}" &`;

    return { binaryName, installDir, binaryPath, downloadUrl, installCommand };
}

export interface PlatformSupportResult {
    supported: boolean;
    reason?: string;
}

export function getNativeArenaPlatformSupport(
    platform: NodeJS.Platform = process.platform,
    arch: string = process.arch,
    env: NodeJS.ProcessEnv = process.env,
    remoteName?: string,
): PlatformSupportResult {
    if (remoteName && remoteName.trim().length > 0) {
        return { supported: false, reason: `remote-session:${remoteName}` };
    }
    if (platform === 'win32') {
        if (arch !== 'x64' && arch !== 'ia32') {
            return { supported: false, reason: `unsupported-win-arch:${arch}` };
        }
        return { supported: true };
    }
    if (platform === 'linux') {
        if (arch !== 'x64') {
            return { supported: false, reason: `unsupported-linux-arch:${arch}` };
        }
        if (!env.DISPLAY && !env.WAYLAND_DISPLAY) {
            return { supported: false, reason: 'headless-no-display' };
        }
        return { supported: true };
    }
    return { supported: false, reason: `unsupported-platform:${platform}-${arch}` };
}

export function parseLocalhostArenaUrl(baseUrl: string): { valid: boolean; port: number } {
    try {
        const parsed = new URL(baseUrl.trim());
        const host = parsed.hostname.toLowerCase();
        if (host !== '127.0.0.1' && host !== 'localhost' && host !== '::1' && host !== '[::1]') {
            return { valid: false, port: 47840 };
        }
        const port = parsed.port ? Number(parsed.port) : (parsed.protocol === 'https:' ? 443 : 80);
        if (!Number.isInteger(port) || port <= 0 || port > 65535) {
            return { valid: false, port: 47840 };
        }
        return { valid: true, port };
    } catch {
        return { valid: false, port: 47840 };
    }
}

export function isValidExecutablePayload(
    bytes: Buffer,
    platform: NodeJS.Platform = process.platform,
    minBytes = 1_000_000,
): boolean {
    if (!bytes || bytes.length < minBytes || bytes.length < 4) { return false; }
    if (platform === 'win32') {
        return bytes[0] === 0x4d && bytes[1] === 0x5a; // MZ
    }
    return bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46; // \x7fELF
}

function downloadBinaryBytes(url: string, timeoutMs = 15_000, maxRedirects = 5): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        const mod = url.startsWith('http://') ? http : https;
        const req = mod.get(url, { timeout: timeoutMs, headers: { 'User-Agent': 'wpokemon-arena-bridge/1.0' } }, res => {
            if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                res.resume();
                if (maxRedirects <= 0) {
                    reject(new Error('Too many redirects'));
                    return;
                }
                try {
                    const nextUrl = new URL(res.headers.location, url).toString();
                    downloadBinaryBytes(nextUrl, timeoutMs, maxRedirects - 1).then(resolve, reject);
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
        req.on('timeout', () => req.destroy(new Error('Binary download timeout')));
    });
}

export interface EnsureNativeArenaOptions {
    nativeArenaUrl: string;
    autoStart: boolean;
    autoDownload: boolean;
    isBaselineMode?: boolean;
    platform?: NodeJS.Platform;
    arch?: string;
    env?: NodeJS.ProcessEnv;
    remoteName?: string;
    homeDir?: string;
    expectedVersion?: string;
    minBinaryBytes?: number;
    healthFn?: (url: string) => Promise<boolean>;
    healthInfoFn?: (url: string) => Promise<{ ok: boolean; version?: string }>;
    shutdownFn?: (url: string) => Promise<boolean>;
    downloadFn?: (url: string) => Promise<Buffer>;
    spawnFn?: (binPath: string, args: string[]) => void;
    logFn?: (msg: string) => void;
}

export interface EnsureNativeArenaResult {
    status: 'already_running' | 'started' | 'skipped' | 'failed';
    reason?: string;
}

const inFlightStarts = new Map<string, Promise<EnsureNativeArenaResult>>();

/**
 * Safely auto-downloads (if missing) and starts the local Native Arena binary
 * in the background on supported desktop platforms, without blocking VS Code.
 */
export function ensureNativeArenaRunning(opts: EnsureNativeArenaOptions): Promise<EnsureNativeArenaResult> {
    if (!opts.autoStart) {
        return Promise.resolve({ status: 'skipped', reason: 'autostart-disabled' });
    }
    if (opts.isBaselineMode) {
        return Promise.resolve({ status: 'skipped', reason: 'study-baseline' });
    }
    const local = parseLocalhostArenaUrl(opts.nativeArenaUrl);
    if (!local.valid) {
        return Promise.resolve({ status: 'skipped', reason: 'non-localhost-url' });
    }
    const platform = opts.platform ?? process.platform;
    const arch = opts.arch ?? process.arch;
    const support = getNativeArenaPlatformSupport(platform, arch, opts.env ?? process.env, opts.remoteName);
    if (!support.supported) {
        return Promise.resolve({ status: 'skipped', reason: support.reason });
    }

    const key = opts.nativeArenaUrl.trim();
    const existing = inFlightStarts.get(key);
    if (existing) { return existing; }

    const task = (async (): Promise<EnsureNativeArenaResult> => {
        const healthFn = opts.healthFn ?? (opts.healthInfoFn
            ? (async (u: string) => (await opts.healthInfoFn!(u)).ok)
            : checkNativeArenaHealth);
        try {
            let isRunning = false;
            if (opts.healthFn) {
                isRunning = await opts.healthFn(key);
            } else {
                const hInfo = await (opts.healthInfoFn ?? checkNativeArenaHealthInfo)(key);
                isRunning = hInfo.ok;
                if (isRunning && opts.expectedVersion && opts.autoDownload && hInfo.version !== opts.expectedVersion) {
                    const shut = await (opts.shutdownFn ?? requestNativeArenaShutdown)(key);
                    if (shut) {
                        await new Promise(r => setTimeout(r, 250));
                        isRunning = false;
                    }
                }
            }
            if (isRunning) {
                return { status: 'already_running' };
            }

            const info = getNativeArenaInstallInfo(platform, undefined, opts.homeDir ?? os.homedir());
            const versionFile = path.join(info.installDir, '.wpokemon-arena.version');
            const expectedVer = opts.expectedVersion;
            const currentVer = fs.existsSync(versionFile) ? fs.readFileSync(versionFile, 'utf8').trim() : '';
            const needsDownload = !fs.existsSync(info.binaryPath)
                || Boolean(expectedVer && currentVer !== expectedVer);

            if (needsDownload && opts.autoDownload) {
                const dlFn = opts.downloadFn ?? downloadBinaryBytes;
                try {
                    const bytes = await dlFn(info.downloadUrl);
                    if (!isValidExecutablePayload(bytes, platform, opts.minBinaryBytes ?? 1_000_000)) {
                        if (!fs.existsSync(info.binaryPath)) {
                            return { status: 'failed', reason: 'invalid-binary-payload' };
                        }
                        opts.logFn?.('Native Arena update returned invalid payload; keeping existing local binary.');
                    } else {
                        fs.mkdirSync(info.installDir, { recursive: true });
                        const tmpPath = `${info.binaryPath}.${process.pid}.${Date.now()}.tmp`;
                        try {
                            fs.writeFileSync(tmpPath, bytes);
                            if (platform !== 'win32') {
                                fs.chmodSync(tmpPath, 0o755);
                            }
                            fs.renameSync(tmpPath, info.binaryPath);
                            if (expectedVer) {
                                try { fs.writeFileSync(versionFile, expectedVer); } catch { /* ignore */ }
                            }
                        } catch (err) {
                            try { fs.unlinkSync(tmpPath); } catch { /* ignore */ }
                            if (!fs.existsSync(info.binaryPath)) { throw err; }
                        }
                    }
                } catch (err) {
                    if (!fs.existsSync(info.binaryPath)) {
                        throw err;
                    }
                    const msg = err instanceof Error ? err.message : String(err);
                    opts.logFn?.(`Native Arena update download failed (${msg}); using existing local binary.`);
                }
            } else if (!fs.existsSync(info.binaryPath)) {
                return { status: 'skipped', reason: 'binary-missing-autodownload-off' };
            }
            if (platform !== 'win32' && fs.existsSync(info.binaryPath)) {
                try { fs.chmodSync(info.binaryPath, 0o755); } catch { /* ignore */ }
            }

            const spawnFn = opts.spawnFn ?? ((bin: string, args: string[]) => {
                const child = childProcess.spawn(bin, args, {
                    detached: true,
                    stdio: 'ignore',
                    windowsHide: true,
                });
                child.unref();
            });
            spawnFn(info.binaryPath, ['-port', String(local.port)]);

            for (let i = 0; i < 10; i++) {
                await new Promise(r => setTimeout(r, 250));
                if (await healthFn(key)) {
                    return { status: 'started' };
                }
            }
            return { status: 'failed', reason: 'health-timeout-after-spawn' };
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            opts.logFn?.(`Native Arena auto-start skipped/failed: ${msg}`);
            return { status: 'failed', reason: msg };
        } finally {
            inFlightStarts.delete(key);
        }
    })();

    inFlightStarts.set(key, task);
    return task;
}

export async function sendNativeCompanionUpdate(
    baseUrl: string,
    payload: {
        enabled: boolean;
        petName: string;
        specie: string;
        pmdId?: string;
        edge?: 'bottom' | 'top' | 'right';
        opacity?: number;
        size?: number;
        speed?: number;
        cursorGhostPx?: number;
        stealthDoor?: 'none' | 'arena' | 'gym';
        pomodoroBubble?: string;
        deepWork?: boolean;
        typingActive?: boolean;
        hasCodeErrors?: boolean;
        aura?: string;
        friends?: Array<{ name: string; specie: string; pmdId?: string }>;
    },
): Promise<boolean> {
    const cleanBase = baseUrl.replace(/\/+$/, '');
    if (!cleanBase) { return false; }
    try {
        const res = await fetch(`${cleanBase}/companion/update`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        return res.ok;
    } catch {
        return false;
    }
}

export async function sendNativeBossInspect(
    baseUrl: string,
    payload: {
        show: boolean;
        bossName: string;
        bossSpecie: string;
        bossPmdId?: string;
        hpPct: number;
        bossCharge: number;
        fighting: boolean;
        hasPortal: boolean;
        slayers: string[];
        opacity: number;
        size?: number;
        corner?: string;
        speed?: number;
        showSlayers?: boolean;
        showHp?: boolean;
        showCharge?: boolean;
    },
): Promise<boolean> {
    const cleanBase = baseUrl.replace(/\/+$/, '');
    if (!cleanBase) { return false; }
    try {
        const res = await fetch(`${cleanBase}/boss/inspect`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        return res.ok;
    } catch {
        return false;
    }
}
