import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'vitest';
import { routeDuel, getNativeArenaInstallInfo } from '../arena-bridge';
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
});
