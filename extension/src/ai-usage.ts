import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

export interface AiFocusEvaluation {
    focusPct: number;
    buffActive: boolean;
    dailyCoinsReward: number;
    estimatedTokens: number;
    todayKey: string;
}

const DAILY_FOCUS_TARGET_BYTES = 64 * 1024; // ~64KB of local AI CLI logs written today = 100% focus
export const DAILY_AI_FOCUS_COINS = 150;

/**
 * Scans local AI CLI directories (Claude Code, Codex, Gemini) for today's log activity
 * without uploading or parsing prompt contents. Grants at most one fixed daily coin reward
 * (+150$) and a passive +10% Arena HP buff — never unbounded XP.
 */
export function evaluateLocalAiFocus(
    lastClaimedDay: string | undefined,
    homeDir: string = os.homedir(),
    nowMs: number = Date.now(),
): AiFocusEvaluation {
    const todayKey = new Date(nowMs).toISOString().slice(0, 10);
    const dayStartMs = Date.parse(`${todayKey}T00:00:00.000Z`);
    const candidateDirs = [
        path.join(homeDir, '.claude', 'projects'),
        path.join(homeDir, '.codex', 'sessions'),
        path.join(homeDir, '.gemini', 'antigravity-cli', 'brain'),
    ];

    let todayBytes = 0;
    for (const dir of candidateDirs) {
        try {
            if (!fs.existsSync(dir)) { continue; }
            const entries = fs.readdirSync(dir, { withFileTypes: true });
            for (const entry of entries.slice(0, 40)) {
                const full = path.join(dir, entry.name);
                try {
                    const st = fs.statSync(full);
                    if (st.mtimeMs >= dayStartMs) {
                        todayBytes += entry.isFile() ? st.size : 8192;
                    }
                } catch {
                    // Ignore unreadable entries
                }
            }
        } catch {
            // Ignore missing directories
        }
    }

    const focusPct = Math.min(100, Math.round((todayBytes / DAILY_FOCUS_TARGET_BYTES) * 100));
    const estimatedTokens = Math.round(todayBytes / 4);
    const buffActive = focusPct >= 100;
    const canClaimCoins = buffActive && lastClaimedDay !== todayKey;

    return {
        focusPct,
        buffActive,
        dailyCoinsReward: canClaimCoins ? DAILY_AI_FOCUS_COINS : 0,
        estimatedTokens,
        todayKey,
    };
}
