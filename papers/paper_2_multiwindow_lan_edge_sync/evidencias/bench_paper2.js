const fs = require('fs');
const os = require('os');
const path = require('path');
const { performance } = require('perf_hooks');
const { fork } = require('child_process');

const { SaveLock } = require('/home/william.rodriguez/Documents/pokemon-pets/extension/out/save-lock.js');
const { LanP2PService } = require('/home/william.rodriguez/Documents/pokemon-pets/extension/out/lan-p2p.js');

if (process.argv[2] === '--child') {
  const { savePath, lockDir, useLock, iterations, workerId } = JSON.parse(process.argv[3]);
  (async () => {
    const lock = useLock ? new SaveLock(lockDir, `proc_${workerId}`) : null;
    let acquisitions = 0;
    let lockWaitMs = 0;
    let readErrors = 0;
    for (let i = 0; i < iterations; i++) {
      if (lock) {
        const t0 = performance.now();
        let acquired = false;
        while (!acquired) {
          acquired = lock.tryAcquire ? lock.tryAcquire(5000) : lock.acquire(5000);
          if (!acquired) await new Promise((r) => setTimeout(r, 1));
        }
        lockWaitMs += performance.now() - t0;
        acquisitions++;
        try {
          const data = JSON.parse(fs.readFileSync(savePath, 'utf8'));
          data.coins += 1;
          const tmpW = `${savePath}.${process.pid}.tmp`;
          fs.writeFileSync(tmpW, JSON.stringify(data));
          fs.renameSync(tmpW, savePath);
        } finally {
          lock.release();
        }
      } else {
        try {
          const data = JSON.parse(fs.readFileSync(savePath, 'utf8'));
          await new Promise((r) => setTimeout(r, 1));
          data.coins += 1;
          fs.writeFileSync(savePath, JSON.stringify(data));
        } catch {
          readErrors++;
        }
      }
    }
    if (process.send) process.send({ acquisitions, lockWaitMs, readErrors });
    process.exit(0);
  })();
} else {
  function runProcessPool(concurrency, iterations, useLock) {
    return new Promise((resolve, reject) => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wp_lock_'));
      const savePath = path.join(tmp, 'save.json');
      const lockDir = path.join(tmp, 'save.lock');
      fs.writeFileSync(savePath, JSON.stringify({ coins: 0 }));

      const t0 = performance.now();
      let done = 0;
      let totalWaitMs = 0;
      let totalReadErrors = 0;
      for (let w = 0; w < concurrency; w++) {
        const payload = JSON.stringify({ savePath, lockDir, useLock, iterations, workerId: w });
        const cp = fork(__filename, ['--child', payload], { stdio: 'inherit' });
        cp.on('message', (msg) => {
          totalWaitMs += msg.lockWaitMs || 0;
          totalReadErrors += msg.readErrors || 0;
        });
        cp.on('error', reject);
        cp.on('exit', (code) => {
          if (code !== 0) return reject(new Error(`Child process exited ${code}`));
          done++;
          if (done === concurrency) {
            const elapsedMs = performance.now() - t0;
            let finalCoins = -1;
            let jsonCorrupted = false;
            try {
              const parsed = JSON.parse(fs.readFileSync(savePath, 'utf8'));
              finalCoins = parsed.coins;
            } catch {
              jsonCorrupted = true;
            }
            const expected = concurrency * iterations;
            const lostUpdates = jsonCorrupted ? expected : expected - finalCoins;
            fs.rmSync(tmp, { recursive: true, force: true });
            resolve({
              concurrency,
              use_lock: useLock,
              expected_updates: expected,
              persisted_updates: finalCoins,
              lost_updates: lostUpdates,
              lost_rate_pct: +((lostUpdates / expected) * 100).toFixed(2),
              read_errors: totalReadErrors,
              json_corrupted: jsonCorrupted,
              elapsed_ms: +elapsedMs.toFixed(2),
              mean_lock_wait_ms: useLock ? +(totalWaitMs / expected).toFixed(3) : 0,
            });
          }
        });
      }
    });
  }

  async function measureDeltaVsFull() {
    const sizes = [10, 50, 150];
    const results = [];
    for (const nPets of sizes) {
      const fullState = {
        version: 4,
        coins: 4250,
        streakDays: 14,
        pets: Array.from({ length: nPets }, (_, i) => ({
          id: `pet_${i}`,
          species: 'pikachu',
          name: `Sparky_${i}`,
          level: 12 + (i % 30),
          xp: 340 + i,
          hunger: 85,
          friendship: 70,
          x: 120 + (i % 10) * 40,
          y: 200 + Math.floor(i / 10) * 40,
        })),
        decorations: Array.from({ length: Math.min(40, nPets) }, (_, i) => ({
          id: `dec_${i}`,
          type: 'berry_tree',
          x: i * 32,
          y: 96,
        })),
      };
      const deltaPayload = {
        trainerId: 'trainer_alpha',
        ts: Date.now(),
        delta: { coins: 4265, xpGain: 15, lastCommitHash: 'a1b2c3d' },
      };
      const fullBytes = Buffer.byteLength(JSON.stringify(fullState), 'utf8');
      const deltaBytes = Buffer.byteLength(JSON.stringify(deltaPayload), 'utf8');
      results.push({
        pet_count: nPets,
        full_state_bytes: fullBytes,
        delta_payload_bytes: deltaBytes,
        bandwidth_reduction_pct: +(((fullBytes - deltaBytes) / fullBytes) * 100).toFixed(2),
      });
    }
    return results;
  }

  async function measureLanP2P() {
    const portHub = 47955;
    const hub = new LanP2PService(() => ({ trainerId: 'hub_bench', displayName: 'HubBench', teamCode: 'BENCH' }), async () => ({}), () => {});
    await hub.tryStartOrAttachHub(portHub);
    const peerA = new LanP2PService(() => ({ trainerId: 'peer_a', displayName: 'PeerA', teamCode: 'BENCH' }), async () => ({ status: 'ok' }), () => {});
    const peerB = new LanP2PService(() => ({ trainerId: 'peer_b', displayName: 'PeerB', teamCode: 'BENCH' }), async () => ({ status: 'ok' }), () => {});
    await peerA.tryStartOrAttachHub(portHub);
    await peerB.tryStartOrAttachHub(portHub);

    const lats = [];
    for (let i = 0; i < 30; i++) {
      const t0 = performance.now();
      await fetch(`http://127.0.0.1:${portHub}/lan/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trainerId: 'peer_a', displayName: 'PeerA', teamCode: 'BENCH', port: 47956 }),
      });
      lats.push(performance.now() - t0);
    }
    const sorted = [...lats].sort((a, b) => a - b);
    const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
    try { hub.stop?.(); peerA.stop?.(); peerB.stop?.(); } catch {}
    return {
      trials: sorted.length,
      mean_ms: +mean.toFixed(3),
      p50_ms: +sorted[Math.floor(sorted.length * 0.5)].toFixed(3),
      p95_ms: +sorted[Math.floor(sorted.length * 0.95)].toFixed(3),
      max_ms: +sorted[sorted.length - 1].toFixed(3),
    };
  }

  (async () => {
    const lockAblation = [];
    for (const c of [2, 4, 8]) {
      lockAblation.push(await runProcessPool(c, 35, true));
      lockAblation.push(await runProcessPool(c, 35, false));
    }
    const deltaVsFull = await measureDeltaVsFull();
    const lanLatency = await measureLanP2P();

    const out = {
      environment: { node: process.version, cpus: os.cpus().length },
      lock_ablation: lockAblation,
      delta_vs_full_sync: deltaVsFull,
      lan_hub_heartbeat_latency: lanLatency,
    };
    const outPath = '/home/william.rodriguez/Documents/pokemon-pets/papers/paper_2_multiwindow_lan_edge_sync/evidencias/bench_paper2.json';
    fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
    console.log('PAPER2_BENCH_OK:', outPath);
    console.log(JSON.stringify(out, null, 2));
    process.exit(0);
  })();
}
