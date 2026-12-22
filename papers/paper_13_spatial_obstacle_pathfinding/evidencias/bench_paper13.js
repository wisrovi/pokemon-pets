const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');

const sandbox = {
    Game: {
        isArenaMode: false,
        getNaturalPondRect: () => null,
        getGroundMinY: () => 0,
    },
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../../../extension/media/core/navigation.js'), 'utf8'), sandbox);
const Navigation = vm.runInContext('Navigation', sandbox);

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

function buildScene() {
    const decors = [];
    // 85 water tiles, 42 fences, 32 plants, 19 lamps, 6 tall structures, 2 bridges
    for (let i = 0; i < 85; i++) {
        decors.push({ active: true, isWater: true, sortingLayer: -1, pos: { x: 160 + (i % 10) * 16, y: 16 + Math.floor(i / 10) * 16 }, size: { x: 16, y: 16 } });
    }
    for (let i = 0; i < 42; i++) {
        decors.push({ active: true, isWater: false, sortingLayer: 0, pos: { x: 16 + (i % 10) * 16, y: 96 + Math.floor(i / 10) * 16 }, size: { x: 16, y: 16 } });
    }
    for (let i = 0; i < 32; i++) {
        decors.push({ active: true, isPlant: true, sortingLayer: 0, pos: { x: 32 + (i % 8) * 16, y: 16 + Math.floor(i / 8) * 16 }, size: { x: 16, y: 32 } });
    }
    for (let i = 0; i < 19; i++) {
        decors.push({ active: true, isWater: false, sortingLayer: 0, pos: { x: 280 + (i % 5) * 32, y: 16 + Math.floor(i / 5) * 32 }, size: { x: 16, y: 32 } });
    }
    decors.push({ active: true, isBridge: true, sortingLayer: -0.5, pos: { x: 192, y: 48 }, size: { x: 16, y: 16 } });
    decors.push({ active: true, isBridge: true, sortingLayer: -0.5, pos: { x: 208, y: 48 }, size: { x: 16, y: 16 } });
    return decors;
}

function run() {
    const decors = buildScene();
    const entities = 12;
    const frames = 100;

    // 1. Ablation: Uncached per-entity obstacle rebuild vs Frame-cached obstacle indexing
    const uncachedLat = [];
    for (let f = 0; f < frames; f++) {
        const t0 = performance.now();
        for (let e = 0; e < entities; e++) {
            Navigation.getObstacleRects(decors, { allowWater: e % 4 === 0, allowFlying: e % 6 === 0 });
        }
        uncachedLat.push(performance.now() - t0);
    }

    const cachedLat = [];
    for (let f = 0; f < frames; f++) {
        const t0 = performance.now();
        // Rebuild 3 masks once per frame, then O(1) lookup per entity
        const land = Navigation.getObstacleRects(decors, { allowWater: false, allowFlying: false });
        const water = Navigation.getObstacleRects(decors, { allowWater: true, allowFlying: false });
        const flying = Navigation.getObstacleRects(decors, { allowWater: true, allowFlying: true });
        for (let e = 0; e < entities; e++) {
            const mask = (e % 6 === 0) ? flying : (e % 4 === 0) ? water : land;
            void mask.length;
        }
        cachedLat.push(performance.now() - t0);
    }

    const landRects = Navigation.getObstacleRects(decors, { allowWater: false, allowFlying: false });
    const waterRects = Navigation.getObstacleRects(decors, { allowWater: true, allowFlying: false });
    const flyingRects = Navigation.getObstacleRects(decors, { allowWater: true, allowFlying: true });

    // 2. A* pathfinding latency across 200 reachable queries (avoiding obstacle interiors)
    const astarLat = [];
    let pathsFound = 0;
    for (let i = 0; i < 200; i++) {
        const start = { x: 0, y: 0 };
        const goal = { x: 320 + (i % 5) * 16, y: 200 };
        const t0 = performance.now();
        const p = Navigation.findPath(start.x, start.y, goal.x, goal.y, 16, 16, 480, 240, landRects);
        astarLat.push(performance.now() - t0);
        if (Array.isArray(p) && p.length > 0) pathsFound++;
    }

    const uncachedStats = percentilesUs(uncachedLat);
    const cachedStats = percentilesUs(cachedLat);

    const report = {
        runtime: process.version,
        scene: {
            total_decorations: decors.length,
            land_obstacles: landRects.length,
            water_obstacles: waterRects.length,
            flying_obstacles: flyingRects.length,
            entities_per_frame: entities,
            frames_measured: frames,
        },
        ablation_obstacle_caching: {
            uncached_per_frame_us: uncachedStats,
            frame_cached_per_frame_us: cachedStats,
            calls_uncached: entities * frames,
            calls_cached: 3 * frames,
            call_reduction_pct: Number((((entities - 3) / entities) * 100).toFixed(2)),
            speedup: Number((uncachedStats.mean_us / cachedStats.mean_us).toFixed(2)),
        },
        astar_200_queries: {
            ...percentilesUs(astarLat),
            paths_found: pathsFound,
            success_rate_pct: Number(((pathsFound / 200) * 100).toFixed(2)),
        },
    };

    fs.writeFileSync(path.join(__dirname, 'bench_paper13.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
}

run();
