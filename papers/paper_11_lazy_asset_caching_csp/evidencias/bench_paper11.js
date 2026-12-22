const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

const { SpriteCache } = require(path.resolve(__dirname, '../../../extension/out/sprite-cache.js'));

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

async function run() {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wpoke-p11-'));
    const cache = new SpriteCache(tmp, 80);
    const fakePng = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.alloc(4096, 1)]);

    // 1. In-flight deduplication ablation: 20 concurrent requests for same sprite
    let fetchCalls = 0;
    const dedupFetcher = async () => {
        fetchCalls++;
        await new Promise(r => setTimeout(r, 5));
        return fakePng;
    };
    const concurrent = await Promise.all(
        Array.from({ length: 20 }, () => cache.ensureSpriteCached('ext_pikachu_cap', '0025', dedupFetcher))
    );

    // 2. Cache miss (write + evict) vs Cache hit (utimesSync) over 100 sprites with maxCachedSprites = 80
    const missLat = [];
    for (let i = 0; i < 100; i++) {
        const t0 = performance.now();
        await cache.ensureSpriteCached(`ext_mon_${i}`, String(100 + i), async () => fakePng);
        missLat.push(performance.now() - t0);
    }
    const afterEvictCount = cache.listCachedSprites().length;

    const hitLat = [];
    for (let i = 20; i < 100; i++) {
        const t0 = performance.now();
        await cache.ensureSpriteCached(`ext_mon_${i}`, String(100 + i), async () => { throw new Error('Should not fetch on hit'); });
        hitLat.push(performance.now() - t0);
    }

    // 3. Path-traversal sanitization check
    const travPath = cache.getCachedPath('../../etc/passwd');
    const resolvedInside = path.dirname(travPath) === cache.cacheDir;

    // 4. Real VSIX & Extended Pokedex metrics
    const vsixPath = path.resolve(__dirname, '../../../wpokemon-1.9.8.vsix');
    const extJsonPath = path.resolve(__dirname, '../../../extension/media/extended-pokedex.json');
    const vsixBytes = fs.existsSync(vsixPath) ? fs.statSync(vsixPath).size : 0;
    const extCatalog = JSON.parse(fs.readFileSync(extJsonPath, 'utf8'));
    const extSpeciesCount = Array.isArray(extCatalog)
        ? extCatalog.length
        : Array.isArray(extCatalog.species)
            ? extCatalog.species.length
            : Object.keys(extCatalog).length;

    const report = {
        runtime: process.version,
        inflight_dedup_20_concurrent: {
            requests: 20,
            actual_fetches: fetchCalls,
            all_resolved_same_path: concurrent.every(p => p === concurrent[0] && p !== null),
        },
        lru_eviction_ablation: {
            max_cached_sprites: 80,
            inserted_sprites: 100,
            retained_on_disk: afterEvictCount,
            evicted_count: 100 - afterEvictCount,
        },
        latency: {
            cold_miss_write_us: percentilesUs(missLat),
            warm_cache_hit_us: percentilesUs(hitLat),
        },
        security_and_packaging: {
            path_traversal_contained: resolvedInside,
            sanitized_basename: path.basename(travPath),
            vsix_bytes: vsixBytes,
            extended_catalog_entries: extSpeciesCount,
        },
    };

    fs.writeFileSync(path.join(__dirname, 'bench_paper11.json'), JSON.stringify(report, null, 2));
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(JSON.stringify(report, null, 2));
}

run().catch(err => { console.error(err); process.exit(1); });
