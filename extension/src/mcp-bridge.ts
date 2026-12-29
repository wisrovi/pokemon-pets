import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

export interface McpPendingEvent {
    id: string;
    type: string;
    agentName?: string;
    actionType?: string;
    gate?: string;
    arenaDelta: number;
    gymDelta: number;
    bossDelta: number;
    commitsDelta: number;
    tokensUsed: number;
    detail?: string;
    timestamp: string;
}

export interface McpConsumeResult {
    arenaDelta: number;
    gymDelta: number;
    bossDelta: number;
    commitsDelta: number;
    tokensUsed: number;
    consumedEvents: McpPendingEvent[];
    nextConsumedIds: string[];
}

export function getMcpStatePath(): string {
    const custom = process.env.WPOKEMON_MCP_STATE_PATH?.trim();
    return custom || path.join(os.homedir(), '.wpokemon-mcp-state.json');
}

export function consumePendingMcpEvents(
    consumedIds: string[] | undefined,
    statePath: string = getMcpStatePath(),
): McpConsumeResult {
    const known = new Set(Array.isArray(consumedIds) ? consumedIds : []);
    const empty: McpConsumeResult = {
        arenaDelta: 0,
        gymDelta: 0,
        bossDelta: 0,
        commitsDelta: 0,
        tokensUsed: 0,
        consumedEvents: [],
        nextConsumedIds: Array.from(known).slice(-100),
    };

    try {
        if (!fs.existsSync(statePath)) { return empty; }
        const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8'));
        const pending: McpPendingEvent[] = Array.isArray(parsed?.pendingEvents) ? parsed.pendingEvents : [];
        if (pending.length === 0) { return empty; }

        let arenaDelta = 0;
        let gymDelta = 0;
        let bossDelta = 0;
        let commitsDelta = 0;
        let tokensUsed = 0;
        const consumedEvents: McpPendingEvent[] = [];

        for (const ev of pending) {
            if (!ev || typeof ev.id !== 'string' || !ev.id || known.has(ev.id)) {
                continue;
            }
            known.add(ev.id);
            arenaDelta += Math.max(0, Math.floor(Number(ev.arenaDelta) || 0));
            gymDelta += Math.max(0, Math.floor(Number(ev.gymDelta) || 0));
            bossDelta += Math.max(0, Math.floor(Number(ev.bossDelta) || 0));
            commitsDelta += Math.max(0, Math.floor(Number(ev.commitsDelta) || 0));
            tokensUsed += Math.max(0, Math.floor(Number(ev.tokensUsed) || 0));
            consumedEvents.push(ev);
        }

        if (consumedEvents.length > 0) {
            parsed.pendingEvents = [];
            const tmp = `${statePath}.tmp`;
            fs.writeFileSync(tmp, JSON.stringify(parsed, null, 2), 'utf8');
            fs.renameSync(tmp, statePath);
        }

        return {
            arenaDelta,
            gymDelta,
            bossDelta,
            commitsDelta,
            tokensUsed,
            consumedEvents,
            nextConsumedIds: Array.from(known).slice(-100),
        };
    } catch {
        return empty;
    }
}

export function syncExtensionToMcpState(
    patch: {
        arenaCharge?: number;
        gymCharge?: number;
        bossCharge?: number;
        seasonRank?: string;
        bugHunterStreak?: number;
    },
    statePath: string = getMcpStatePath(),
): void {
    try {
        let current: Record<string, unknown> = {};
        if (fs.existsSync(statePath)) {
            current = JSON.parse(fs.readFileSync(statePath, 'utf8'));
        }
        const merged = {
            ...current,
            ...patch,
        };
        fs.mkdirSync(path.dirname(statePath), { recursive: true });
        const tmp = `${statePath}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(merged, null, 2), 'utf8');
        fs.renameSync(tmp, statePath);
    } catch {
        // Non-fatal sync failure
    }
}
