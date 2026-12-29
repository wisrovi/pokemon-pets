export type SeasonRank = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond';

export interface ProductivityWeeklyMetrics {
    isoWeek: string;
    commits: number;
    conventionalCommits: number;
    atomicCommits: number;
    tddGreenCount: number;
    pylintPasses: number;
    coveragePasses: number;
    preCommitPasses: number;
    flowMinutes: number;
    pomodorosCompleted: number;
    realBreaksTaken: number;
    zeroBugDays: number;
    languages: Record<string, number>;
    nightOwlCount: number;
    fridayZeroBug: boolean;
}

export interface ActivityDigestEntry {
    id: string;
    timestamp: string;
    category: 'charge' | 'boss' | 'pomodoro' | 'gym' | 'rank' | 'farm';
    message: string;
}

export function createEmptyWeeklyMetrics(isoWeek: string): ProductivityWeeklyMetrics {
    return {
        isoWeek,
        commits: 0,
        conventionalCommits: 0,
        atomicCommits: 0,
        tddGreenCount: 0,
        pylintPasses: 0,
        coveragePasses: 0,
        preCommitPasses: 0,
        flowMinutes: 0,
        pomodorosCompleted: 0,
        realBreaksTaken: 0,
        zeroBugDays: 0,
        languages: {},
        nightOwlCount: 0,
        fridayZeroBug: false,
    };
}

/**
 * Returns ISO-8601 week key `YYYY-Www` (UTC).
 */
export function getIsoWeekKey(date: Date = new Date()): string {
    const tmp = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    const dayNum = tmp.getUTCDay() || 7;
    tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((tmp.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function computeWeeklyQualityScore(m: ProductivityWeeklyMetrics): number {
    const commitPts = m.commits * 5 + m.conventionalCommits * 3 + m.atomicCommits * 4;
    const qaPts = m.tddGreenCount * 12 + m.pylintPasses * 10 + m.coveragePasses * 15 + m.preCommitPasses * 10;
    const focusPts = Math.floor(m.flowMinutes / 10) * 2 + m.pomodorosCompleted * 12 + m.realBreaksTaken * 8;
    const hygienePts = m.zeroBugDays * 20;
    return commitPts + qaPts + focusPts + hygienePts;
}

export function computeSeasonRank(score: number): SeasonRank {
    if (score >= 700) { return 'Diamond'; }
    if (score >= 420) { return 'Platinum'; }
    if (score >= 220) { return 'Gold'; }
    if (score >= 90) { return 'Silver'; }
    return 'Bronze';
}

export function computeStackMasteries(languages: Record<string, number>): string[] {
    const labels: Record<string, string> = {
        python: 'Python',
        typescript: 'TypeScript',
        javascript: 'JavaScript',
        go: 'Go',
        rust: 'Rust',
    };
    const out: string[] = [];
    for (const [lang, count] of Object.entries(languages || {})) {
        const key = lang.toLowerCase();
        if (count >= 10 && labels[key]) {
            const tier = count >= 50 ? 'Master' : count >= 25 ? 'Adept' : 'Apprentice';
            out.push(`${labels[key]} ${tier}`);
        }
    }
    return out;
}

export function evaluateSecretEasterEggs(m: ProductivityWeeklyMetrics): string[] {
    const badges: string[] = [];
    if (m.nightOwlCount >= 3) { badges.push('Night Owl'); }
    if (m.fridayZeroBug) { badges.push('Zero-Bug Friday'); }
    const activeLangs = Object.values(m.languages || {}).filter((n) => n >= 3).length;
    if (activeLangs >= 3) { badges.push('Polyglot'); }
    return badges;
}

/**
 * Atomic commits (<= 200 changed lines) grant a +25% charge multiplier.
 */
export function getAtomicCommitMultiplier(changedLines: number | undefined): number {
    if (typeof changedLines === 'number' && changedLines > 0 && changedLines <= 200) {
        return 1.25;
    }
    return 1.0;
}

/**
 * TDD cadence grants a 1.2x multiplier when tests pass shortly after source edits.
 */
export function getTddCadenceMultiplier(isTddLoop: boolean): number {
    return isTddLoop ? 1.2 : 1.0;
}

/**
 * Bug Hunter Streak accelerates Gym battery charge from 0.2x to 0.3x at 3+ clean days.
 */
export function getBugHunterGymRateMultiplier(bugHunterStreak: number): number {
    return bugHunterStreak >= 3 ? 0.3 : 0.2;
}

export function appendActivityDigest(
    digest: ActivityDigestEntry[] | undefined,
    entry: Omit<ActivityDigestEntry, 'id' | 'timestamp'>,
): ActivityDigestEntry[] {
    const list = Array.isArray(digest) ? [...digest] : [];
    list.unshift({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toISOString(),
        ...entry,
    });
    return list.slice(0, 40);
}

export function renderWeeklyMarkdownSummary(m: ProductivityWeeklyMetrics, trainerName: string): string {
    const score = computeWeeklyQualityScore(m);
    const rank = computeSeasonRank(score);
    const convPct = m.commits > 0 ? Math.round((m.conventionalCommits / m.commits) * 100) : 0;
    const masteries = computeStackMasteries(m.languages);
    const eggs = evaluateSecretEasterEggs(m);
    return [
        `# wPokemon Productivity Report — ${m.isoWeek}`,
        `**Trainer:** ${trainerName || 'Developer'} | **Season Rank:** ${rank} (${score} pts)`,
        '',
        `- **Commits:** ${m.commits} (${convPct}% Conventional, ${m.atomicCommits} Atomic <=200L)`,
        `- **Quality Gates:** TDD ${m.tddGreenCount} | Pylint>=9.3 ${m.pylintPasses} | Coverage>80% ${m.coveragePasses} | Pre-commit ${m.preCommitPasses}`,
        `- **Deep Flow & Pomodoro:** ${m.flowMinutes} min | ${m.pomodorosCompleted} Pomodoros | ${m.realBreaksTaken} Breaks | ${m.zeroBugDays} Zero-Bug Days`,
        `- **Stack Masteries:** ${masteries.length ? masteries.join(', ') : 'In progress'}`,
        `- **Easter Eggs:** ${eggs.length ? eggs.join(', ') : 'None unlocked this week'}`,
    ].join('\n');
}

function escapeXml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function renderWeeklySvgCard(m: ProductivityWeeklyMetrics, trainerName: string): string {
    const score = computeWeeklyQualityScore(m);
    const rank = computeSeasonRank(score);
    const convPct = m.commits > 0 ? Math.round((m.conventionalCommits / m.commits) * 100) : 0;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320" viewBox="0 0 640 320">
  <rect width="640" height="320" rx="16" fill="#0f172a"/>
  <rect x="16" y="16" width="608" height="288" rx="12" fill="#1e293b" stroke="#334155" stroke-width="2"/>
  <text x="36" y="54" fill="#f8fafc" font-family="monospace" font-size="22" font-weight="bold">wPokemon Weekly Report — ${escapeXml(m.isoWeek)}</text>
  <text x="36" y="82" fill="#38bdf8" font-family="monospace" font-size="15">Trainer: ${escapeXml(trainerName || 'Developer')}  |  Rank: ${rank} (${score} pts)</text>
  <text x="36" y="130" fill="#cbd5e1" font-family="monospace" font-size="15">Commits: ${m.commits} (${convPct}% Conventional, ${m.atomicCommits} Atomic)</text>
  <text x="36" y="162" fill="#cbd5e1" font-family="monospace" font-size="15">QA Gates: TDD ${m.tddGreenCount} | Pylint ${m.pylintPasses} | Cov&gt;80% ${m.coveragePasses} | Pre-commit ${m.preCommitPasses}</text>
  <text x="36" y="194" fill="#cbd5e1" font-family="monospace" font-size="15">Deep Flow: ${m.flowMinutes}m | Pomodoros: ${m.pomodorosCompleted} | Breaks: ${m.realBreaksTaken}</text>
  <text x="36" y="226" fill="#fbbf24" font-family="monospace" font-size="15">Zero-Bug Days: ${m.zeroBugDays}</text>
  <text x="36" y="276" fill="#64748b" font-family="monospace" font-size="12">Generated passively by wPokemon v2.0.0 — Zero-Distraction Coding Companion</text>
</svg>`;
}
