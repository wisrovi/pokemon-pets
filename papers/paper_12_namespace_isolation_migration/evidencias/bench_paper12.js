const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

const { migrateLegacySaveIfNeeded, findLegacyStorageDir } = require(path.resolve(__dirname, '../../../extension/out/legacy-migration.js'));
const { SaveManager, HARD_CAP_POKEMONS } = require(path.resolve(__dirname, '../../../extension/out/save-manager.js'));

function percentilesMs(samplesMs) {
    const s = [...samplesMs].sort((a, b) => a - b);
    const mean = s.reduce((a, b) => a + b, 0) / s.length;
    return {
        mean_ms: Number(mean.toFixed(3)),
        p50_ms: Number(s[Math.floor(s.length * 0.5)].toFixed(3)),
        p95_ms: Number(s[Math.floor(s.length * 0.95)].toFixed(3)),
        p99_ms: Number(s[Math.floor(s.length * 0.99)].toFixed(3)),
    };
}

function run() {
    const baseTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wpoke-p12-'));
    const realSamplePath = '/home/william.rodriguez/Desktop/p/pokemon-pets-save-20261221.json';
    const sampleRaw = fs.existsSync(realSamplePath)
        ? fs.readFileSync(realSamplePath, 'utf8')
        : JSON.stringify({
            version: 1,
            money: 712183,
            pets: Array.from({ length: 12 }, (_, i) => ({ name: `Pet${i}`, specie: 'Pikachu', color: 'generation 1', form: 'Pikachu', sprite: 'pikachu', spriteSize: 32, candyFed: 0, hp: 50, stamina: 50, friendship: 100, nature: 'Curious', isShiny: false })),
            decoration: Array.from({ length: 184 }, (_, i) => ({ x: (i % 16) * 16 + 16, y: Math.floor(i / 16) * 16, category: 'FENCES', name: 'OBJECT_01' })),
            plants: Array.from({ length: 30 }, (_, i) => ({ x: (i % 6) * 16 + 32, y: Math.floor(i / 6) * 16, plantId: 'razz_berry_plant', phase: 2, phaseStartTime: new Date().toISOString() })),
            inventory: { razz_berry: 6716, maranga_berry: 35, oran_berry: 7375 },
        });
    const sampleObj = JSON.parse(sampleRaw);

    // 1. Measure 100 fresh legacy migrations + SaveManager validation
    const migLat = [];
    let lastCounts = null;
    for (let i = 0; i < 100; i++) {
        const root = path.join(baseTmp, `m_${i}`);
        const legacyDir = path.join(root, 'Anasfiguigui.pokemon-pets');
        const targetDir = path.join(root, 'wpipe.wpokemon');
        fs.mkdirSync(legacyDir, { recursive: true });
        fs.writeFileSync(path.join(legacyDir, 'save.json'), sampleRaw, 'utf8');

        const t0 = performance.now();
        const res = migrateLegacySaveIfNeeded(targetDir);
        const mgr = new SaveManager(targetDir);
        mgr.maxPokemon = HARD_CAP_POKEMONS;
        mgr.loadGame();
        migLat.push(performance.now() - t0);

        if (!res.migrated) throw new Error('Expected migration to succeed');
        lastCounts = {
            pets: mgr.save.pets.length,
            decorations: mgr.save.decoration.length,
            plants: mgr.save.plants.length,
            money: mgr.save.money,
        };
    }

    // 2. Non-destructive skip when target already exists
    const existingDir = path.join(baseTmp, 'm_0', 'wpipe.wpokemon');
    const skipRes = migrateLegacySaveIfNeeded(existingDir);

    // 3. Static audit of extension/package.json namespace isolation
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../extension/package.json'), 'utf8'));
    const propKeys = Object.keys(pkg.contributes.configuration.properties);
    const cmdIds = pkg.contributes.commands.map(c => c.command);
    const viewIds = pkg.contributes.views.explorer.map(v => v.id);
    const legacyCollisions = [
        ...propKeys.filter(k => k.startsWith('pokemon-pets.')),
        ...cmdIds.filter(c => c.startsWith('pokemon-pets.')),
        ...viewIds.filter(v => v === 'pokemon-pets'),
    ];

    const report = {
        runtime: process.version,
        migration_100_cycles: {
            ...percentilesMs(migLat),
            input_counts: {
                pets: sampleObj.pets.length,
                decorations: sampleObj.decoration.length,
                plants: sampleObj.plants.length,
                money: sampleObj.money,
            },
            preserved_counts: lastCounts,
            lossless_pct: (
                lastCounts.pets === sampleObj.pets.length &&
                lastCounts.decorations === sampleObj.decoration.length &&
                lastCounts.plants === sampleObj.plants.length &&
                lastCounts.money === sampleObj.money
            ) ? 100.0 : 0.0,
        },
        non_destructive_skip_on_existing: skipRes.migrated === false,
        namespace_isolation: {
            config_properties_count: propKeys.length,
            commands_count: cmdIds.length,
            explorer_views: viewIds,
            legacy_namespace_collisions: legacyCollisions.length,
            hard_cap_pokemon: HARD_CAP_POKEMONS,
        },
    };

    fs.writeFileSync(path.join(__dirname, 'bench_paper12.json'), JSON.stringify(report, null, 2));
    fs.rmSync(baseTmp, { recursive: true, force: true });
    console.log(JSON.stringify(report, null, 2));
}

run();
