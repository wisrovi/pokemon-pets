const fs = require('fs');
const http = require('http');
const { performance } = require('perf_hooks');
const { execSync } = require('child_process');

const {
  hideNativeArena,
  routeDuel,
} = require('/home/william.rodriguez/Documents/pokemon-pets/extension/out/arena-bridge.js');

function stats(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const n = s.length;
  const mean = s.reduce((a, b) => a + b, 0) / n;
  return {
    n,
    mean_ms: +mean.toFixed(3),
    p50_ms: +s[Math.floor(n * 0.50)].toFixed(3),
    p95_ms: +s[Math.floor(n * 0.95)].toFixed(3),
    p99_ms: +s[Math.floor(n * 0.99)].toFixed(3),
  };
}

function advanceRevealStep(clicks, targetScale = 1.0) {
  if (clicks < 0) clicks = 0;
  if (clicks > 5) clicks = 0;
  if (targetScale < 0.75 || targetScale > 2.2) targetScale = 1.0;
  const t = clicks / 5.0;
  const scale = +(0.50 + t * (targetScale - 0.50)).toFixed(3);
  const opacity = +(0.15 + t * (1.0 - 0.15)).toFixed(3);
  const hudAlpha = +(0.20 + t * 0.80).toFixed(3);
  return { clicks, scale, opacity, hudAlpha };
}

function initOverlayState(duelOpacity, targetScale = 1.0) {
  const initialClicks = duelOpacity >= 0.99 ? 5 : 0;
  return advanceRevealStep(initialClicks, targetScale);
}

async function run() {
  const revealCurve = [];
  for (let c = 0; c <= 6; c++) {
    revealCurve.push({ input_click: c, ...advanceRevealStep(c, 1.0) });
  }

  let goTestPassed = false;
  let goTestDurationSec = null;
  try {
    const outGo = execSync('cd /home/william.rodriguez/Documents/pokemon-pets/arena-native && go test -v -count=1 .', { encoding: 'utf8' });
    goTestPassed = outGo.includes('PASS');
    const m = outGo.match(/ok\s+wpokemon-arena\s+([0-9.]+)s/);
    if (m) goTestDurationSec = parseFloat(m[1]);
  } catch {}

  const srv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      if (req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, version: '1.9.3' }));
        return;
      }
      if (req.url === '/hide' || req.url === '/duel/hide' || req.url === '/duel/start') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ accepted: true }));
        return;
      }
      res.writeHead(404).end();
    });
  });

  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const port = srv.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const hideLat = [];
  for (let i = 0; i < 60; i++) {
    const t0 = performance.now();
    await hideNativeArena(baseUrl);
    hideLat.push(performance.now() - t0);
  }

  const stealthLat = [];
  const fullOpacityLat = [];
  let fallbackCount = 0;
  for (let i = 0; i < 40; i++) {
    const t0 = performance.now();
    await routeDuel({
      nativeArenaUrl: baseUrl,
      payload: {
        duelId: `stealth_${i}`,
        opacity: 0.15,
        spriteScale: 0.50,
        stealth: true,
        left: { species: 'pikachu', level: 12 },
        right: { species: 'eevee', level: 12 },
      },
      postToFarm: () => { fallbackCount++; },
    });
    stealthLat.push(performance.now() - t0);

    const t1 = performance.now();
    await routeDuel({
      nativeArenaUrl: baseUrl,
      payload: {
        duelId: `full_${i}`,
        opacity: 1.0,
        spriteScale: 1.0,
        stealth: false,
        left: { species: 'pikachu', level: 12 },
        right: { species: 'eevee', level: 12 },
      },
      postToFarm: () => { fallbackCount++; },
    });
    fullOpacityLat.push(performance.now() - t1);
  }

  srv.close();
  const offlineStart = performance.now();
  await routeDuel({
    nativeArenaUrl: `http://127.0.0.1:${port}`,
    payload: {
      duelId: 'offline_1',
      opacity: 0.15,
      spriteScale: 0.50,
      stealth: true,
      left: { species: 'pikachu', level: 12 },
      right: { species: 'eevee', level: 12 },
    },
    postToFarm: () => { fallbackCount++; },
  });
  const offlineFallbackMs = +(performance.now() - offlineStart).toFixed(3);

  const out = {
    environment: { node: process.version },
    progressive_reveal_steps: revealCurve,
    ablation_init_modes: {
      stealth_first_default: {
        ...initOverlayState(0.15, 1.0),
        clicks_to_full: 5,
        route_latency: stats(stealthLat),
      },
      non_stealth_override: {
        ...initOverlayState(1.0, 1.0),
        clicks_to_full: 0,
        route_latency: stats(fullOpacityLat),
      },
      offline_fallback: {
        fallback_invoked: fallbackCount,
        latency_ms: offlineFallbackMs,
      },
    },
    go_endpoint_test_passed: goTestPassed,
    go_endpoint_test_duration_s: goTestDurationSec,
    hide_native_arena_latency: stats(hideLat),
  };

  const outPath = '/home/william.rodriguez/Documents/pokemon-pets/papers/paper_7_stealth_progressive_disclosure/evidencias/bench_paper7.json';
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log('PAPER7_BENCH_V2_OK:', JSON.stringify(out, null, 2));
}

run();
