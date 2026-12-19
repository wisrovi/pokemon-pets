import * as path from 'node:path';

export const WPIPE_MAX_PY_LINES = 200;
export const WPIPE_MIN_PYLINT_SCORE = 9.3;
export const WPIPE_MIN_COVERAGE_PCT = 80;

const BYPASS_PATTERNS: RegExp[] = [
    /#\s*pylint:\s*disable\b/gi,
    /#\s*nosec\b/gi,
    /#\s*noqa\b/gi,
    /#\s*type:\s*ignore\b/gi,
    /#\s*bandit:\s*disable\b/gi,
    /#\s*(?:flake8|ruff):\s*noqa\b/gi,
    /#\s*pragma:\s*no\s+cover\b/gi,
    /#\s*isort:\s*(?:split|skip|off)\b/gi,
    /#\s*fmt:\s*off\b/gi,
];

const REFLECTION_PATTERN = /\b(?:hasattr|getattr)\s*\(/g;

export interface FileGateSnapshot {
    filePath: string;
    lineCount: number;
    oversized: boolean;
    bypassCount: number;
    reflectionCount: number;
    floatingDeps: number;
}

export interface FileSaveDelta {
    snapshot: FileGateSnapshot;
    cleanRefactorAchieved: boolean;
    suppressionsRemoved: number;
    compliant: boolean;
}

export type CommandGateKind = 'pylint' | 'pytest' | 'precommit' | 'mypy' | 'format' | 'other';

export interface CommandOutcome {
    kind: CommandGateKind;
    passed: boolean;
    pylintScore?: number;
    coveragePct?: number;
}

export interface WPipeGateStatus {
    fullGreen: boolean;
    oversizedFiles: number;
    bypassCount: number;
    reflectionCount: number;
    floatingDepsCount: number;
    lastPylintScore?: number;
    pylintPassed?: boolean;
    lastCoveragePct?: number;
    coveragePassed?: boolean;
    precommitPassed?: boolean;
    staticCheckPassed?: boolean;
    pendingIssues: string[];
}

/**
 * Counts forbidden WPipe Rule 17 inline bypass directives in source text.
 */
export function countForbiddenBypasses(content: string): number {
    let total = 0;
    for (const re of BYPASS_PATTERNS) {
        re.lastIndex = 0;
        const matches = content.match(re);
        if (matches) { total += matches.length; }
    }
    return total;
}

/**
 * Counts unpinned/floating dependencies in a requirements.txt file (WPipe Rule 15).
 */
export function countFloatingRequirements(content: string): number {
    let floating = 0;
    for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.split('#')[0].trim();
        if (!line || line.startsWith('-')) { continue; }
        if (/(?:>=|~=|<=|!=|<|>)/.test(line) || !line.includes('==')) {
            floating++;
        }
    }
    return floating;
}

/**
 * Parses terminal/task command lines and output to extract WPipe QA gate results.
 */
export function parseCommandOutcome(
    commandLine: string,
    outputText: string,
    exitCode: number | undefined,
): CommandOutcome {
    const cmd = commandLine.trim().toLowerCase();
    const okExit = exitCode === 0;

    if (/\bpylint\b/.test(cmd)) {
        const scoreMatch = /rated at\s+(-?\d+(?:\.\d+)?)\s*\/\s*10/i.exec(outputText);
        const score = scoreMatch ? Number(scoreMatch[1]) : undefined;
        const passed = score !== undefined ? (score >= WPIPE_MIN_PYLINT_SCORE && okExit) : okExit;
        return { kind: 'pylint', passed, pylintScore: score };
    }

    if (/\b(?:pytest|run_tests_docker\.sh|make\s+pytest|vitest)\b/.test(cmd)) {
        const totalCov = /TOTAL\s+\d+\s+\d+\s+(?:\d+\s+\d+\s+)?(\d+(?:\.\d+)?)%/i.exec(outputText);
        const tableCov = /All files\s*\|\s*(\d+(?:\.\d+)?)/i.exec(outputText);
        const genericCov = /(\d+(?:\.\d+)?)%\s*(?:coverage|covered)/i.exec(outputText);
        const rawCov = totalCov?.[1] ?? tableCov?.[1] ?? genericCov?.[1];
        const coveragePct = rawCov !== undefined ? Number(rawCov) : undefined;
        const covOk = coveragePct === undefined || coveragePct > WPIPE_MIN_COVERAGE_PCT;
        return { kind: 'pytest', passed: okExit && covOk, coveragePct };
    }

    if (/\bpre-commit\b/.test(cmd) || /\bgit\s+commit\b/.test(cmd)) {
        return { kind: 'precommit', passed: okExit };
    }

    if (/\bmypy\b/.test(cmd)) {
        return { kind: 'mypy', passed: okExit };
    }

    if (/\b(?:black|isort|ruff)\b/.test(cmd)) {
        return { kind: 'format', passed: okExit };
    }

    return { kind: 'other', passed: okExit };
}

/**
 * Passively tracks WPipe Quality Rules across saved workspace files and
 * terminal/task executions without blocking or interrupting the developer.
 */
export class QualityGatesObserver {
    private readonly files = new Map<string, FileGateSnapshot>();
    private lastPylintScore: number | undefined;
    private pylintPassed: boolean | undefined;
    private lastCoveragePct: number | undefined;
    private coveragePassed: boolean | undefined;
    private precommitPassed: boolean | undefined;
    private staticCheckPassed: boolean | undefined;

    public evaluateSavedFile(filePath: string, content: string): FileSaveDelta {
        const base = path.basename(filePath).toLowerCase();
        const ext = path.extname(filePath).toLowerCase();
        const lineCount = content ? content.split(/\r?\n/).length : 0;
        const isPython = ext === '.py';
        const isRequirements = /^requirements.*\.txt$/.test(base);

        const oversized = isPython && lineCount > WPIPE_MAX_PY_LINES;
        const bypassCount = isPython ? countForbiddenBypasses(content) : 0;
        const reflectionCount = isPython ? (content.match(REFLECTION_PATTERN)?.length ?? 0) : 0;
        const floatingDeps = isRequirements ? countFloatingRequirements(content) : 0;

        const prev = this.files.get(filePath);
        const cleanRefactorAchieved = Boolean(prev?.oversized && isPython && !oversized);
        const suppressionsRemoved = prev && prev.bypassCount > bypassCount
            ? prev.bypassCount - bypassCount
            : 0;

        const snapshot: FileGateSnapshot = {
            filePath,
            lineCount,
            oversized,
            bypassCount,
            reflectionCount,
            floatingDeps,
        };
        this.files.set(filePath, snapshot);

        const compliant = !oversized && bypassCount === 0 && reflectionCount === 0 && floatingDeps === 0;
        return { snapshot, cleanRefactorAchieved, suppressionsRemoved, compliant };
    }

    public recordCommandOutcome(
        commandLine: string,
        outputText: string,
        exitCode: number | undefined,
    ): CommandOutcome {
        const outcome = parseCommandOutcome(commandLine, outputText, exitCode);
        if (outcome.kind === 'pylint') {
            if (outcome.pylintScore !== undefined) { this.lastPylintScore = outcome.pylintScore; }
            this.pylintPassed = outcome.passed;
        } else if (outcome.kind === 'pytest') {
            if (outcome.coveragePct !== undefined) { this.lastCoveragePct = outcome.coveragePct; }
            this.coveragePassed = outcome.passed;
        } else if (outcome.kind === 'precommit') {
            this.precommitPassed = outcome.passed;
        } else if (outcome.kind === 'mypy' || outcome.kind === 'format') {
            this.staticCheckPassed = outcome.passed;
        }
        return outcome;
    }

    public getStatus(): WPipeGateStatus {
        let oversizedFiles = 0;
        let bypassCount = 0;
        let reflectionCount = 0;
        let floatingDepsCount = 0;

        for (const f of this.files.values()) {
            if (f.oversized) { oversizedFiles++; }
            bypassCount += f.bypassCount;
            reflectionCount += f.reflectionCount;
            floatingDepsCount += f.floatingDeps;
        }

        const pendingIssues: string[] = [];
        if (oversizedFiles > 0) { pendingIssues.push(`${oversizedFiles} .py file(s) > ${WPIPE_MAX_PY_LINES} lines`); }
        if (bypassCount > 0) { pendingIssues.push(`${bypassCount} lint/type bypass directive(s)`); }
        if (reflectionCount > 0) { pendingIssues.push(`${reflectionCount} hasattr/getattr call(s)`); }
        if (floatingDepsCount > 0) { pendingIssues.push(`${floatingDepsCount} unpinned requirement(s)`); }
        if (this.pylintPassed === false) { pendingIssues.push(`pylint < ${WPIPE_MIN_PYLINT_SCORE}`); }
        if (this.coveragePassed === false) { pendingIssues.push(`coverage <= ${WPIPE_MIN_COVERAGE_PCT}%`); }
        if (this.precommitPassed === false) { pendingIssues.push('pre-commit failed'); }
        if (this.staticCheckPassed === false) { pendingIssues.push('mypy/format check failed'); }

        return {
            fullGreen: pendingIssues.length === 0,
            oversizedFiles,
            bypassCount,
            reflectionCount,
            floatingDepsCount,
            lastPylintScore: this.lastPylintScore,
            pylintPassed: this.pylintPassed,
            lastCoveragePct: this.lastCoveragePct,
            coveragePassed: this.coveragePassed,
            precommitPassed: this.precommitPassed,
            staticCheckPassed: this.staticCheckPassed,
            pendingIssues,
        };
    }
}
