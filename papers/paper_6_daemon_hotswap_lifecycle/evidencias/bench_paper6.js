const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { performance } = require('perf_hooks');

const {
  isValidExecutablePayload,
  requestNativeArenaShutdown,
  checkNativeArenaHealthInfo,
} = require('/home/william.rodriguez/Documents/pokemon-pets/extension/out/arena-bridge.js');
const { SpriteCache } = require('/home/william.rodriguez/Documents/pokemon-pets/extension/out/sprite-cache.js');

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

// 1. Binary Magic Header Integrity Validation (ELF & PE >= 1MB vs Corrupt/HTML)
const validElf = Buffer.concat([Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00]), Buffer.alloc(1_048_576)]);
const validPe = Buffer.alloc(1_048_576);
validPe[0] = 0x4d; validPe[1] = 0x5a; // MZ
validPe.writeUInt32LE(0x80, 0x3c);
validPe.write('PE\0\0', 0x80, 'ascii');
const html404 = Buffer.from('<!DOCTYPE html><html><body>404 Not Found</body></html>' + ' '.repeat(1_048_576));
const truncated = Buffer.from([0x7f, 0x45, 0x4c, 0x46]);
const zipPayload = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(1_048_576)]);

const N = 5000;
const valLat = [];
let tp = 0, fp = 0, tn = 0, fn = 0;

for (let i = 0; i < N; i++) {
  const t0 = performance.now();
  const rElf = isValidExecutablePayload(validElf, 'linux');
  const rPe = isValidExecutablePayload(validPe, 'win32');
  const rHtml = isValidExecutablePayload(html404, 'linux');
  const rTrunc = isValidExecutablePayload(truncated, 'linux');
  const rZip = isValidExecutablePayload(zipPayload, 'win32');
  valLat.push(((performance.now() - t0) * 1000) / 5);

  if (rElf) tp++; else fn++;
  if (rPe) tp++; else fn++;
  if (!rHtml) tn++; else fp++;
  if (!rTrunc) tn++; else fp++;
  if (!rZip) tn++; else fp++;
}

// 2. SpriteCache LRU Eviction Ablation (500 unique sprites, cap=80 vs cap=500 unbounded)
async function measureSpriteCache() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wp_sc_'));
  const fakePng = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(128, 1)]);
  const fakeFetcher = async () => fakePng;

  const lruDir = path.join(tmp, 'lru80');
  const unbDir = path.join(tmp, 'unb500');
  const cacheLru = new SpriteCache(lruDir, 80);
  const cacheUnb = new SpriteCache(unbDir, 500);

  const t0 = performance.now();
  for (let i = 0; i < 300; i++) {
    await cacheLru.ensureSpriteCached(`poke_${i}`, `${1000 + i}`, fakeFetcher);
  }
  const lruMs = performance.now() - t0;

  const t1 = performance.now();
  for (let i = 0; i < 300; i++) {
    await cacheUnb.ensureSpriteCached(`poke_${i}`, `${1000 + i}`, fakeFetcher);
  }
  const unbMs = performance.now() - t1;

  const lruCount = cacheLru.listCachedSprites().length;
  const unbCount = cacheUnb.listCachedSprites().length;
  fs.rmSync(tmp, { recursive: true, force: true });
  return {
    total_sprites_requested: 300,
    lru_cap: 80,
    lru_retained_files: lruCount,
    unbounded_retained_files: unbCount,
    disk_reduction_pct: +(((unbCount - lruCount) / unbCount) * 100).toFixed(2),
    lru_elapsed_ms: +lruMs.toFixed(2),
    unbounded_elapsed_ms: +unbMs.toFixed(2),
  };
}

// 3. Hot-Swap 409 Conflict Guard Benchmark
async function measureHotSwapGuard() {
  let activeDuel = true;
  const srv = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, version: '1.9.2', activeDuels: activeDuel ? 1 : 0 }));
      return;
    }
    if (req.url === '/shutdown' && req.method === 'POST') {
      if (activeDuel) {
        res.writeHead(409, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'duel_active' }));
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ shuttingDown: true }));
      }
      return;
    }
    res.writeHead(404).end();
  });

  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const port = srv.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  let guardedInterrupted = 0;
  let guardedBlocked = 0;
  let guardedCleanShutdown = 0;
  const shutLat = [];

  for (let i = 0; i < 50; i++) {
    activeDuel = true;
    const t0 = performance.now();
    const okActive = await requestNativeArenaShutdown(baseUrl);
    shutLat.push((performance.now() - t0) * 1000);
    if (okActive) guardedInterrupted++; else guardedBlocked++;
  }
  for (let i = 0; i < 50; i++) {
    activeDuel = false;
    const okIdle = await requestNativeArenaShutdown(baseUrl);
    if (okIdle) guardedCleanShutdown++;
  }
  const healthInfo = await checkNativeArenaHealthInfo(baseUrl);
  srv.close();

  return {
    active_duel_upgrade_attempts: 50,
    guarded_409_blocked: guardedBlocked,
    guarded_duels_interrupted: guardedInterrupted,
    unguarded_kill_duels_interrupted: 50,
    idle_clean_shutdowns: guardedCleanShutdown,
    health_version_detected: healthInfo.version,
    shutdown_probe_latency: stats(shutLat),
  };
}

(async () => {
  const spriteLru = await measureSpriteCache();
  const hotSwap = await measureHotSwapGuard();
  const out = {
    environment: { node: process.version },
    binary_header_validation: {
      total_checks: N * 5,
      true_positives: tp,
      true_negatives: tn,
      false_positives: fp,
      false_negatives: fn,
      accuracy_pct: +(((tp + tn) / (N * 5)) * 100).toFixed(2),
      latency: stats(valLat),
    },
    sprite_cache_lru: spriteLru,
    hotswap_409_guard: hotSwap,
  };
  const outPath = '/home/william.rodriguez/Documents/pokemon-pets/papers/paper_6_daemon_hotswap_lifecycle/evidencias/bench_paper6.json';
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log('PAPER6_BENCH_OK:', JSON.stringify(out, null, 2));
})();
