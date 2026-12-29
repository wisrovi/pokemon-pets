import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { consumePendingMcpEvents, syncExtensionToMcpState } from '../mcp-bridge';

describe('mcp-bridge (FastMCP <-> Extension bidirectional sync)', () => {
    it('consumes pending agent/quality events once without replay duplication', () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp-mcp-bridge-'));
        const statePath = path.join(tmpDir, 'mcp-state.json');

        fs.writeFileSync(statePath, JSON.stringify({
            pendingEvents: [
                {
                    id: 'ev-1',
                    type: 'agent_activity',
                    agentName: 'Antigravity',
                    actionType: 'test_pass',
                    arenaDelta: 20,
                    gymDelta: 4,
                    bossDelta: 15,
                    commitsDelta: 0,
                    tokensUsed: 1200,
                    timestamp: new Date().toISOString(),
                },
            ],
        }), 'utf8');

        const first = consumePendingMcpEvents([], statePath);
        expect(first.arenaDelta).toBe(20);
        expect(first.gymDelta).toBe(4);
        expect(first.bossDelta).toBe(15);
        expect(first.tokensUsed).toBe(1200);
        expect(first.nextConsumedIds).toContain('ev-1');

        // Re-consuming same event ID returns zero
        const second = consumePendingMcpEvents(first.nextConsumedIds, statePath);
        expect(second.arenaDelta).toBe(0);
        expect(second.consumedEvents).toHaveLength(0);

        syncExtensionToMcpState({ arenaCharge: 75, bossCharge: 40 }, statePath);
        const raw = JSON.parse(fs.readFileSync(statePath, 'utf8'));
        expect(raw.arenaCharge).toBe(75);
        expect(raw.bossCharge).toBe(40);
    });
});
