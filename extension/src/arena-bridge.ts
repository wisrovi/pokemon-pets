import * as http from 'node:http';
import * as https from 'node:https';
import * as os from 'node:os';
import * as path from 'node:path';

export interface NativeArenaInstallInfo {
    binaryName: string;
    installDir: string;
    binaryPath: string;
    downloadUrl: string;
    installCommand: string;
}

/**
 * Checks whether the optional native Arena overlay binary is running at `baseUrl/health`.
 */
export function checkNativeArenaHealth(baseUrl: string, timeoutMs = 220): Promise<boolean> {
    if (!baseUrl || !baseUrl.trim()) { return Promise.resolve(false); }
    return new Promise(resolve => {
        try {
            const url = new URL('/health', baseUrl.trim());
            const client = url.protocol === 'https:' ? https : http;
            const req = client.get(url, { timeout: timeoutMs }, res => {
                res.resume();
                resolve(res.statusCode === 200);
            });
            req.on('error', () => resolve(false));
            req.on('timeout', () => { req.destroy(); resolve(false); });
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
