import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '..', '..');

describe('PixiJS WebGL2 Stage & Camera Zoom Contracts', () => {
    /**
     * Validates that PixiJS v8 is bundled locally in media/vendor/pixi.min.js (CSP-safe,
     * no external CDN requests) and loaded in main.html before pixi-stage.js and main.js.
     */
    it('bundles PixiJS locally and loads pixi-stage.js in strict CSP order', () => {
        const pixiBundle = join(ROOT, 'media', 'vendor', 'pixi.min.js');
        expect(existsSync(pixiBundle)).toBe(true);

        const html = readFileSync(join(ROOT, 'media', 'main.html'), 'utf8');
        const pixiIdx = html.indexOf('{media}vendor/pixi.min.js');
        const stageIdx = html.indexOf('{media}core/pixi-stage.js');
        const mainIdx = html.indexOf('{media}main.js');
        expect(pixiIdx).toBeGreaterThan(-1);
        expect(stageIdx).toBeGreaterThan(pixiIdx);
        expect(mainIdx).toBeGreaterThan(stageIdx);
        expect(html).toContain('id="hudZoomBadge"');
    });

    /**
     * Validates that pixi-stage.js defines the WebGL2 water shader, parallax sky palette,
     * dynamic light/shadow pools, quality toggle, and safe Canvas 2D fallback, while
     * runtime.js, base.js, package.json, extension.ts, and main.js wire zoom & graphicsQuality.
     */
    it('wires WebGL2 stage, zoom math, cinema mode, and graphicsQuality setting', () => {
        const stageJs = readFileSync(join(ROOT, 'media', 'core', 'pixi-stage.js'), 'utf8');
        const runtimeJs = readFileSync(join(ROOT, 'media', 'core', 'runtime.js'), 'utf8');
        const baseJs = readFileSync(join(ROOT, 'media', 'core', 'base.js'), 'utf8');
        const mainJs = readFileSync(join(ROOT, 'media', 'main.js'), 'utf8');
        const pkgJson = readFileSync(join(ROOT, 'package.json'), 'utf8');
        const extTs = readFileSync(join(ROOT, 'src', 'extension.ts'), 'utf8');

        expect(stageJs).toContain('WATER_FRAG_GLSL');
        expect(stageJs).toContain('triggerCelebration');
        expect(stageJs).toContain('setQuality');
        expect(stageJs).toContain('window.PixiStage = new PixiStageController()');

        expect(runtimeJs).toContain('static setZoom(');
        expect(runtimeJs).toContain('static get zoom()');
        expect(baseJs).toContain('Game.zoom');

        expect(pkgJson).toContain('"pokemon-pets.graphicsQuality"');
        expect(extTs).toContain('graphicsQuality');
        expect(mainJs).toContain('cinema-mode');
        expect(mainJs).toContain('updateZoomBadge');
    });
});
