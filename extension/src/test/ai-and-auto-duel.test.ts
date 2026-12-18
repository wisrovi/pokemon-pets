import * as assert from 'assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'vitest';
import { evaluateLocalAiFocus } from '../ai-usage';
import { resolveElementalCombat } from '../elemental';

describe('AI token milestones and Arena critBonus', () => {
    /**
     * Validates that evaluateLocalAiFocus counts total daily AI log bytes beyond 64KB
     * and estimates tokens accurately (bytes / 4) without parsing prompt contents.
     */
    it('computes estimatedTokens beyond daily 64KB cap in evaluateLocalAiFocus', () => {
        const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'wp-ai-tok-'));
        try {
            const claudeDir = path.join(tmpHome, '.claude', 'projects');
            fs.mkdirSync(claudeDir, { recursive: true });
            const logFile = path.join(claudeDir, 'session.jsonl');
            fs.writeFileSync(logFile, Buffer.alloc(200_000, 'a')); // 200KB => 50,000 tokens

            const evalRes = evaluateLocalAiFocus(undefined, tmpHome, Date.now());
            assert.strictEqual(evalRes.focusPct, 100);
            assert.strictEqual(evalRes.buffActive, true);
            assert.strictEqual(evalRes.estimatedTokens, 50_000);
        } finally {
            fs.rmSync(tmpHome, { recursive: true, force: true });
        }
    });

    /**
     * Validates that critBonus increases critical hit probability in resolveElementalCombat
     * over the 12% baseline (e.g. rng=0.14 is non-crit at 0% bonus, crit at +5% bonus).
     */
    it('applies critBonus to critical hit probability in resolveElementalCombat', () => {
        // Fixed rng returning 0.14: above 0.08 dodge, below 0.17 (0.12 + 0.05) crit
        const fixedRng = () => 0.14;
        const baseRes = resolveElementalCombat(
            { specie: 'pikachu', power: 60, critBonus: 0 },
            { specie: 'charizard', power: 60 },
            fixedRng,
        );
        const boostedRes = resolveElementalCombat(
            { specie: 'pikachu', power: 60, critBonus: 0.05 },
            { specie: 'charizard', power: 60 },
            fixedRng,
        );

        assert.strictEqual(baseRes.rounds[0]?.isCrit, false, '0.14 should not crit at 12% base');
        assert.strictEqual(boostedRes.rounds[0]?.isCrit, true, '0.14 should crit at 17% (12% + 5% bonus)');
    });
});
