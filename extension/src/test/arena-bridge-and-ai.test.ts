import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'vitest';
import {
    routeDuel,
    getNativeArenaInstallInfo,
    getNativeArenaPlatformSupport,
    parseLocalhostArenaUrl,
    isValidExecutablePayload,
    ensureNativeArenaRunning,
    hideNativeArena,
} from '../arena-bridge';
import { evaluateLocalAiFocus, DAILY_AI_FOCUS_COINS } from '../ai-usage';
import { getTypeEffectiveness, getSignatureMove } from '../elemental';

describe('Arena Bridge, AI Focus Buff, and 18-Type Chart', () => {
    /**
     * Verifies that routeDuel dispatches to the native Arena binary when /health returns 200,
     * and falls back to the sidebar farm canvas when the binary is unreachable.
     */
    it('routes duels to native binary when active and falls back to farm when offline', async () => {
        let receivedPayload: unknown = null;
        const srv = http.createServer((req, res) => {
            if (req.url === '/health') {
                res.writeHead(200);
                res.end('ok');
                return;
            }
            if (req.url === '/duel/start' && req.method === 'POST') {
                const chunks: Buffer[] = [];
                req.on('data', c => chunks.push(c));
                req.on('end', () => {
                    receivedPayload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
                    res.writeHead(200);
                    res.end(JSON.stringify({ ok: true }));
                });
                return;
            }
            res.writeHead(404);
            res.end();
        });

        await new Promise<void>(resolve => srv.listen(0, '127.0.0.1', () => resolve()));
        const port = (srv.address() as { port: number }).port;
        let farmCalls = 0;

        try {
            const modeNative = await routeDuel({
                nativeArenaUrl: `http://127.0.0.1:${port}`,
                payload: { raidId: 'r1' },
                postToFarm: () => { farmCalls++; },
            });
            assert.strictEqual(modeNative, 'native');
            assert.deepStrictEqual(receivedPayload, { raidId: 'r1' });
            assert.strictEqual(farmCalls, 0);
        } finally {
            srv.close();
        }

        const modeFarm = await routeDuel({
            nativeArenaUrl: `http://127.0.0.1:${port}`,
            payload: { raidId: 'r2' },
            postToFarm: () => { farmCalls++; },
        });
        assert.strictEqual(modeFarm, 'farm');
        assert.strictEqual(farmCalls, 1);

        const winInfo = getNativeArenaInstallInfo('win32');
        assert.ok(winInfo.binaryName.endsWith('.exe'));
        const linInfo = getNativeArenaInstallInfo('linux');
        assert.ok(linInfo.installCommand.includes('chmod +x'));
    });

    /**
     * Verifies that local AI CLI log scanning awards at most one fixed daily coin reward (+150$)
     * without granting unbounded XP.
     */
    it('evaluates local AI focus buff with strict once-per-day coin cap', () => {
        const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'wpoke-ai-'));
        const claudeDir = path.join(tmpHome, '.claude', 'projects');
        fs.mkdirSync(claudeDir, { recursive: true });
        fs.writeFileSync(path.join(claudeDir, 'session.jsonl'), 'x'.repeat(70 * 1024));

        const first = evaluateLocalAiFocus(undefined, tmpHome);
        assert.strictEqual(first.focusPct, 100);
        assert.strictEqual(first.buffActive, true);
        assert.strictEqual(first.dailyCoinsReward, DAILY_AI_FOCUS_COINS);

        const secondSameDay = evaluateLocalAiFocus(first.todayKey, tmpHome);
        assert.strictEqual(secondSameDay.buffActive, true);
        assert.strictEqual(secondSameDay.dailyCoinsReward, 0);

        fs.rmSync(tmpHome, { recursive: true, force: true });
    });

    /**
     * Verifies 18-type immunity scaling (0.35x floor) and species signature move lookup.
     */
    it('scales immunities to 0.35x and resolves signature moves', () => {
        assert.strictEqual(getTypeEffectiveness('electric', ['ground']), 0.35);
        assert.strictEqual(getSignatureMove('charizard', 'fire'), 'Blast Burn');
        assert.strictEqual(getSignatureMove('pikachu', 'electric'), 'Volt Tackle');
    });

    /**
     * Verifies cross-platform safety guards, ELF/PE executable validation,
     * atomic auto-download, and detached spawn deduplication in ensureNativeArenaRunning.
     */
    it('safely validates platforms, downloads, and auto-starts native arena binary', async () => {
        assert.strictEqual(getNativeArenaPlatformSupport('linux', 'x64', { DISPLAY: ':0' }).supported, true);
        assert.strictEqual(getNativeArenaPlatformSupport('linux', 'x64', {}).supported, false);
        assert.strictEqual(getNativeArenaPlatformSupport('darwin', 'arm64', { DISPLAY: ':0' }).supported, false);
        assert.strictEqual(getNativeArenaPlatformSupport('linux', 'arm64', { DISPLAY: ':0' }).supported, false);
        assert.strictEqual(getNativeArenaPlatformSupport('linux', 'x64', { DISPLAY: ':0' }, 'ssh-remote').supported, false);
        assert.strictEqual(getNativeArenaPlatformSupport('win32', 'x64', {}).supported, true);

        assert.deepStrictEqual(parseLocalhostArenaUrl('http://127.0.0.1:47840'), { valid: true, port: 47840 });
        assert.deepStrictEqual(parseLocalhostArenaUrl('http://localhost:47845'), { valid: true, port: 47845 });
        assert.strictEqual(parseLocalhostArenaUrl('http://192.168.1.50:47840').valid, false);

        const fakeElf = Buffer.concat([Buffer.from([0x7f, 0x45, 0x4c, 0x46]), Buffer.alloc(128, 1)]);
        const fakePe = Buffer.concat([Buffer.from([0x4d, 0x5a]), Buffer.alloc(128, 1)]);
        assert.strictEqual(isValidExecutablePayload(fakeElf, 'linux', 64), true);
        assert.strictEqual(isValidExecutablePayload(fakePe, 'win32', 64), true);
        assert.strictEqual(isValidExecutablePayload(Buffer.from('<html>error</html>'), 'linux', 10), false);

        const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'wpoke-arena-auto-'));
        try {
            // Skips in Study Baseline
            const baseRes = await ensureNativeArenaRunning({
                nativeArenaUrl: 'http://127.0.0.1:47840',
                autoStart: true,
                autoDownload: true,
                isBaselineMode: true,
                platform: 'linux',
                arch: 'x64',
                env: { DISPLAY: ':0' },
                homeDir: tmpHome,
            });
            assert.strictEqual(baseRes.status, 'skipped');

            // Rejects corrupt HTML download without writing binary
            const badDl = await ensureNativeArenaRunning({
                nativeArenaUrl: 'http://127.0.0.1:47840',
                autoStart: true,
                autoDownload: true,
                platform: 'linux',
                arch: 'x64',
                env: { DISPLAY: ':0' },
                homeDir: tmpHome,
                minBinaryBytes: 64,
                healthFn: async () => false,
                downloadFn: async () => Buffer.from('<html>502 Bad Gateway</html>' + 'x'.repeat(80)),
            });
            assert.strictEqual(badDl.status, 'failed');
            assert.strictEqual(fs.existsSync(getNativeArenaInstallInfo('linux', undefined, tmpHome).binaryPath), false);

            // Auto-downloads valid ELF, spawns once for concurrent calls, and becomes healthy
            let spawned = 0;
            let healthy = false;
            const opts = {
                nativeArenaUrl: 'http://127.0.0.1:47841',
                autoStart: true,
                autoDownload: true,
                platform: 'linux' as const,
                arch: 'x64',
                env: { DISPLAY: ':0' },
                homeDir: tmpHome,
                minBinaryBytes: 64,
                healthFn: async () => healthy,
                downloadFn: async () => fakeElf,
                spawnFn: (_bin: string, args: string[]) => {
                    spawned++;
                    assert.deepStrictEqual(args, ['-port', '47841']);
                    healthy = true;
                },
            };
            const [r1, r2] = await Promise.all([
                ensureNativeArenaRunning(opts),
                ensureNativeArenaRunning(opts),
            ]);
            assert.strictEqual(r1.status, 'started');
            assert.strictEqual(r2.status, 'started');
            assert.strictEqual(spawned, 1);
            assert.strictEqual(fs.existsSync(getNativeArenaInstallInfo('linux', undefined, tmpHome).binaryPath), true);

            // Upgrades outdated binary when expectedVersion changes
            let upgradedDl = 0;
            let healthyUp = false;
            const upRes = await ensureNativeArenaRunning({
                nativeArenaUrl: 'http://127.0.0.1:47842',
                autoStart: true,
                autoDownload: true,
                expectedVersion: '1.9.3',
                platform: 'linux',
                arch: 'x64',
                env: { DISPLAY: ':0' },
                homeDir: tmpHome,
                minBinaryBytes: 64,
                healthFn: async () => healthyUp,
                downloadFn: async () => { upgradedDl++; return fakeElf; },
                spawnFn: () => { healthyUp = true; },
            });
            assert.strictEqual(upRes.status, 'started');
            assert.strictEqual(upgradedDl, 1);
            assert.strictEqual(
                fs.readFileSync(path.join(getNativeArenaInstallInfo('linux', undefined, tmpHome).installDir, '.wpokemon-arena.version'), 'utf8'),
                '1.9.3',
            );
            assert.strictEqual(await hideNativeArena('http://127.0.0.1:47842'), false);

            // Gracefully shuts down and upgrades an outdated running daemon when idle
            let shutCalled = 0;
            let liveVer = '1.9.1';
            const daemonUpRes = await ensureNativeArenaRunning({
                nativeArenaUrl: 'http://127.0.0.1:47843',
                autoStart: true,
                autoDownload: true,
                expectedVersion: '1.9.3',
                platform: 'linux',
                arch: 'x64',
                env: { DISPLAY: ':0' },
                homeDir: tmpHome,
                minBinaryBytes: 64,
                healthInfoFn: async () => ({ ok: true, version: liveVer }),
                shutdownFn: async () => { shutCalled++; liveVer = '1.9.3'; return true; },
                downloadFn: async () => fakeElf,
                spawnFn: () => { liveVer = '1.9.3'; },
            });
            assert.strictEqual(shutCalled, 1);
            assert.strictEqual(daemonUpRes.status, 'started');

            // Falls back to existing local binary when update download throws (e.g. HTTP 401)
            let fallbackHealthy = false;
            let fallbackSpawned = 0;
            const fallbackLogs: string[] = [];
            const fallbackRes = await ensureNativeArenaRunning({
                nativeArenaUrl: 'http://127.0.0.1:47844',
                autoStart: true,
                autoDownload: true,
                expectedVersion: '2.0.0',
                platform: 'linux',
                arch: 'x64',
                env: { DISPLAY: ':0' },
                homeDir: tmpHome,
                minBinaryBytes: 64,
                healthFn: async () => fallbackHealthy,
                downloadFn: async () => { throw new Error('HTTP 401'); },
                spawnFn: () => { fallbackSpawned++; fallbackHealthy = true; },
                logFn: msg => fallbackLogs.push(msg),
            });
            assert.strictEqual(fallbackRes.status, 'started');
            assert.strictEqual(fallbackSpawned, 1);
            assert.ok(fallbackLogs.some(m => m.includes('HTTP 401') && m.includes('existing local binary')));
        } finally {
            fs.rmSync(tmpHome, { recursive: true, force: true });
        }
    });
});
