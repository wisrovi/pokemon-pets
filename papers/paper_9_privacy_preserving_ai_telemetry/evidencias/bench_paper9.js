const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

const { evaluateLocalAiFocus } = require(path.resolve(__dirname, '../../../extension/out/ai-usage.js'));
const { KeystrokeFlowTracker } = require(path.resolve(__dirname, '../../../extension/out/flow-tracker.js'));

function percentilesUs(samplesMs) {
    const s = [...samplesMs].sort((a, b) => a - b);
    const mean = s.reduce((a, b) => a + b, 0) / s.length;
    return {
        mean_us: Number((mean * 1000).toFixed(2)),
        p50_us: Number((s[Math.floor(s.length * 0.5)] * 1000).toFixed(2)),
        p95_us: Number((s[Math.floor(s.length * 0.95)] * 1000).toFixed(2)),
        p99_us: Number((s[Math.floor(s.length * 0.99)] * 1000).toFixed(2)),
    };
}

function fullJsonlScanBaseline(homeDir, nowMs) {
    const todayKey = new Date(nowMs).toISOString().slice(0, 10);
    const dayStartMs = Date.parse(`${todayKey}T00:00:00.000Z`);
    const dirs = [
        path.join(homeDir, '.claude', 'projects'),
        path.join(homeDir, '.codex', 'sessions'),
        path.join(homeDir, '.gemini', 'antigravity-cli', 'brain'),
    ];
    let parsedLines = 0;
    let bytesRead = 0;
    for (const dir of dirs) {
        if (!fs.existsSync(dir)) continue;
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
            if (!entry.isFile()) continue;
            const full = path.join(dir, entry.name);
            const st = fs.statSync(full);
            if (st.mtimeMs >= dayStartMs) {
                const raw = fs.readFileSync(full, 'utf8');
                bytesRead += Buffer.byteLength(raw, 'utf8');
                const lines = raw.split('\n');
                for (const line of lines) {
                    if (!line.trim()) continue;
                    JSON.parse(line);
                    parsedLines++;
                }
            }
        }
    }
    return { parsedLines, bytesRead };
}

function unboundedStatScan(homeDir, nowMs) {
    const todayKey = new Date(nowMs).toISOString().slice(0, 10);
    const dayStartMs = Date.parse(`${todayKey}T00:00:00.000Z`);
    const dirs = [
        path.join(homeDir, '.claude', 'projects'),
        path.join(homeDir, '.codex', 'sessions'),
        path.join(homeDir, '.gemini', 'antigravity-cli', 'brain'),
    ];
    let todayBytes = 0;
    let statCalls = 0;
    for (const dir of dirs) {
        if (!fs.existsSync(dir)) continue;
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
            const st = fs.statSync(path.join(dir, entry.name));
            statCalls++;
            if (st.mtimeMs >= dayStartMs) {
                todayBytes += entry.isFile() ? st.size : 8192;
            }
        }
    }
    return { todayBytes, statCalls };
}

function populateSyntheticHome(homeDir, filesPerDir, linesPerFile) {
    const dirs = [
        path.join(homeDir, '.claude', 'projects'),
        path.join(homeDir, '.codex', 'sessions'),
        path.join(homeDir, '.gemini', 'antigravity-cli', 'brain'),
    ];
    const lineObj = JSON.stringify({
        role: 'assistant',
        timestamp: Date.now(),
        prompt_excerpt: 'SELECT * FROM users WHERE auth_token = internal_secret_placeholder',
        tokens: 128,
    });
    const content = Array.from({ length: linesPerFile }, () => lineObj).join('\n') + '\n';
    for (const d of dirs) {
        fs.mkdirSync(d, { recursive: true });
        for (let i = 0; i < filesPerDir; i++) {
            fs.writeFileSync(path.join(d, `session_${i}.jsonl`), content, 'utf8');
        }
    }
    return Buffer.byteLength(content, 'utf8');
}

function run() {
    const baseTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wpoke-p9-'));
    const nowMs = Date.now();

    // Test across directory scales: 20, 40, 120, 240 files per directory
    const scales = [20, 40, 120, 240];
    const scalingResults = [];

    for (const filesPerDir of scales) {
        const homeDir = path.join(baseTmp, `scale_${filesPerDir}`);
        const fileSizeBytes = populateSyntheticHome(homeDir, filesPerDir, 80); // ~13KB per file

        const boundedLat = [];
        const unboundedLat = [];
        const jsonlLat = [];
        const iters = 30;

        let evalResult = null;
        let jsonlStats = null;
        for (let i = 0; i < iters; i++) {
            const t0 = performance.now();
            evalResult = evaluateLocalAiFocus(undefined, homeDir, nowMs);
            boundedLat.push(performance.now() - t0);

            const t1 = performance.now();
            unboundedStatScan(homeDir, nowMs);
            unboundedLat.push(performance.now() - t1);

            const t2 = performance.now();
            jsonlStats = fullJsonlScanBaseline(homeDir, nowMs);
            jsonlLat.push(performance.now() - t2);
        }

        const boundedStats = percentilesUs(boundedLat);
        const unboundedStats = percentilesUs(unboundedLat);
        const jsonlTiming = percentilesUs(jsonlLat);

        scalingResults.push({
            files_per_dir: filesPerDir,
            total_files: filesPerDir * 3,
            file_size_bytes: fileSizeBytes,
            bounded_metadata: {
                ...boundedStats,
                prompt_bytes_read: 0,
                focus_pct: evalResult.focusPct,
                estimated_tokens: evalResult.estimatedTokens,
                daily_coins_reward: evalResult.dailyCoinsReward,
            },
            unbounded_stat: unboundedStats,
            full_jsonl_parse: {
                ...jsonlTiming,
                prompt_bytes_read: jsonlStats.bytesRead,
                parsed_lines: jsonlStats.parsedLines,
            },
            speedup_vs_jsonl: Number((jsonlTiming.mean_us / boundedStats.mean_us).toFixed(2)),
        });
    }

    // Daily coin idempotency verification
    const idemHome = path.join(baseTmp, 'scale_40');
    const firstClaim = evaluateLocalAiFocus(undefined, idemHome, nowMs);
    const secondClaim = evaluateLocalAiFocus(firstClaim.todayKey, idemHome, nowMs);

    // KeystrokeFlowTracker zero-disk-IO benchmark (N = 10,000 windows)
    const tracker = new KeystrokeFlowTracker(6, 18);
    const flowLat = [];
    let lastSnapshot = null;
    for (let i = 0; i < 10_000; i++) {
        const t0 = performance.now();
        tracker.recordKeystrokes(24);
        lastSnapshot = tracker.evaluateWindow();
        flowLat.push(performance.now() - t0);
    }

    const report = {
        runtime: process.version,
        scaling_ablation: scalingResults,
        daily_reward_idempotency: {
            first_claim_coins: firstClaim.dailyCoinsReward,
            repeat_same_day_coins: secondClaim.dailyCoinsReward,
            focus_pct: firstClaim.focusPct,
            buff_active: firstClaim.buffActive,
        },
        flow_tracker_10k: {
            ...percentilesUs(flowLat),
            sample_snapshot: lastSnapshot,
        },
    };

    fs.writeFileSync(path.join(__dirname, 'bench_paper9.json'), JSON.stringify(report, null, 2));
    fs.rmSync(baseTmp, { recursive: true, force: true });
    console.log(JSON.stringify(report, null, 2));
}

run();
