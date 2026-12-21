const fs = require('fs');
const { performance } = require('perf_hooks');

const {
  QualityGatesObserver,
  countForbiddenBypasses,
  countFloatingRequirements,
  parseCommandOutcome,
} = require('/home/william.rodriguez/Documents/pokemon-pets/extension/out/quality-gates.js');
const {
  ArenaChargeTracker,
  AntiBurnoutRestTracker,
  ARENA_GLOBAL_COOLDOWN_MS,
  ANTI_BURNOUT_MIN_FLOW_MS,
  ANTI_BURNOUT_MIN_BREAK_MS,
} = require('/home/william.rodriguez/Documents/pokemon-pets/extension/out/arena-charge.js');

function stats(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const n = s.length;
  const mean = s.reduce((a, b) => a + b, 0) / n;
  return {
    n,
    mean_us: +mean.toFixed(3),
    p50_us: +s[Math.floor(n * 0.50)].toFixed(3),
    p95_us: +s[Math.floor(n * 0.95)].toFixed(3),
    p99_us: +s[Math.floor(n * 0.99)].toFixed(3),
  };
}

// 1. Terminal stream parsing & static WPipe gate microbenchmarks (N=10,000)
const N = 10000;
const cmdLat = [];
const bypassLat = [];
const reqLat = [];

const sampleLogs = [
  '27 passed (27)\n778 passed (778)\nYour code has been rated at 9.85/10\nTOTAL 92%',
  'pylint score: 9.61/10\nAll pre-commit hooks passed',
  'pytest failed: 2 failed, 14 passed\ncoverage: 74%',
];
const samplePy = 'def train(cfg):\n    # pylint: disable=too-many-locals\n    return getattr(cfg, "lr", 1e-3)\n';
const sampleReq = 'numpy==1.26.4\npandas>=2.0.0\nwpipe==1.4.0\nrequests\n';

for (let i = 0; i < N; i++) {
  const log = sampleLogs[i % sampleLogs.length];
  const t0 = performance.now();
  parseCommandOutcome('pytest && pylint src/', log, i % 3 === 2 ? 1 : 0);
  cmdLat.push((performance.now() - t0) * 1000);

  const t1 = performance.now();
  countForbiddenBypasses(samplePy);
  bypassLat.push((performance.now() - t1) * 1000);

  const t2 = performance.now();
  countFloatingRequirements(sampleReq);
  reqLat.push((performance.now() - t2) * 1000);
}

// 2. Ablation: Commit-Spam / Burnout Scenario vs Quality-Weighted Steady Session
// Scenario A: 120 rapid commits in 60 minutes (1 every 30s) without quality gates
const spamTracker = new ArenaChargeTracker(0);
let spamChargeTotal = 0;
let spamDuels = 0;
const baseTs = 1_700_000_000_000;
for (let i = 0; i < 120; i++) {
  const ts = baseTs + i * 30_000;
  spamChargeTotal += spamTracker.recordEvent('commit', ts, 1);
  if (spamTracker.consumeForDuel('base', ts)) spamDuels++;
}

// Unprotected naive counter (no cooldowns, no quality weights): +20 per commit
const naiveChargeTotal = 120 * 20;
const naiveDuels = Math.floor(naiveChargeTotal / 100);

// Scenario B: Sustainable 90-min session with WPipe quality gates + 6 min break after 65 min Flow
const steadyTracker = new ArenaChargeTracker(0);
let steadyChargeTotal = 0;
let steadyDuels = 0;
const restTracker = new AntiBurnoutRestTracker();
let restedTriggered = false;

// 65 min Flow -> 4 flow ticks + 3 quality events per 20-min cycle
for (let m = 0; m < 65; m += 5) {
  const ts = baseTs + m * 60_000;
  restTracker.evaluate(true, ts);
  steadyChargeTotal += steadyTracker.recordEvent('flow', ts, 1);
  if (m % 15 === 0) {
    steadyChargeTotal += steadyTracker.recordEvent('wpipe_lint_pass', ts, 1);
    steadyChargeTotal += steadyTracker.recordEvent('wpipe_coverage_pass', ts, 1);
  }
  if (m % 20 === 0) {
    steadyChargeTotal += steadyTracker.recordEvent('wpipe_clean_refactor', ts, 1);
  }
  if (steadyTracker.consumeForDuel('base', ts)) steadyDuels++;
}
// 6 min real break (inFlow = false)
const breakCheck = restTracker.evaluate(false, baseTs + 71 * 60_000);
if (breakCheck) restedTriggered = true;

// Burnout comparison: 65 min Flow with NO break (only 1 min pause)
const noBreakTracker = new AntiBurnoutRestTracker();
noBreakTracker.evaluate(true, baseTs);
noBreakTracker.evaluate(true, baseTs + 65 * 60_000);
const noBreakRested = noBreakTracker.evaluate(false, baseTs + 66 * 60_000);

const out = {
  environment: { node: process.version },
  gate_latencies: {
    parse_command_outcome: stats(cmdLat),
    count_forbidden_bypasses: stats(bypassLat),
    count_floating_requirements: stats(reqLat),
  },
  ablation_goodhart_spam_120_commits: {
    naive_unweighted: { total_charge: naiveChargeTotal, duels_triggered: naiveDuels },
    wpipe_cooldown_guarded: {
      total_charge: spamChargeTotal,
      duels_triggered: spamDuels,
      charge_suppressed_pct: +(((naiveChargeTotal - spamChargeTotal) / naiveChargeTotal) * 100).toFixed(2),
    },
  },
  sustainable_quality_session: {
    duration_min: 71,
    total_charge: steadyChargeTotal,
    duels_triggered: steadyDuels,
    anti_burnout_rested_with_6m_break: restedTriggered,
    anti_burnout_rested_with_1m_pause: noBreakRested,
    constants: {
      ARENA_GLOBAL_COOLDOWN_MS,
      ANTI_BURNOUT_MIN_FLOW_MS,
      ANTI_BURNOUT_MIN_BREAK_MS,
    },
  },
};

const outPath = '/home/william.rodriguez/Documents/pokemon-pets/papers/paper_5_quality_gates_antiburnout/evidencias/bench_paper5.json';
fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log('PAPER5_BENCH_OK:', JSON.stringify(out, null, 2));
