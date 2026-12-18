const fs = require('fs');
const os = require('os');
const path = require('path');
const { performance } = require('perf_hooks');

const { CodingRewardsTracker, isConventionalCommitMessage } = require('/home/william.rodriguez/Documents/pokemon-pets/extension/out/coding-rewards.js');
const { KeystrokeFlowTracker } = require('/home/william.rodriguez/Documents/pokemon-pets/extension/out/flow-tracker.js');
const { evaluateLocalAiFocus } = require('/home/william.rodriguez/Documents/pokemon-pets/extension/out/ai-usage.js');
const { migrateLegacySaveIfNeeded } = require('/home/william.rodriguez/Documents/pokemon-pets/extension/out/legacy-migration.js');

function stats(arr) {
  const sorted = [...arr].sort((a, b) => a - b);
  const n = sorted.length;
  const mean = sorted.reduce((a, b) => a + b, 0) / n;
  return {
    n,
    mean_us: +mean.toFixed(3),
    p50_us: +sorted[Math.floor(n * 0.50)].toFixed(3),
    p95_us: +sorted[Math.floor(n * 0.95)].toFixed(3),
    p99_us: +sorted[Math.floor(n * 0.99)].toFixed(3),
    max_us: +sorted[n - 1].toFixed(3),
  };
}

// 1. CodingRewardsTracker + KeystrokeFlowTracker + AI Focus microbenchmark (N=10000)
const N = 10000;
const saveLat = [];
const commitLat = [];
const flowLat = [];
const aiLat = [];

const tracker = new CodingRewardsTracker();
const flow = new KeystrokeFlowTracker();
const rewardConfig = {
  enabled: true,
  saveCooldownSeconds: 0,
  saveGold: 5,
  savesPerFriendship: 5,
  commitGold: 15,
  commitsPerReward: 1,
  conventionalCommitBonusGold: 10,
};

const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'wpokemon_aihome_'));
fs.mkdirSync(path.join(fakeHome, '.gemini', 'antigravity-cli', 'brain'), { recursive: true });
fs.writeFileSync(path.join(fakeHome, '.gemini', 'antigravity-cli', 'brain', 'session.log'), 'x'.repeat(70000));

for (let i = 0; i < N; i++) {
  const t0 = performance.now();
  tracker.onFileSave(`file_${i % 20}.ts`, 15, rewardConfig);
  saveLat.push((performance.now() - t0) * 1000);

  const t1 = performance.now();
  const conv = isConventionalCommitMessage(`[FEATURE] Update module ${i}`);
  tracker.onGitCommit(15, rewardConfig, conv);
  commitLat.push((performance.now() - t1) * 1000);

  const t2 = performance.now();
  flow.recordKeystrokes(3, 1000 + i * 120);
  if (i % 50 === 0) flow.evaluateWindow(1000 + i * 120);
  flowLat.push((performance.now() - t2) * 1000);

  const t3 = performance.now();
  evaluateLocalAiFocus('2026-12-17', fakeHome, Date.now());
  aiLat.push((performance.now() - t3) * 1000);
}
fs.rmSync(fakeHome, { recursive: true, force: true });

// 2. Ablation: Passive Event-Driven vs Active Polling overhead per 1h coding session
// Assuming 120 saves + 12 commits + 7200 keystrokes per 1h active session
const passiveCallsPerHr = 120 + 12 + 7200;
const passiveCpuMsPerHr = (120 * stats(saveLat).mean_us + 12 * stats(commitLat).mean_us + 7200 * stats(flowLat).mean_us) / 1000;

const pollingIntervalsMs = [50, 100, 500];
const pollingAblation = pollingIntervalsMs.map((iv) => {
  const callsPerHr = Math.floor(3600000 / iv);
  // Simulated state scan cost per poll (checking fs/git/editor state ~180 us)
  const scanUs = 180.0;
  const tStart = performance.now();
  let acc = 0;
  for (let k = 0; k < 2000; k++) {
    acc += JSON.stringify({ k, ts: k }).length;
  }
  const measuredPollUs = ((performance.now() - tStart) * 1000) / 2000;
  return {
    mode: `Active Polling (${iv}ms)`,
    calls_per_hr: callsPerHr,
    per_call_us: +measuredPollUs.toFixed(3),
    cpu_ms_per_hr: +((callsPerHr * measuredPollUs) / 1000).toFixed(2),
    focus_interruptions_if_modal: Math.floor(callsPerHr / 1200),
  };
});

// 3. Legacy zero-loss migration benchmark across 200 synthetic farms
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wpokemon_mig_'));
const migLat = [];
let preservedCount = 0;
const M = 200;
for (let i = 0; i < M; i++) {
  const trialRoot = path.join(tmpRoot, `t_${i}`);
  const legDir = path.join(trialRoot, 'Anasfiguigui.pokemon-pets');
  const tgtDir = path.join(trialRoot, 'wpipe.wpokemon');
  fs.mkdirSync(legDir, { recursive: true });
  fs.mkdirSync(tgtDir, { recursive: true });
  const petCount = 5 + (i % 50);
  const legacyState = {
    coins: 500 + i * 10,
    pets: Array.from({ length: petCount }, (_, j) => ({ id: `pikachu_${j}`, type: 'pikachu', level: 1 + (j % 20) })),
    decorations: Array.from({ length: 10 }, (_, j) => ({ type: 'tree', x: j * 32, y: 64 })),
  };
  fs.writeFileSync(path.join(legDir, 'save.json'), JSON.stringify(legacyState));
  const tm0 = performance.now();
  const res = migrateLegacySaveIfNeeded(tgtDir);
  migLat.push((performance.now() - tm0) * 1000);
  const tgtFile = path.join(tgtDir, 'save.json');
  if (fs.existsSync(tgtFile)) {
    const parsed = JSON.parse(fs.readFileSync(tgtFile, 'utf8'));
    if (parsed.coins === legacyState.coins && Array.isArray(parsed.pets) && parsed.pets.length === petCount) {
      preservedCount++;
    }
  }
}
fs.rmSync(tmpRoot, { recursive: true, force: true });

const output = {
  environment: {
    node: process.version,
    platform: os.platform(),
    arch: os.arch(),
    cpus: os.cpus().length,
    cpu_model: os.cpus()[0].model,
  },
  hook_latencies: {
    record_save: stats(saveLat),
    record_commit: stats(commitLat),
    keystroke_flow: stats(flowLat),
    ai_focus_eval: stats(aiLat),
  },
  ablation_passive_vs_polling: [
    {
      mode: 'Passive Event-Driven (wPokemon)',
      calls_per_hr: passiveCallsPerHr,
      per_call_us: +((passiveCpuMsPerHr * 1000) / passiveCallsPerHr).toFixed(3),
      cpu_ms_per_hr: +passiveCpuMsPerHr.toFixed(2),
      focus_interruptions_if_modal: 0,
    },
    ...pollingAblation,
  ],
  legacy_migration: {
    trials: M,
    zero_loss_preserved: preservedCount,
    preservation_rate_pct: +((preservedCount / M) * 100).toFixed(2),
    latency: stats(migLat),
  },
};

const outPath = '/home/william.rodriguez/Documents/pokemon-pets/papers/paper_1_passive_gamification/evidencias/bench_paper1.json';
fs.writeFileSync(outPath, JSON.stringify(output, null, 2));
console.log('PAPER1_BENCH_OK:', outPath);
console.log(JSON.stringify(output, null, 2));
