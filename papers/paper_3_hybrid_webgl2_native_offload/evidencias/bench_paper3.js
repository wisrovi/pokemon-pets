const fs = require('fs');
const os = require('os');
const path = require('path');
const { performance } = require('perf_hooks');
const { execSync } = require('child_process');

const { checkNativeArenaHealth } = require('/home/william.rodriguez/Documents/pokemon-pets/extension/out/arena-bridge.js');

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

async function measureNativeDaemon() {
  const baseUrl = 'http://127.0.0.1:47840';
  const lats = [];
  let healthy = false;
  for (let i = 0; i < 40; i++) {
    const t0 = performance.now();
    const ok = await checkNativeArenaHealth(baseUrl);
    lats.push(performance.now() - t0);
    if (ok) healthy = true;
  }
  let rssKb = null;
  try {
    const out = execSync("ps -C wpokemon-arena -o rss= 2>/dev/null | head -n 1", { encoding: 'utf8' }).trim();
    if (out) rssKb = parseInt(out, 10);
  } catch {}
  return {
    baseUrl,
    healthy,
    rss_kb: rssKb,
    rss_mb: rssKb ? +(rssKb / 1024).toFixed(2) : null,
    health_check_latency: stats(lats),
  };
}

function measureRendererInChrome() {
  const tmpHtml = path.join(os.tmpdir(), 'wp_bench3_render.html');
  const html = `<!doctype html><html><body>
<canvas id="c2d" width="960" height="540"></canvas>
<canvas id="cgl" width="960" height="540"></canvas>
<script>
function bench2D(entities, particles, frames) {
  const cv = document.getElementById('c2d');
  const ctx = cv.getContext('2d');
  const times = [];
  for (let f = 0; f < frames; f++) {
    const t0 = performance.now();
    ctx.clearRect(0, 0, 960, 540);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 960, 540);
    for (let i = 0; i < entities; i++) {
      const x = (i * 37 + f * 3) % 920;
      const y = (i * 23 + f * 2) % 500;
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x, y, 32, 32);
    }
    for (let p = 0; p < particles; p++) {
      ctx.fillStyle = 'rgba(250,204,21,0.6)';
      ctx.beginPath();
      ctx.arc((p * 19 + f * 5) % 960, (p * 13 + f * 4) % 540, 3, 0, 6.28);
      ctx.fill();
    }
    times.push(performance.now() - t0);
  }
  return times;
}

function benchWebGL2(entities, particles, frames) {
  const cv = document.getElementById('cgl');
  const gl = cv.getContext('webgl2');
  if (!gl) return null;
  const vs = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(vs, '#version 300 es\\nin vec2 aPos;\\nvoid main(){gl_Position=vec4(aPos,0.0,1.0);gl_PointSize=4.0;}');
  gl.compileShader(vs);
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(fs, '#version 300 es\\nprecision mediump float;out vec4 o;void main(){o=vec4(0.22,0.74,0.97,1.0);}');
  gl.compileShader(fs);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  gl.useProgram(prog);
  const count = entities * 6 + particles;
  const data = new Float32Array(count * 2);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const times = [];
  for (let f = 0; f < frames; f++) {
    const t0 = performance.now();
    for (let i = 0; i < count; i++) {
      data[i * 2] = (((i * 37 + f) % 1000) / 500) - 1;
      data[i * 2 + 1] = (((i * 23 + f) % 1000) / 500) - 1;
    }
    gl.clearColor(0.05, 0.08, 0.14, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    gl.drawArrays(gl.POINTS, 0, count);
    gl.finish();
    times.push(performance.now() - t0);
  }
  return times;
}

const scenarios = [
  { name: 'light_20e_50p', e: 20, p: 50 },
  { name: 'medium_60e_200p', e: 60, p: 200 },
  { name: 'heavy_150e_500p', e: 150, p: 500 },
  { name: 'stealth_20e_0p', e: 20, p: 0 },
];
const out = {};
for (const sc of scenarios) {
  out[sc.name] = {
    canvas2d_ms: bench2D(sc.e, sc.p, 120),
    webgl2_ms: benchWebGL2(sc.e, sc.p, 120),
  };
}
document.body.setAttribute('data-bench', JSON.stringify(out));
</script></body></html>`;
  fs.writeFileSync(tmpHtml, html);
  const dom = execSync(`google-chrome --headless --use-gl=angle --use-angle=swiftshader --enable-webgl --dump-dom "file://${tmpHtml}" 2>/dev/null`, { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
  fs.unlinkSync(tmpHtml);
  const m = dom.match(/data-bench="([^"]+)"/);
  if (!m) throw new Error('Failed to read Chrome benchmark output');
  const raw = JSON.parse(m[1].replace(/&quot;/g, '"'));
  const summary = {};
  for (const [k, v] of Object.entries(raw)) {
    summary[k] = {
      canvas2d: stats(v.canvas2d_ms),
      webgl2: v.webgl2_ms ? stats(v.webgl2_ms) : null,
    };
  }
  return summary;
}

(async () => {
  const daemon = await measureNativeDaemon();
  const renderBench = measureRendererInChrome();
  const out = {
    environment: { node: process.version, cpus: os.cpus().length },
    native_arena_daemon: daemon,
    renderer_ablation_chrome: renderBench,
  };
  const outPath = '/home/william.rodriguez/Documents/pokemon-pets/papers/paper_3_hybrid_webgl2_native_offload/evidencias/bench_paper3.json';
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log('PAPER3_BENCH_OK:', outPath);
  console.log(JSON.stringify(out, null, 2));
})();
