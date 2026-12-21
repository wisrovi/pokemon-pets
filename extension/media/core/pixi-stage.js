/**
 * PixiJS v8 WebGL2 Stage for wPokemon Garden.
 * Purely visual GPU layer: 3-layer 2.5D parallax sky & hills, sun/moon + god rays,
 * shooting stars, post-rain rainbow, distant cloud lightning, cobblestone paths,
 * swaying tall grass, GLSL water pond with shore/lily pads/reflections, dynamic shadows,
 * chimney smoke, waving gym banner, nocturnal additive lighting, GPU weather splashes,
 * pollen motes, winter frost vignette, and productivity celebration bursts.
 */
(function () {
    'use strict';

    const WATER_FRAG_GLSL = `
        in vec2 vTextureCoord;
        out vec4 finalColor;
        uniform sampler2D uTexture;
        uniform float uTime;
        uniform float uNight;
        uniform vec3 uSkyTint;

        void main() {
            vec2 uv = vTextureCoord;
            float wave1 = sin(uv.y * 28.0 + uTime * 2.4) * 0.008;
            float wave2 = cos(uv.x * 22.0 - uTime * 1.9) * 0.006;
            vec2 warped = uv + vec2(wave1 + wave2, wave2 * 0.6);

            vec4 base = texture(uTexture, clamp(warped, 0.0, 1.0));
            float shimmer = smoothstep(0.72, 0.98, sin(uv.x * 42.0 + uTime * 3.1) * cos(uv.y * 30.0 - uTime * 2.2));
            vec3 waterCol = mix(base.rgb, uSkyTint, 0.24);
            waterCol += vec3(0.45, 0.62, 0.78) * shimmer * (0.35 - uNight * 0.18);
            finalColor = vec4(waterCol, base.a);
        }
    `;

    const ELEMENTAL_AURAS = [
        { keys: ['charmander', 'charmeleon', 'charizard', 'vulpix', 'ninetales', 'growlithe', 'arcanine', 'ponyta', 'flareon', 'moltres', 'cyndaquil', 'torchic', 'chimchar', 'scorbunny'], color: 0xfb923c },
        { keys: ['pikachu', 'raichu', 'magnemite', 'voltorb', 'electabuzz', 'jolteon', 'zapdos', 'mareep', 'ampharos', 'luxray'], color: 0xfacc15 },
        { keys: ['squirtle', 'wartortle', 'blastoise', 'psyduck', 'poliwag', 'magikarp', 'gyarados', 'lapras', 'vaporeon', 'totodile', 'mudkip', 'piplup', 'froakie'], color: 0x38bdf8 },
        { keys: ['bulbasaur', 'ivysaur', 'venusaur', 'oddish', 'bellsprout', 'chikorita', 'treecko', 'turtwig', 'snivy', 'rowlet'], color: 0x4ade80 },
    ];

    function getElementalColor(specie) {
        if (!specie) { return null; }
        const s = String(specie).toLowerCase();
        for (const group of ELEMENTAL_AURAS) {
            if (group.keys.some(k => s.includes(k))) { return group.color; }
        }
        return null;
    }

    function createRadialGlowTexture(size = 128, inner = 'rgba(255, 224, 150, 0.9)', mid = 'rgba(255, 180, 90, 0.32)') {
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        const half = size / 2;
        const g = ctx.createRadialGradient(half, half, 2, half, half, half);
        g.addColorStop(0, inner);
        g.addColorStop(0.45, mid);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
        return PIXI.Texture.from(c);
    }

    function createSoftShadowTexture() {
        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 32;
        const ctx = c.getContext('2d');
        const g = ctx.createRadialGradient(32, 16, 2, 32, 16, 30);
        g.addColorStop(0, 'rgba(8, 15, 28, 0.42)');
        g.addColorStop(0.65, 'rgba(8, 15, 28, 0.18)');
        g.addColorStop(1, 'rgba(8, 15, 28, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 32);
        return PIXI.Texture.from(c);
    }

    function createWaterBaseTexture() {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 128;
        const ctx = c.getContext('2d');
        const g = ctx.createLinearGradient(0, 0, 0, 128);
        g.addColorStop(0, '#38bdf8');
        g.addColorStop(0.5, '#0ea5e9');
        g.addColorStop(1, '#0369a1');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 128);
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.28)';
        ctx.lineWidth = 2;
        for (let y = 14; y < 120; y += 22) {
            ctx.beginPath();
            ctx.moveTo(10, y);
            ctx.quadraticCurveTo(64, y - 6, 128, y);
            ctx.quadraticCurveTo(192, y + 6, 246, y);
            ctx.stroke();
        }
        return PIXI.Texture.from(c);
    }

    function getSkyPalette(hour) {
        if (hour >= 5 && hour < 7.5) {
            return { top: 0x3b2f63, bottom: 0xf9a8d4, tint: [0.98, 0.72, 0.76], night: 0.28, dawnDusk: 0.85 };
        }
        if (hour >= 7.5 && hour < 17) {
            return { top: 0x38bdf8, bottom: 0xdbeafe, tint: [0.68, 0.88, 0.99], night: 0.0, dawnDusk: 0.0 };
        }
        if (hour >= 17 && hour < 20) {
            return { top: 0x312e81, bottom: 0xfb923c, tint: [0.95, 0.58, 0.36], night: 0.38, dawnDusk: 0.9 };
        }
        return { top: 0x070b1e, bottom: 0x1e293b, tint: [0.16, 0.24, 0.42], night: 0.72, dawnDusk: 0.0 };
    }

    class PixiStageController {
        #bgApp = null;
        #fxApp = null;
        #enabled = false;
        #quality = 'high';
        #initStarted = false;
        #time = 0;

        // Sky & Atmosphere
        #skyGraphics = null;
        #stars = [];
        #clouds = [];
        #shootingStar = null;
        #lastWeatherMode = 'clear';
        #rainbowLife = 0;
        #cloudLightningAlpha = 0;

        // Terrain & Water
        #terrainGraphics = null;
        #waterSprite = null;
        #waterFilter = null;
        #grassTufts = [];
        #shadowLayer = null;
        #shadowPool = [];

        // FX Layer
        #lightLayer = null;
        #lightPool = [];
        #detailLayer = null;
        #smokePuffs = [];
        #weatherLayer = null;
        #weatherParticles = [];
        #splashes = [];
        #pollen = [];
        #auraMotes = [];
        #burstLayer = null;
        #bursts = [];
        #vignetteGraphics = null;

        #glowTex = null;
        #shinyGlowTex = null;
        #shadowTex = null;

        get enabled() { return this.#enabled; }
        get quality() { return this.#quality; }

        setQuality(q) {
            this.#quality = q === 'eco' ? 'eco' : 'high';
            const bgEl = document.getElementById('pixiBgCanvas');
            const fxEl = document.getElementById('pixiFxCanvas');
            const show = this.#enabled && this.#quality === 'high';
            if (bgEl) { bgEl.style.display = show ? 'block' : 'none'; }
            if (fxEl) { fxEl.style.display = show ? 'block' : 'none'; }
        }

        async init() {
            if (this.#initStarted) { return; }
            this.#initStarted = true;
            if (typeof PIXI === 'undefined') { return; }

            const host = document.getElementById('background');
            if (!host) { return; }

            try {
                const gs = (typeof Game !== 'undefined' && Game.scale) ? Game.scale : 2;
                const w = Math.max(120, Math.ceil(window.innerWidth / gs));
                const h = Math.max(120, Math.ceil(window.innerHeight / gs));

                this.#bgApp = new PIXI.Application();
                await this.#bgApp.init({
                    width: w,
                    height: h,
                    backgroundAlpha: 0,
                    antialias: true,
                    preference: 'webgl',
                    powerPreference: 'high-performance',
                });
                this.#bgApp.canvas.id = 'pixiBgCanvas';
                this.#bgApp.canvas.className = 'pixiLayer pixiBgLayer';
                host.insertBefore(this.#bgApp.canvas, host.firstChild);

                this.#fxApp = new PIXI.Application();
                await this.#fxApp.init({
                    width: w,
                    height: h,
                    backgroundAlpha: 0,
                    antialias: true,
                    preference: 'webgl',
                    powerPreference: 'high-performance',
                });
                this.#fxApp.canvas.id = 'pixiFxCanvas';
                this.#fxApp.canvas.className = 'pixiLayer pixiFxLayer';
                host.appendChild(this.#fxApp.canvas);

                this.#glowTex = createRadialGlowTexture(128, 'rgba(255, 224, 150, 0.85)', 'rgba(255, 168, 76, 0.28)');
                this.#shinyGlowTex = createRadialGlowTexture(128, 'rgba(196, 181, 253, 0.78)', 'rgba(56, 189, 248, 0.25)');
                this.#shadowTex = createSoftShadowTexture();

                this.#buildBackgroundScene();
                this.#buildFxScene();

                this.#enabled = true;
                this.setQuality(this.#quality);
            } catch {
                this.#enabled = false;
            }
        }

        #buildBackgroundScene() {
            const stage = this.#bgApp.stage;
            this.#skyGraphics = new PIXI.Graphics();
            stage.addChild(this.#skyGraphics);

            for (let i = 0; i < 40; i++) {
                const s = new PIXI.Graphics();
                s.circle(0, 0, 1 + (i % 2) * 0.6).fill({ color: 0xffffff, alpha: 0.9 });
                s.x = Math.random() * 1400;
                s.y = Math.random() * 180;
                s.userData = { phase: Math.random() * Math.PI * 2, baseX: s.x };
                stage.addChild(s);
                this.#stars.push(s);
            }

            for (let i = 0; i < 8; i++) {
                const cloud = new PIXI.Graphics();
                cloud.roundRect(-28, -8, 56, 16, 8).fill({ color: 0xffffff, alpha: 0.32 });
                cloud.circle(-12, -8, 12).fill({ color: 0xffffff, alpha: 0.35 });
                cloud.circle(8, -10, 14).fill({ color: 0xffffff, alpha: 0.35 });
                cloud.x = (i * 210) % 1400;
                cloud.y = 24 + (i % 3) * 24;
                cloud.userData = { speed: 0.12 + (i % 3) * 0.08 };
                stage.addChild(cloud);
                this.#clouds.push(cloud);
            }

            this.#terrainGraphics = new PIXI.Graphics();
            stage.addChild(this.#terrainGraphics);

            // Tall grass tufts scattered in meadow coordinates
            for (let i = 0; i < 24; i++) {
                this.#grassTufts.push({
                    rx: 0.06 + ((i * 37) % 88) / 100,
                    ry: 0.34 + ((i * 53) % 58) / 100,
                    phase: i * 0.7,
                });
            }

            try {
                const waterTex = createWaterBaseTexture();
                this.#waterSprite = new PIXI.Sprite(waterTex);
                this.#waterFilter = new PIXI.Filter({
                    glProgram: PIXI.GlProgram.from({
                        vertex: `
                            in vec2 aPosition;
                            out vec2 vTextureCoord;
                            uniform vec4 uInputSize;
                            uniform vec4 uOutputFrame;
                            uniform vec4 uOutputTexture;

                            vec4 filterVertexPosition(void) {
                                vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
                                position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
                                position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
                                return vec4(position, 0.0, 1.0);
                            }

                            vec2 filterTextureCoord(void) {
                                return aPosition * (uOutputFrame.zw * uInputSize.zw);
                            }

                            void main(void) {
                                gl_Position = filterVertexPosition();
                                vTextureCoord = filterTextureCoord();
                            }
                        `,
                        fragment: WATER_FRAG_GLSL,
                    }),
                    resources: {
                        waterUniforms: {
                            uTime: { value: 0, type: 'f32' },
                            uNight: { value: 0, type: 'f32' },
                            uSkyTint: { value: new Float32Array([0.68, 0.88, 0.99]), type: 'vec3<f32>' },
                        },
                    },
                });
                this.#waterSprite.filters = [this.#waterFilter];
                stage.addChild(this.#waterSprite);
            } catch {
                // Optional shader
            }

            this.#shadowLayer = new PIXI.Container();
            stage.addChild(this.#shadowLayer);
        }

        #buildFxScene() {
            const stage = this.#fxApp.stage;
            this.#lightLayer = new PIXI.Container();
            this.#detailLayer = new PIXI.Graphics();
            this.#weatherLayer = new PIXI.Container();
            this.#burstLayer = new PIXI.Container();
            this.#vignetteGraphics = new PIXI.Graphics();
            stage.addChild(this.#lightLayer);
            stage.addChild(this.#detailLayer);
            stage.addChild(this.#weatherLayer);
            stage.addChild(this.#burstLayer);
            stage.addChild(this.#vignetteGraphics);

            for (let i = 0; i < 48; i++) {
                const p = new PIXI.Graphics();
                p.circle(0, 0, 2).fill({ color: 0xffffff, alpha: 0.85 });
                p.x = Math.random() * 1200;
                p.y = Math.random() * 600;
                p.userData = { speed: 1 + Math.random() * 2, sway: Math.random() * Math.PI * 2 };
                this.#weatherLayer.addChild(p);
                this.#weatherParticles.push(p);
            }

            for (let i = 0; i < 14; i++) {
                this.#pollen.push({
                    x: Math.random() * 1200,
                    y: Math.random() * 600,
                    vx: 0.25 + Math.random() * 0.35,
                    phase: Math.random() * Math.PI * 2,
                });
            }
        }

        resize(width, height) {
            if (!this.#enabled) { return; }
            const gs = (typeof Game !== 'undefined' && Game.scale) ? Game.scale : 2;
            const w = Math.max(120, Math.ceil(width / gs));
            const h = Math.max(120, Math.ceil(height / gs));
            this.#bgApp?.renderer?.resize(w, h);
            this.#fxApp?.renderer?.resize(w, h);
        }

        triggerCelebration(kind = 'commit') {
            if (!this.#enabled || this.#quality !== 'high' || !this.#burstLayer) { return; }
            const color = kind === 'ai' ? 0x38bdf8 : kind === 'flow' ? 0xa855f7 : 0xfacc15;
            const w = this.#fxApp.renderer.width;
            const h = this.#fxApp.renderer.height;
            const cx = w * 0.5;
            const cy = h * 0.55;

            for (let i = 0; i < 24; i++) {
                const g = new PIXI.Graphics();
                g.circle(0, 0, 2.5 + Math.random() * 2).fill({ color, alpha: 0.95 });
                g.blendMode = 'add';
                g.x = cx + (Math.random() - 0.5) * Math.min(180, w * 0.4);
                g.y = cy + (Math.random() - 0.5) * 40;
                this.#burstLayer.addChild(g);
                this.#bursts.push({
                    sprite: g,
                    vx: (Math.random() - 0.5) * 2.5,
                    vy: -1.4 - Math.random() * 2.4,
                    life: 1.0,
                });
            }
        }

        renderFrame() {
            if (!this.#enabled || this.#quality !== 'high') { return; }
            if (typeof Game === 'undefined') { return; }

            this.#time += 0.016;
            const w = this.#bgApp.renderer.width;
            const h = this.#bgApp.renderer.height;
            const scale = Game.zoom || 1;
            const camX = Math.round(Game.camera?.x || 0);
            const camY = Math.round(Game.camera?.y || 0);
            const inArena = Boolean(Game.isArenaMode);
            const inDecor = typeof Action !== 'undefined' && Game.isAction(Action.DECOR);

            const now = new Date();
            const hour = Game.nightOverlayActive ? 22.5 : (now.getHours() + now.getMinutes() / 60);
            const sky = getSkyPalette(hour);
            const weatherMode = typeof WeatherSystem !== 'undefined' ? WeatherSystem.mode : 'clear';

            if (this.#lastWeatherMode === 'rain' && weatherMode === 'clear') {
                this.#rainbowLife = 1.0;
            }
            this.#lastWeatherMode = weatherMode;
            if (this.#rainbowLife > 0) { this.#rainbowLife = Math.max(0, this.#rainbowLife - 0.0025); }

            // 1. 3-Layer Parallax Sky, Sun/Moon, God Rays, Rainbow & Cloud Lightning
            const groundWorldY = typeof Game.getGroundMinY === 'function' ? Game.getGroundMinY() : 48;
            const horizonY = Math.max(0, Math.round((groundWorldY - camY) * scale));
            this.#skyGraphics.clear();
            if (!inArena && horizonY > 0) {
                this.#skyGraphics.rect(0, 0, w, horizonY).fill({ color: sky.top });
                this.#skyGraphics.rect(0, Math.round(horizonY * 0.42), w, horizonY).fill({ color: sky.bottom, alpha: 0.45 });

                // Distant cloud lightning (upper sky only, gentle non-distracting glow)
                if (weatherMode === 'rain' && Math.random() < 0.004) {
                    this.#cloudLightningAlpha = 0.38;
                }
                if (this.#cloudLightningAlpha > 0) {
                    this.#skyGraphics.rect(0, 0, w, horizonY * 0.65).fill({ color: 0xe0f2fe, alpha: this.#cloudLightningAlpha });
                    this.#cloudLightningAlpha = Math.max(0, this.#cloudLightningAlpha - 0.04);
                }

                // Sun or Moon arc
                const bodyX = w * 0.78 - camX * 0.04;
                const bodyY = Math.max(22, horizonY * 0.45 + Math.sin(hour * 0.26) * 10);
                if (sky.night < 0.5) {
                    this.#skyGraphics.circle(bodyX, bodyY, 22).fill({ color: 0xfef08a, alpha: 0.22 });
                    this.#skyGraphics.circle(bodyX, bodyY, 11).fill({ color: 0xfde047, alpha: 0.85 });
                } else {
                    this.#skyGraphics.circle(bodyX, bodyY, 18).fill({ color: 0xbae6fd, alpha: 0.16 });
                    this.#skyGraphics.circle(bodyX, bodyY, 9).fill({ color: 0xf8fafc, alpha: 0.9 });
                }

                // Dawn / Dusk God Rays
                if (sky.dawnDusk > 0.1) {
                    for (let r = 0; r < 3; r++) {
                        const rx = bodyX - 40 + r * 35;
                        this.#skyGraphics.moveTo(rx, 0)
                            .lineTo(rx + 28, 0)
                            .lineTo(rx - 30, horizonY + 30)
                            .lineTo(rx - 68, horizonY + 30)
                            .closePath()
                            .fill({ color: 0xfde68a, alpha: 0.08 * sky.dawnDusk });
                    }
                }

                // Post-rain Rainbow
                if (this.#rainbowLife > 0.01) {
                    const rbCols = [0xf87171, 0xfb923c, 0xfacc15, 0x4ade80, 0x60a5fa, 0xa855f7];
                    rbCols.forEach((col, i) => {
                        this.#skyGraphics.arc(w * 0.5, horizonY + 12, Math.min(w * 0.42, 160) - i * 3, Math.PI, 0)
                            .stroke({ color: col, width: 3, alpha: 0.24 * this.#rainbowLife });
                    });
                }

                // Shooting star at night
                if (sky.night > 0.4 && !this.#shootingStar && Math.random() < 0.005) {
                    this.#shootingStar = { x: Math.random() * w * 0.7, y: 12 + Math.random() * 24, vx: 5.5, vy: 2.1, life: 1.0 };
                }
                if (this.#shootingStar) {
                    const st = this.#shootingStar;
                    this.#skyGraphics.moveTo(st.x, st.y).lineTo(st.x - 18, st.y - 7).stroke({ color: 0xffffff, width: 1.8, alpha: st.life });
                    st.x += st.vx;
                    st.y += st.vy;
                    st.life -= 0.045;
                    if (st.life <= 0) { this.#shootingStar = null; }
                }

                // Layer 1 Parallax: Distant Mountains
                this.#skyGraphics.moveTo(0, horizonY + 16);
                for (let x = 0; x <= w + 60; x += 60) {
                    const my = horizonY - 12 - Math.sin((x + camX * 0.06) * 0.01) * 12;
                    this.#skyGraphics.lineTo(x, my);
                }
                this.#skyGraphics.lineTo(w, horizonY + 20).closePath().fill({ color: sky.night > 0.4 ? 0x0f172a : 0x3b82f6, alpha: 0.26 });

                // Layer 2 Parallax: Mid-ground Forest Silhouette
                this.#skyGraphics.moveTo(0, horizonY + 16);
                for (let x = 0; x <= w + 36; x += 36) {
                    const ty = horizonY - 4 - Math.abs(Math.sin((x + camX * 0.14) * 0.035)) * 10;
                    this.#skyGraphics.lineTo(x, ty);
                }
                this.#skyGraphics.lineTo(w, horizonY + 20).closePath().fill({ color: sky.night > 0.4 ? 0x1e293b : 0x3f6212, alpha: 0.48 });
            }

            for (const s of this.#stars) {
                s.visible = !inArena && horizonY > 0 && sky.night > 0.3;
                if (s.visible) {
                    s.alpha = 0.4 + 0.5 * Math.sin(this.#time * 2.2 + s.userData.phase);
                    s.x = (s.userData.baseX - camX * 0.04 + w) % w;
                }
            }
            for (const c of this.#clouds) {
                c.visible = !inArena && horizonY > 0;
                if (c.visible) {
                    c.x += c.userData.speed;
                    if (c.x > w + 60) { c.x = -60; }
                    c.alpha = sky.night > 0.5 ? 0.14 : 0.46;
                }
            }

            // 2. Terrain: Meadow, Cobblestone Paths, Tall Grass & Natural Pond Shore
            this.#terrainGraphics.clear();
            const pond = typeof Game.getNaturalPondRect === 'function' ? Game.getNaturalPondRect() : null;
            if (!inArena) {
                if (horizonY > 0 || sky.night > 0.5) {
                    const grassMain = sky.night > 0.5 ? 0x1e3a2f : 0x4ea846;
                    this.#terrainGraphics.rect(0, horizonY, w, h - horizonY).fill({ color: grassMain, alpha: 0.22 });
                }

                // Morning mist
                if (hour >= 5 && hour < 8.5) {
                    this.#terrainGraphics.rect(0, horizonY, w, 24).fill({ color: 0xf8fafc, alpha: 0.12 });
                }

                // Cobblestone paths connecting houses and gyms
                const hubs = [...Game.houses, ...Game.gyms].filter(b => b && b.active);
                if (hubs.length >= 2) {
                    const center = hubs[0];
                    const cx0 = (center.pos.x + center.size.x * 0.5 - camX) * scale;
                    const cy0 = (center.pos.y + center.size.y - camY) * scale;
                    for (let i = 1; i < hubs.length; i++) {
                        const hx = (hubs[i].pos.x + hubs[i].size.x * 0.5 - camX) * scale;
                        const hy = (hubs[i].pos.y + hubs[i].size.y - camY) * scale;
                        this.#terrainGraphics.moveTo(cx0, cy0).lineTo(hx, hy)
                            .stroke({ color: 0xd6bfa3, width: 10 * scale, alpha: 0.22 });
                    }
                }
                for (const hObj of hubs) {
                    const hx = (hObj.pos.x + hObj.size.x * 0.5 - camX) * scale;
                    const hy = (hObj.pos.y + hObj.size.y - camY) * scale;
                    this.#terrainGraphics.roundRect(hx - 14 * scale, hy - 2 * scale, 28 * scale, 10 * scale, 4 * scale)
                        .fill({ color: 0xd6bfa3, alpha: 0.28 });
                }

                // Swaying tall grass blades
                const bladeCol = sky.night > 0.5 ? 0x2dd4bf : 0x86efac;
                for (const tuft of this.#grassTufts) {
                    const gx = (tuft.rx * (Game.windowSizeScaled?.x || 420) - camX) * scale;
                    const gy = (tuft.ry * (Game.windowSizeScaled?.y || 220) - camY) * scale;
                    const sway = Math.sin(this.#time * 2.4 + tuft.phase) * 2.2 * scale;
                    this.#terrainGraphics.moveTo(gx, gy).lineTo(gx + sway, gy - 5 * scale)
                        .moveTo(gx + 3 * scale, gy).lineTo(gx + 3 * scale + sway, gy - 4 * scale)
                        .stroke({ color: bladeCol, width: 1.2, alpha: 0.36 });
                }

                // Natural Pond Shore, Lily Pads & Reeds
                if (pond && !inDecor) {
                    const px = (pond.x - camX) * scale;
                    const py = (pond.y - camY) * scale;
                    const pw = pond.width * scale;
                    const ph = pond.height * scale;
                    this.#terrainGraphics.roundRect(px - 4 * scale, py - 3 * scale, pw + 8 * scale, ph + 6 * scale, 14 * scale)
                        .fill({ color: 0xe7d3a8, alpha: 0.65 });
                    this.#terrainGraphics.roundRect(px - 2 * scale, py - 1 * scale, pw + 4 * scale, ph + 2 * scale, 12 * scale)
                        .stroke({ color: 0x94a3b8, width: 1.5, alpha: 0.45 });
                }
            }

            if (this.#waterSprite) {
                this.#waterSprite.visible = !inArena && !inDecor && Boolean(pond);
                if (this.#waterSprite.visible && pond) {
                    this.#waterSprite.x = (pond.x - camX) * scale;
                    this.#waterSprite.y = (pond.y - camY) * scale;
                    this.#waterSprite.width = pond.width * scale;
                    this.#waterSprite.height = pond.height * scale;
                    this.#waterSprite.alpha = 0.85;
                    if (this.#waterFilter?.resources?.waterUniforms?.uniforms) {
                        const u = this.#waterFilter.resources.waterUniforms.uniforms;
                        u.uTime = this.#time;
                        u.uNight = sky.night;
                        u.uSkyTint[0] = sky.tint[0];
                        u.uSkyTint[1] = sky.tint[1];
                        u.uSkyTint[2] = sky.tint[2];
                    }
                    // Lily pads floating on pond
                    const lx = (pond.x + 14 - camX) * scale;
                    const ly = (pond.y + 10 - camY) * scale;
                    this.#terrainGraphics.circle(lx, ly, 3.2 * scale).fill({ color: 0x22c55e, alpha: 0.8 });
                    this.#terrainGraphics.circle(lx + 36 * scale, ly + 10 * scale, 2.6 * scale).fill({ color: 0x16a34a, alpha: 0.78 });
                }
            }

            // 3. Dynamic Shadows
            this.#renderShadows(scale, camX, camY, inArena, inDecor, hour);

            // 4. Additive Lights
            this.#renderLights(scale, camX, camY, inArena, sky.night);

            // 5. Chimney Smoke, Gym Banner, Elemental Auras & Water Reflections
            this.#renderSceneDetails(scale, camX, camY, inArena, inDecor, pond);

            // 6. GPU Weather, Rain Splashes, Pollen, Winter Frost & Vignette
            this.#renderWeatherAndAtmosphere(w, h, inArena || inDecor, weatherMode, sky.night);
            this.#renderBursts();
        }

        #renderShadows(scale, camX, camY, inArena, inDecor, hour) {
            let idx = 0;
            const sunShift = ((hour - 12) / 12) * 4;
            const addShadow = (wx, wy, rw, rh) => {
                let sp = this.#shadowPool[idx];
                if (!sp) {
                    sp = new PIXI.Sprite(this.#shadowTex);
                    sp.anchor.set(0.5);
                    this.#shadowLayer.addChild(sp);
                    this.#shadowPool.push(sp);
                }
                sp.visible = true;
                sp.x = (wx + sunShift - camX) * scale;
                sp.y = (wy - camY) * scale;
                sp.width = rw * scale;
                sp.height = rh * scale;
                idx++;
            };

            if (!inArena && !inDecor) {
                for (const pet of Game.pets) {
                    if (!pet.active || pet.insideHouse || pet.awayRaiding) { continue; }
                    if (typeof Game.isInWater === 'function' && Game.isInWater(pet.pos.x, pet.pos.y, pet.size.x, pet.size.y)) { continue; }
                    addShadow(pet.pos.x + pet.size.x * 0.5, pet.pos.y + pet.size.y - 2, pet.size.x * 0.72, 9);
                }
            }
            if (!inArena) {
                for (const h of Game.houses) {
                    if (!h.active) { continue; }
                    addShadow(h.pos.x + h.size.x * 0.5, h.pos.y + h.size.y - 1, h.size.x * 0.95, 11);
                }
                for (const g of Game.gyms) {
                    if (!g.active) { continue; }
                    addShadow(g.pos.x + g.size.x * 0.5, g.pos.y + g.size.y - 1, g.size.x * 0.95, 12);
                }
            }
            for (let i = idx; i < this.#shadowPool.length; i++) {
                this.#shadowPool[i].visible = false;
            }
        }

        #renderLights(scale, camX, camY, inArena, night) {
            let idx = 0;
            const addLight = (wx, wy, radius, alpha, shiny = false) => {
                let sp = this.#lightPool[idx];
                if (!sp) {
                    sp = new PIXI.Sprite(shiny ? this.#shinyGlowTex : this.#glowTex);
                    sp.anchor.set(0.5);
                    sp.blendMode = 'add';
                    this.#lightLayer.addChild(sp);
                    this.#lightPool.push(sp);
                }
                const targetTex = shiny ? this.#shinyGlowTex : this.#glowTex;
                if (sp.texture !== targetTex) { sp.texture = targetTex; }
                sp.visible = true;
                sp.x = (wx - camX) * scale;
                sp.y = (wy - camY) * scale;
                const d = radius * 2 * scale;
                sp.width = d;
                sp.height = d;
                sp.alpha = alpha;
                idx++;
            };

            if (!inArena) {
                const nightBoost = 0.25 + night * 0.75;
                for (const h of Game.houses) {
                    if (!h.active) { continue; }
                    const occupiedBoost = h.occupiedByPet ? 0.55 : 0.35;
                    addLight(h.pos.x + h.size.x * 0.5, h.pos.y + h.size.y * 0.55, 28, occupiedBoost * nightBoost, false);
                }
                for (const g of Game.gyms) {
                    if (!g.active) { continue; }
                    addLight(g.pos.x + g.size.x * 0.5, g.pos.y + g.size.y * 0.45, 36, 0.45 * nightBoost, false);
                }
                for (const d of Game.decoration) {
                    if (!d.active) { continue; }
                    const n = String(d.name || '').toLowerCase();
                    if (n.includes('lamp') || n.includes('lantern') || n.includes('fire') || n.includes('torch') || n.includes('crystal')) {
                        addLight(d.pos.x + d.size.x * 0.5, d.pos.y + d.size.y * 0.35, 34, 0.65 * nightBoost, n.includes('crystal'));
                    }
                }
                for (const pet of Game.pets) {
                    if (!pet.active || pet.insideHouse || pet.awayRaiding) { continue; }
                    if (pet.isShiny) {
                        addLight(pet.pos.x + pet.size.x * 0.5, pet.pos.y + pet.size.y * 0.5, 20, 0.42 + 0.14 * Math.sin(this.#time * 4), true);
                    } else if (getElementalColor(pet.specie) === 0xfb923c || getElementalColor(pet.specie) === 0xfacc15) {
                        addLight(pet.pos.x + pet.size.x * 0.5, pet.pos.y + pet.size.y * 0.5, 19, 0.35 * nightBoost, false);
                    }
                }
            }
            for (let i = idx; i < this.#lightPool.length; i++) {
                this.#lightPool[i].visible = false;
            }
        }

        #renderSceneDetails(scale, camX, camY, inArena, inDecor, pond) {
            this.#detailLayer.clear();
            if (inArena || inDecor) { return; }

            // Chimney smoke puffs for occupied houses
            for (const h of Game.houses) {
                if (!h.active || !h.occupiedByPet) { continue; }
                if (Math.random() < 0.08 && this.#smokePuffs.length < 24) {
                    this.#smokePuffs.push({
                        wx: h.pos.x + h.size.x * 0.72,
                        wy: h.pos.y + 2,
                        r: 2.2,
                        life: 1.0,
                    });
                }
            }
            for (let i = this.#smokePuffs.length - 1; i >= 0; i--) {
                const p = this.#smokePuffs[i];
                p.wy -= 0.18;
                p.wx += Math.sin(this.#time * 3 + i) * 0.1;
                p.r += 0.05;
                p.life -= 0.018;
                if (p.life <= 0) { this.#smokePuffs.splice(i, 1); continue; }
                this.#detailLayer.circle((p.wx - camX) * scale, (p.wy - camY) * scale, p.r * scale)
                    .fill({ color: 0xf1f5f9, alpha: p.life * 0.45 });
            }

            // Waving banner flag on Gyms
            for (const g of Game.gyms) {
                if (!g.active) { continue; }
                const fx = (g.pos.x + g.size.x * 0.5 - camX) * scale;
                const fy = (g.pos.y - 2 - camY) * scale;
                const wave = Math.sin(this.#time * 5) * 2.5 * scale;
                this.#detailLayer.moveTo(fx, fy + 6 * scale).lineTo(fx, fy - 4 * scale).stroke({ color: 0xe2e8f0, width: 1.5 });
                this.#detailLayer.moveTo(fx, fy - 4 * scale)
                    .lineTo(fx + 9 * scale, fy - 2 * scale + wave * 0.5)
                    .lineTo(fx, fy + 1 * scale)
                    .closePath()
                    .fill({ color: Game.leaderPet ? 0xef4444 : 0x3b82f6, alpha: 0.9 });
            }

            // Water reflections for pets near/in the pond + subtle elemental motes
            for (const pet of Game.pets) {
                if (!pet.active || pet.insideHouse || pet.awayRaiding) { continue; }
                const px = (pet.pos.x + pet.size.x * 0.5 - camX) * scale;
                const py = (pet.pos.y + pet.size.y * 0.5 - camY) * scale;
                if (pond && pet.pos.x + pet.size.x > pond.x - 16 && pet.pos.x < pond.x + pond.width + 16 &&
                    pet.pos.y + pet.size.y > pond.y - 12 && pet.pos.y < pond.y + pond.height + 14) {
                    this.#detailLayer.ellipse(px, (pet.pos.y + pet.size.y + 4 - camY) * scale, 6 * scale, 3 * scale)
                        .fill({ color: 0x0f172a, alpha: 0.14 });
                }
                const elCol = getElementalColor(pet.specie);
                if (elCol && Math.random() < 0.05 && this.#auraMotes.length < 28) {
                    this.#auraMotes.push({
                        wx: pet.pos.x + pet.size.x * (0.2 + Math.random() * 0.6),
                        wy: pet.pos.y + pet.size.y * (0.3 + Math.random() * 0.5),
                        color: elCol,
                        life: 1.0,
                    });
                }
            }
            for (let i = this.#auraMotes.length - 1; i >= 0; i--) {
                const m = this.#auraMotes[i];
                m.wy -= 0.15;
                m.life -= 0.03;
                if (m.life <= 0) { this.#auraMotes.splice(i, 1); continue; }
                this.#detailLayer.circle((m.wx - camX) * scale, (m.wy - camY) * scale, 1.4 * scale)
                    .fill({ color: m.color, alpha: m.life * 0.65 });
            }
        }

        #renderWeatherAndAtmosphere(w, h, suppressed, mode, night) {
            const active = !suppressed && mode !== 'clear';
            const color = mode === 'rain' ? 0x93c5fd : mode === 'blossom' ? 0xf9a8d4 : 0xf8fafc;
            for (const p of this.#weatherParticles) {
                p.visible = active;
                if (!active) { continue; }
                p.tint = color;
                if (mode === 'rain') {
                    p.y += p.userData.speed * 4.5;
                    p.x -= p.userData.speed * 1.1;
                    p.scale.set(0.6, 3.2);
                    p.alpha = 0.5;
                    if (p.y > h * 0.45 && Math.random() < 0.04 && this.#splashes.length < 24) {
                        this.#splashes.push({ x: p.x, y: p.y, r: 1.5, life: 1.0 });
                    }
                } else {
                    p.y += p.userData.speed * 0.85;
                    p.x += Math.sin(this.#time * 2 + p.userData.sway) * 0.8;
                    p.scale.set(1.1, 1.1);
                    p.alpha = 0.72;
                }
                if (p.y > h + 10) { p.y = -10; p.x = Math.random() * w; }
                if (p.x < -10) { p.x = w + 10; }
                if (p.x > w + 10) { p.x = -10; }
            }

            // Rain ground splashes
            for (let i = this.#splashes.length - 1; i >= 0; i--) {
                const s = this.#splashes[i];
                s.r += 0.45;
                s.life -= 0.06;
                if (s.life <= 0) { this.#splashes.splice(i, 1); continue; }
                this.#detailLayer.ellipse(s.x, s.y, s.r, s.r * 0.42).stroke({ color: 0xbae6fd, width: 1, alpha: s.life * 0.55 });
            }

            // Floating pollen in clear spring/summer
            const season = typeof SeasonSystem !== 'undefined' ? SeasonSystem.season : 'spring';
            if (!suppressed && mode === 'clear' && (season === 'spring' || season === 'summer')) {
                for (const m of this.#pollen) {
                    m.x = (m.x + m.vx) % w;
                    m.y += Math.sin(this.#time * 1.5 + m.phase) * 0.25;
                    if (m.y < 0) { m.y = h; }
                    if (m.y > h) { m.y = 0; }
                    this.#detailLayer.circle(m.x, m.y, 1.3).fill({ color: 0xfef9c3, alpha: 0.45 });
                }
            }

            // Winter frost corners + Cinematic soft vignette
            this.#vignetteGraphics.clear();
            if (season === 'winter' && !suppressed) {
                this.#vignetteGraphics.circle(0, 0, 56).fill({ color: 0xe0f2fe, alpha: 0.14 });
                this.#vignetteGraphics.circle(w, 0, 56).fill({ color: 0xe0f2fe, alpha: 0.14 });
            }
            if (night > 0.35) {
                this.#vignetteGraphics.rect(0, 0, w, 12).fill({ color: 0x020617, alpha: 0.18 });
                this.#vignetteGraphics.rect(0, h - 12, w, 12).fill({ color: 0x020617, alpha: 0.22 });
            }
        }

        #renderBursts() {
            for (let i = this.#bursts.length - 1; i >= 0; i--) {
                const b = this.#bursts[i];
                b.sprite.x += b.vx;
                b.sprite.y += b.vy;
                b.vy += 0.04;
                b.life -= 0.022;
                b.sprite.alpha = Math.max(0, b.life);
                if (b.life <= 0) {
                    this.#burstLayer.removeChild(b.sprite);
                    b.sprite.destroy();
                    this.#bursts.splice(i, 1);
                }
            }
        }
    }

    window.PixiStage = new PixiStageController();
})();
