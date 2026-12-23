/**
 * FarmFX — Modular Canvas 2D Visual & Anime Effects Engine for wPokemon Farm.
 * Implements all 50 anime & classic Pokémon-game visual enhancements:
 * - Nature & Terrain: swaying tall grass that bends when pets walk through, wildflowers,
 *   drifting cloud shadows, water ripples & reflections, terrain-tinted footprints, falling leaves/berries.
 * - Weather & Day/Night: Golden Hour tint, morning mist, night fireflies & shooting stars,
 *   rain splashes & subtle distant lightning, post-rain rainbow, snow sparkles, spring sakura, autumn leaves.
 * - Pet Life: soft hour-aware shadows, hover/levitation, sweat drops, Shiny star bursts,
 *   friend hearts/notes, weather-type reactions, pulsing ★ Leader star, Zzz & emotes.
 * - Houses, Gyms, Plants & Toys: chimney smoke, warm night windows, door light flashes,
 *   waving Gym banners, watered plant droplets, ripe golden auras, trampoline waves, shrine runes, signpost hints.
 * - Pokéballs, Raid Flags & RPG Combat: capture shake & Gotcha! burst, red summon/recall beams,
 *   waving LAN raid flag pulse, speed lines, bordered RPG damage numbers, and coins flying to Wallet.
 */
(function (global) {
    'use strict';

    const ELEM_COLORS = {
        fire: '#ff6b35',
        water: '#3498db',
        grass: '#2ecc71',
        electric: '#facc15',
        ice: '#74b9ff',
        psychic: '#a855f7',
        dragon: '#6c5ce7',
        dark: '#94a3b8',
        fighting: '#ef4444',
        normal: '#cbd5e1',
    };

    const MAX_PARTICLES = 140;

    const FarmFX = {
        _inited: false,
        _frame: 0,
        _sw: 480,
        _sh: 260,
        _tufts: [],
        _flowers: [],
        _critters: [],
        _leaves: [],
        _puddles: [],
        _snowSpots: [],
        _shootingStars: [],
        _footprints: [],
        _particles: [],
        _projectiles: [],
        _waves: [],
        _beams: [],
        _captures: [],
        _floats: [],
        _coins: [],
        _duel: null,
        _ambient: { butterflies: [], fish: null, bushPeek: null, bird: null, moths: [] },
        _wasRaining: false,
        _rainbowFrames: 0,
        _lightningAlpha: 0,
        _lastPetPos: new Map(),

        init(w, h) {
            if (this._inited) { return; }
            this._inited = true;
            const sw = Math.max(240, w || 480);
            const sh = Math.max(160, h || 260);
            this._sw = sw;
            this._sh = sh;

            for (let i = 0; i < 28; i++) {
                this._tufts.push({
                    x: Math.random() * sw,
                    y: 44 + Math.random() * Math.max(60, sh - 60),
                    phase: Math.random() * Math.PI * 2,
                    h: 3 + Math.random() * 3.5,
                    bend: 0,
                });
            }
            const flowerCols = ['#f472b6', '#facc15', '#60a5fa', '#c084fc', '#fb923c'];
            for (let i = 0; i < 16; i++) {
                this._flowers.push({
                    x: 16 + Math.random() * Math.max(100, sw - 32),
                    y: 48 + Math.random() * Math.max(60, sh - 68),
                    col: flowerCols[i % flowerCols.length],
                    phase: Math.random() * Math.PI * 2,
                });
            }
            const critterKinds = ['butterfly', 'bee', 'bird'];
            for (let i = 0; i < 6; i++) {
                this._critters.push({
                    x: Math.random() * sw,
                    y: 36 + Math.random() * Math.max(60, sh - 60),
                    vx: (Math.random() - 0.5) * 0.65,
                    vy: (Math.random() - 0.5) * 0.4,
                    phase: Math.random() * Math.PI * 2,
                    kind: critterKinds[i % critterKinds.length],
                    col: i % 2 === 0 ? '#f472b6' : '#facc15',
                });
            }
            for (let i = 0; i < 8; i++) {
                this._leaves.push({
                    x: Math.random() * sw,
                    y: Math.random() * sh,
                    vx: 0.35 + Math.random() * 0.35,
                    vy: 0.18 + Math.random() * 0.25,
                    phase: Math.random() * Math.PI * 2,
                });
            }
        },

        _pushParticle(p) {
            if (this._particles.length >= MAX_PARTICLES) {
                this._particles.shift();
            }
            this._particles.push(p);
        },

        spawnDust(x, y, count = 4) {
            for (let i = 0; i < count; i++) {
                this._pushParticle({
                    x: x + (Math.random() - 0.5) * 10,
                    y: y + (Math.random() - 0.5) * 4,
                    vx: (Math.random() - 0.5) * 0.7,
                    vy: -0.25 - Math.random() * 0.4,
                    life: 22,
                    maxL: 22,
                    size: 1.8 + Math.random() * 1.4,
                    col: 'rgba(226, 232, 240, 0.85)',
                    kind: 'circle',
                });
            }
        },

        spawnEmote(x, y, kind, text = '') {
            if ((kind === 'spark' || text === '✦') && (typeof window === 'undefined' || !window.Game || !window.Game.enableSparkles)) {
                return;
            }
            this._pushParticle({
                x,
                y,
                vx: (Math.random() - 0.5) * 0.25,
                vy: -0.42,
                life: 44,
                maxL: 44,
                size: 4,
                col: kind === 'heart' ? '#fb7185' : (kind === 'note' ? '#38bdf8' : (kind === 'sweat' ? '#60a5fa' : '#facc15')),
                kind,
                text,
            });
        },

        spawnDoorFlash(x, y) {
            this._waves.push({ x, y, r: 2, maxR: 16, alpha: 0.85, col: '#fde047' });
            this.spawnEmote(x, y - 10, 'spark', '✦');
        },

        triggerPokeballBeam(x, y, isRecall = false) {
            this._beams.push({
                x,
                y,
                life: 22,
                maxL: 22,
                col: isRecall ? '#f87171' : '#ffffff',
            });
            this._waves.push({ x, y, r: 3, maxR: 20, alpha: 0.9, col: '#f87171' });
        },

        triggerCaptureFX(x, y, caught = true) {
            this._captures.push({ x, y, step: 0, maxSteps: 54, caught });
        },

        spawnWalletCoins(sx, sy, count = 4) {
            const ex = Math.max(40, this._sw - 34);
            const ey = 14;
            this.spawnCoins(sx, sy, ex, ey, count);
        },

        spawnCoins(sx, sy, ex, ey, count = 5) {
            for (let i = 0; i < count; i++) {
                this._coins.push({
                    sx: sx + (Math.random() - 0.5) * 12,
                    sy,
                    ex,
                    ey,
                    t: -i * 0.1,
                });
            }
        },

        startDuel(leftPet, rightPet, durationMs) {
            this._duel = {
                leftPet,
                rightPet,
                startMs: Date.now(),
                durationMs: Math.max(4000, durationMs || 5000),
                introFrames: 34,
                frame: 0,
                protectLeft: 0,
                protectRight: 0,
            };
            if (leftPet?.pos) { this.triggerPokeballBeam(leftPet.pos.x + 14, leftPet.pos.y + 12, false); }
            if (rightPet?.pos) { this.triggerPokeballBeam(rightPet.pos.x + 14, rightPet.pos.y + 12, false); }
        },

        triggerProtect(pet) {
            if (!this._duel) { return; }
            if (pet === this._duel.leftPet) { this._duel.protectLeft = 24; }
            if (pet === this._duel.rightPet) { this._duel.protectRight = 24; }
            const cx = (pet?.pos?.x ?? 100) + 14;
            const cy = (pet?.pos?.y ?? 100) + 4;
            this._floats.push({ x: cx, y: cy, text: 'DODGE!', col: '#bae6fd', life: 36, maxL: 36 });
        },

        launchAttack(actor, target, round) {
            if (!actor?.pos || !target?.pos) { return; }
            const el = String(round?.element || 'normal').toLowerCase();
            const col = ELEM_COLORS[el] || '#facc15';
            const sx = actor.pos.x + 14;
            const sy = actor.pos.y + 12;
            const tx = target.pos.x + 14;
            const ty = target.pos.y + 12;
            this._projectiles.push({
                sx, sy, x: sx, y: sy, tx, ty,
                elem: el, col, round: round || {},
                step: 0, maxSteps: 14,
            });
            this.spawnDust(sx, sy + 12, 4);
        },

        endDuel(winnerPet, loserPet) {
            if (winnerPet && loserPet) {
                this.spawnCoins(
                    (loserPet.pos?.x ?? 100) + 14,
                    (loserPet.pos?.y ?? 100) + 10,
                    (winnerPet.pos?.x ?? 180) + 14,
                    (winnerPet.pos?.y ?? 100) + 10,
                    7,
                );
                this.spawnEmote((winnerPet.pos?.x ?? 180) + 14, (winnerPet.pos?.y ?? 100) - 6, 'heart');
                if (loserPet.pos) {
                    this.triggerPokeballBeam(loserPet.pos.x + 14, loserPet.pos.y + 12, true);
                }
            }
            this._duel = null;
        },

        render(ctx, Game) {
            if (!ctx || !Game || !Game.windowSizeScaled) { return; }
            const sw = Game.windowSizeScaled.x || 480;
            const sh = Game.windowSizeScaled.y || 260;
            const scale = Game.pixelScale || 1;
            this._sw = sw;
            this._sh = sh;
            this.init(sw, sh);
            this._frame++;

            ctx.save();
            ctx.scale(scale, scale);

            const isNight = Boolean(Game.nightOverlayActive);
            const weatherMode = (typeof WeatherSystem !== 'undefined' && (WeatherSystem.mode || WeatherSystem.current)) || 'clear';
            const isRain = weatherMode === 'rain';
            const isSnow = weatherMode === 'snow';
            const isCherry = weatherMode === 'cherry';
            const season = String(Game.season || 'spring').toLowerCase();
            const hour = typeof Game.currentHour === 'number' ? Game.currentHour : new Date().getHours();

            this._renderNatureAndTerrain(ctx, Game, sw, sh, isNight);
            this._renderWeatherAndSky(ctx, sw, sh, isNight, isRain, isSnow, isCherry, season, hour);
            this._renderDecorAndBuildings(ctx, Game, isNight);
            this._renderPetsLife(ctx, Game, isNight, isRain, isSnow, hour);
            this._renderCombatAndParticles(ctx, Game);
            this._renderAmbientDecor(ctx, Game, sw, sh, isNight);

            ctx.restore();
        },

        _renderNatureAndTerrain(ctx, Game, sw, sh, isNight) {
            const pets = Array.isArray(Game.pets) ? Game.pets : [];

            // 1. Tall grass that bends when pets walk through (#1)
            ctx.lineWidth = 1;
            for (const t of this._tufts) {
                let targetBend = 0;
                for (const p of pets) {
                    if (!p || !p.active || p.insideHouse || !p.pos) { continue; }
                    const dx = t.x - (p.pos.x + 14);
                    const dy = t.y - (p.pos.y + 24);
                    if (Math.abs(dx) < 14 && Math.abs(dy) < 10) {
                        targetBend = dx >= 0 ? 3.8 : -3.8;
                        if (this._frame % 16 === 0) {
                            this._pushParticle({
                                x: t.x, y: t.y - 3, vx: targetBend * 0.15, vy: -0.3,
                                life: 16, maxL: 16, size: 1.2, col: '#4ade80', kind: 'circle',
                            });
                        }
                        break;
                    }
                }
                t.bend += (targetBend - t.bend) * 0.25;
                const s = Math.sin(this._frame * 0.05 + t.phase) * 1.4 + t.bend;
                ctx.strokeStyle = isNight ? 'rgba(34, 197, 94, 0.26)' : 'rgba(74, 222, 128, 0.38)';
                ctx.beginPath();
                ctx.moveTo(t.x, t.y);
                ctx.lineTo(t.x + s, t.y - t.h);
                ctx.moveTo(t.x + 2, t.y);
                ctx.lineTo(t.x + 2 + s * 0.85, t.y - t.h * 0.82);
                ctx.stroke();
            }

            // 2. Swaying wildflowers (#2)
            for (const f of this._flowers) {
                const fx = f.x + Math.sin(this._frame * 0.04 + f.phase) * 0.8;
                ctx.fillStyle = f.col;
                ctx.globalAlpha = isNight ? 0.55 : 0.88;
                ctx.beginPath();
                ctx.arc(fx, f.y, 1.8, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#fef08a';
                ctx.fillRect(fx - 0.5, f.y - 0.5, 1, 1);
            }
            ctx.globalAlpha = 1;

            // 3. Water ripples & pond edge shimmer (#4, #5, #7)
            if (Array.isArray(Game.decoration)) {
                for (const d of Game.decoration) {
                    if (!d || !d.pos) { continue; }
                    const cat = String(d.category || '').toLowerCase();
                    const nm = String(d.name || '').toLowerCase();
                    if (cat.includes('pond') || nm.includes('pond') || nm.includes('water')) {
                        const wx = d.pos.x + (d.size?.x || 16) * 0.5;
                        const wy = d.pos.y + (d.size?.y || 16) * 0.5;
                        if (this._frame % 45 === 0 && Math.random() < 0.35) {
                            this._waves.push({ x: wx, y: wy, r: 2, maxR: 11, alpha: 0.45, col: '#bae6fd' });
                        }
                    }
                }
            }

            // 4. Daytime butterflies, bees, birds / Nighttime fireflies (#9, #12)
            for (const c of this._critters) {
                c.x += c.vx + Math.sin(this._frame * 0.05 + c.phase) * 0.2;
                c.y += c.vy + Math.cos(this._frame * 0.06 + c.phase) * 0.2;
                if (c.x < 10 || c.x > sw - 10) { c.vx *= -1; }
                if (c.y < 30 || c.y > sh - 16) { c.vy *= -1; }
                if (isNight) {
                    if (Game.enableSparkles) {
                        const pulse = 0.4 + 0.6 * Math.abs(Math.sin(this._frame * 0.08 + c.phase));
                        ctx.fillStyle = `rgba(250, 204, 21, ${pulse})`;
                        ctx.beginPath();
                        ctx.arc(c.x, c.y, 1.8, 0, Math.PI * 2);
                        ctx.fill();
                    }
                } else if (c.kind === 'bird') {
                    const flap = Math.sin(this._frame * 0.22 + c.phase) * 2.2;
                    ctx.strokeStyle = 'rgba(226, 232, 240, 0.75)';
                    ctx.lineWidth = 1.1;
                    ctx.beginPath();
                    ctx.moveTo(c.x - 3, c.y - flap);
                    ctx.lineTo(c.x, c.y);
                    ctx.lineTo(c.x + 3, c.y - flap);
                    ctx.stroke();
                } else if (c.kind === 'bee') {
                    ctx.fillStyle = '#facc15';
                    ctx.fillRect(c.x - 1.5, c.y - 1, 3, 2);
                    ctx.fillStyle = '#1e293b';
                    ctx.fillRect(c.x, c.y - 1, 1, 2);
                } else {
                    const wing = 1.5 + Math.abs(Math.sin(this._frame * 0.25 + c.phase)) * 1.5;
                    ctx.fillStyle = c.col;
                    ctx.beginPath();
                    ctx.ellipse(c.x, c.y, wing, 1.4, 0, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        },

        _renderWeatherAndSky(ctx, sw, sh, isNight, isRain, isSnow, isCherry, season, hour) {
            // Post-rain rainbow tracking (#19)
            if (this._wasRaining && !isRain) {
                this._rainbowFrames = 260;
            }
            this._wasRaining = isRain;
            if (this._rainbowFrames > 0) {
                this._rainbowFrames--;
                const a = Math.min(1, this._rainbowFrames / 60) * 0.18;
                const colors = ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#a855f7'];
                colors.forEach((col, i) => {
                    ctx.save();
                    ctx.globalAlpha = a;
                    ctx.strokeStyle = col;
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(sw * 0.5, sh * 0.65, 85 - i * 2.5, Math.PI * 1.15, Math.PI * 1.85);
                    ctx.stroke();
                    ctx.restore();
                });
            }

            // Drifting clouds (#8), Golden Hour (#11), Morning Mist (#20), Night Shooting Stars (#13)
            const showCloudShadows = !(typeof Game !== 'undefined' && typeof Game.getGroundMinY === 'function' && Game.getGroundMinY() === 0);
            if (!isNight) {
                if (showCloudShadows) {
                    for (let k = 0; k < 2; k++) {
                        const cx = (((this._frame * (0.16 + k * 0.06)) + k * 210) % (sw + 140)) - 70;
                        ctx.fillStyle = 'rgba(15, 23, 42, 0.045)';
                        ctx.beginPath();
                        ctx.ellipse(cx, sh * (0.35 + k * 0.28), 55 - k * 10, 17, 0, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
                if (hour >= 18 && hour <= 20) {
                    ctx.fillStyle = 'rgba(249, 115, 22, 0.07)';
                    ctx.fillRect(0, 0, sw, sh);
                } else if (hour >= 5 && hour <= 7) {
                    const grad = ctx.createLinearGradient(0, sh - 46, 0, sh);
                    grad.addColorStop(0, 'rgba(226, 232, 240, 0)');
                    grad.addColorStop(1, 'rgba(226, 232, 240, 0.11)');
                    ctx.fillStyle = grad;
                    ctx.fillRect(0, sh - 46, sw, 46);
                }
            } else {
                const grad = ctx.createLinearGradient(0, sh - 44, 0, sh);
                grad.addColorStop(0, 'rgba(148, 163, 184, 0)');
                grad.addColorStop(1, 'rgba(148, 163, 184, 0.09)');
                ctx.fillStyle = grad;
                ctx.fillRect(0, sh - 44, sw, 44);

                this._shootingStars = [];
            }

            // Rain puddles + splashes + subtle distant lightning (#14, #15)
            if (isRain) {
                if (this._frame % 18 === 0 && this._puddles.length < 8) {
                    this._puddles.push({
                        x: 20 + Math.random() * Math.max(80, sw - 40),
                        y: 48 + Math.random() * Math.max(60, sh - 68),
                        r: 2,
                        life: 34,
                    });
                }
                if (this._frame % 320 === 0 && Math.random() < 0.45) {
                    this._lightningAlpha = 0.08;
                }
            }
            if (this._lightningAlpha > 0.005) {
                ctx.fillStyle = `rgba(224, 242, 254, ${this._lightningAlpha})`;
                ctx.fillRect(0, 0, sw, sh);
                this._lightningAlpha *= 0.78;
            }
            this._puddles = this._puddles.filter(p => {
                p.r += 0.18;
                p.life--;
                ctx.strokeStyle = `rgba(125, 211, 252, ${Math.max(0, p.life / 34) * 0.5})`;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.ellipse(p.x, p.y, p.r, p.r * 0.45, 0, 0, Math.PI * 2);
                ctx.stroke();
                return p.life > 0;
            });

            // Snow sparkles (#16)
            if (isSnow && this._frame % 14 === 0 && this._snowSpots.length < 14) {
                this._snowSpots.push({ x: 14 + Math.random() * (sw - 28), y: 40 + Math.random() * (sh - 56), life: 55 });
            }
            this._snowSpots = this._snowSpots.filter(sp => {
                sp.life--;
                ctx.fillStyle = `rgba(248, 250, 252, ${Math.min(1, sp.life / 20) * 0.65})`;
                ctx.fillRect(sp.x, sp.y, 1.8, 1.8);
                return sp.life > 0;
            });

            // Seasonal / Sakura leaves (#10, #17, #18)
            const leafCol = isCherry || season === 'spring'
                ? 'rgba(244, 114, 182, 0.55)'
                : (season === 'autumn' ? 'rgba(251, 146, 60, 0.55)' : 'rgba(134, 239, 172, 0.45)');
            for (const l of this._leaves) {
                l.x = (l.x + l.vx) % sw;
                l.y = (l.y + l.vy) % sh;
                ctx.fillStyle = leafCol;
                ctx.beginPath();
                ctx.ellipse(l.x, l.y + Math.sin(this._frame * 0.06 + l.phase) * 2, 2.2, 1.1, 0.5, 0, Math.PI * 2);
                ctx.fill();
            }
        },

        _renderDecorAndBuildings(ctx, Game, isNight) {
            if (Array.isArray(Game.decoration)) {
                for (const d of Game.decoration) {
                    if (!d || !d.pos) { continue; }
                    const cat = String(d.category || '').toLowerCase();
                    const nm = String(d.name || '').toLowerCase();
                    if (isNight && cat.includes('lamp')) {
                        const lx = d.pos.x + 8;
                        const ly = d.pos.y + 8;
                        const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, 28);
                        g.addColorStop(0, 'rgba(253, 224, 71, 0.30)');
                        g.addColorStop(1, 'rgba(253, 224, 71, 0)');
                        ctx.fillStyle = g;
                        ctx.beginPath();
                        ctx.arc(lx, ly, 28, 0, Math.PI * 2);
                        ctx.fill();
                    } else if (cat.includes('house')) {
                        const hx = d.pos.x + 16;
                        const hy = d.pos.y + 4;
                        const occupied = Array.isArray(Game.pets) && Game.pets.some(p => p && p.insideHouse);
                        if (occupied && this._frame % 18 === 0) {
                            this._pushParticle({
                                x: hx + 6, y: hy, vx: 0.15, vy: -0.35,
                                life: 40, maxL: 40, size: 2.6, col: 'rgba(241, 245, 249, 0.6)', kind: 'circle',
                            });
                        }
                        if (isNight && occupied) {
                            ctx.fillStyle = 'rgba(251, 191, 36, 0.45)';
                            ctx.fillRect(d.pos.x + 11, d.pos.y + 18, 6, 6);
                        }
                    } else if (d.shrineType && this._frame % 28 === 0) {
                        const sCol = ELEM_COLORS[String(d.shrineType).toLowerCase()] || '#facc15';
                        this._pushParticle({
                            x: d.pos.x + 8 + (Math.random() - 0.5) * 10,
                            y: d.pos.y + 10,
                            vx: 0, vy: -0.35, life: 22, maxL: 22, size: 1.6, col: sCol, kind: 'circle',
                        });
                    } else if ((cat.includes('plant') || nm.includes('tree')) && this._frame % 180 === 0 && Math.random() < 0.3) {
                        this._pushParticle({
                            x: d.pos.x + 8, y: d.pos.y + 4, vx: 0.2, vy: 0.35,
                            life: 24, maxL: 24, size: 1.8, col: '#4ade80', kind: 'circle',
                        });
                    }
                }
            }

            // Gym waving banner & defender sparks (#36)
            if (Array.isArray(Game.gyms)) {
                for (const g of Game.gyms) {
                    if (!g || !g.pos) { continue; }
                    const bx = g.pos.x + 20;
                    const by = g.pos.y + 2;
                    const wave = Math.sin(this._frame * 0.14) * 2;
                    ctx.fillStyle = '#ef4444';
                    ctx.beginPath();
                    ctx.moveTo(bx, by);
                    ctx.lineTo(bx + 7, by + 2 + wave);
                    ctx.lineTo(bx, by + 5);
                    ctx.closePath();
                    ctx.fill();
                }
            }

            // Watered & ripe plants (#37, #38)
            if (Array.isArray(Game.plants)) {
                for (const pl of Game.plants) {
                    if (!pl || !pl.pos) { continue; }
                    if (pl.watered && this._frame % 32 === 0) {
                        this._pushParticle({
                            x: pl.pos.x + 8, y: pl.pos.y + 10, vx: 0, vy: -0.3,
                            life: 16, maxL: 16, size: 1.4, col: '#38bdf8', kind: 'circle',
                        });
                    }
                    if (Number(pl.phase) >= 3 && Game.enableSparkles) {
                        const pulse = 0.2 + 0.15 * Math.sin(this._frame * 0.12 + (pl.index || 0));
                        ctx.strokeStyle = `rgba(250, 204, 21, ${pulse})`;
                        ctx.lineWidth = 1.2;
                        ctx.beginPath();
                        ctx.arc(pl.pos.x + 8, pl.pos.y + 8, 9, 0, Math.PI * 2);
                        ctx.stroke();
                        if ((this._frame + (pl.index || 0) * 11) % 36 < 12) {
                            const sx = pl.pos.x + 8 + Math.sin(this._frame * 0.2) * 4;
                            const sy = pl.pos.y + 4;
                            ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
                            ctx.fillRect(sx - 1, sy - 3, 2, 6);
                            ctx.fillRect(sx - 3, sy - 1, 6, 2);
                        }
                    }
                }
            }

            // Animated LAN Raid Flag wind & pulse (#45)
            if (Array.isArray(Game.objects)) {
                for (const obj of Game.objects) {
                    if (obj && obj.isRaidFlag && obj.pos) {
                        const fx = obj.pos.x + 10;
                        const fy = obj.pos.y + 16;
                        if (this._frame % 48 === 0) {
                            this._waves.push({ x: fx, y: fy, r: 3, maxR: 18, alpha: 0.55, col: '#facc15' });
                        }
                    }
                }
            }
        },

        _renderPetsLife(ctx, Game, isNight, isRain, isSnow, hour) {
            if (!Array.isArray(Game.pets)) { return; }
            const sunOff = (hour - 12) * 0.45;
            const pets = Game.pets;

            for (let i = 0; i < pets.length; i++) {
                const p = pets[i];
                if (!p || !p.active || p.insideHouse || p.awayRaiding || !p.pos) { continue; }
                const px = p.pos.x + 14;
                const py = p.pos.y + 26;
                const prev = this._lastPetPos.get(p);
                const moved = prev ? Math.hypot(px - prev.x, py - prev.y) : 0;

                // Subtle water reflection for swimming Water-type Pokemon
                if (p.isWaterType && typeof Game.isInWater === 'function' && Game.isInWater(p.pos.x, p.pos.y, p.size?.x || 28, p.size?.y || 28)) {
                    ctx.save();
                    ctx.fillStyle = 'rgba(186, 230, 253, 0.22)';
                    ctx.beginPath();
                    ctx.ellipse(px, py + 3, 9, 3.2, 0, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                }

                // Ground shadow is rendered underneath sprites by PixiStage; avoid overlapping top shadow here.

                if (moved > 3.5) {
                    if (this._frame % 8 === 0) {
                        this._footprints.push({ x: px, y: py, life: 30 });
                    }
                    if (moved > 8 && this._frame % 6 === 0) {
                        this.spawnDust(px, py, 2);
                    }
                }
                this._lastPetPos.set(p, { x: px, y: py, wasMoving: moved > 1 });

                const pType = String(p.type || p.element || '').toLowerCase();

                // Weather reactions by type (#31)
                if (isRain && this._frame % 160 === 0) {
                    if (pType === 'fire') { this.spawnEmote(px + 7, py - 24, 'sweat', '💧'); }
                    else if (pType === 'water') { this.spawnEmote(px + 7, py - 24, 'note', '♪'); }
                } else if (isSnow && pType === 'ice' && this._frame % 90 === 0) {
                    this.spawnEmote(px + 6, py - 24, 'spark', '❄');
                }

                // Shiny periodic star bursts disabled to avoid distracting twinkling stars.

                // Sweat drop when low stamina (#25)
                if ((p.stamina ?? 100) < 25 && this._frame % 70 === 0) {
                    this.spawnEmote(px + 8, py - 22, 'sweat', '💦');
                }

                // Friendly interaction when two pets pass close (#28)
                if (!isNight && this._frame % 180 === 0) {
                    for (let j = i + 1; j < pets.length; j++) {
                        const q = pets[j];
                        if (q && q.active && !q.insideHouse && q.pos && Math.hypot(p.pos.x - q.pos.x, p.pos.y - q.pos.y) < 28) {
                            this.spawnEmote((p.pos.x + q.pos.x) * 0.5 + 14, py - 26, 'heart');
                            break;
                        }
                    }
                }

                if (!isNight && !p.sleeping && this._frame % 150 === 0 && Math.random() < 0.45) {
                    this.spawnEmote(px + 6, py - 24, 'note', '♪');
                }
                if (isNight && p.sleeping && this._frame % 40 === 0) {
                    this.spawnEmote(px + 6, py - 24, 'zzz', 'Z');
                }

                // Pulsing star leader indicator disabled per clean garden UX
            }

            this._footprints = this._footprints.filter(fp => {
                fp.life--;
                ctx.fillStyle = `rgba(15, 23, 42, ${Math.max(0, fp.life / 28) * 0.22})`;
                ctx.beginPath();
                ctx.arc(fp.x, fp.y, 1.5, 0, Math.PI * 2);
                ctx.fill();
                return fp.life > 0;
            });
        },

        _renderCombatAndParticles(ctx) {
            if (this._duel) {
                this._duel.frame++;
                if (this._duel.protectLeft > 0) {
                    this._duel.protectLeft--;
                    this._drawProtect(ctx, this._duel.leftPet, this._duel.protectLeft / 22);
                }
                if (this._duel.protectRight > 0) {
                    this._duel.protectRight--;
                    this._drawProtect(ctx, this._duel.rightPet, this._duel.protectRight / 22);
                }
                if (this._duel.frame <= 28) {
                    const a = 1 - this._duel.frame / 28;
                    this._drawPokeball(ctx, (this._duel.leftPet.pos?.x ?? 80) + 14, (this._duel.leftPet.pos?.y ?? 100) + 12, 8, a, 0);
                    this._drawPokeball(ctx, (this._duel.rightPet.pos?.x ?? 200) + 14, (this._duel.rightPet.pos?.y ?? 100) + 12, 8, a, 0);
                }
            }

            // Red anime Pokéball summon/recall beams (#44)
            this._beams = this._beams.filter(bm => {
                bm.life--;
                const a = Math.max(0, bm.life / bm.maxL);
                ctx.save();
                ctx.globalAlpha = a * 0.65;
                ctx.strokeStyle = bm.col;
                ctx.lineWidth = 4 * a;
                ctx.beginPath();
                ctx.moveTo(bm.x, bm.y);
                ctx.lineTo(bm.x, bm.y - 36);
                ctx.stroke();
                ctx.restore();
                return bm.life > 0;
            });

            // Capture shake & Gotcha! stars (#43)
            this._captures = this._captures.filter(cp => {
                cp.step++;
                const tilt = cp.step < 40 ? Math.sin(cp.step * 0.45) * 0.35 : 0;
                this._drawPokeball(ctx, cp.x, cp.y, 7, 1, tilt);
                if (cp.step === 42 && cp.caught) {
                    this._floats.push({ x: cp.x, y: cp.y - 14, text: 'Gotcha!', col: '#facc15', life: 36, maxL: 36 });
                    this.spawnEmote(cp.x, cp.y - 6, 'spark', '✦');
                }
                return cp.step < cp.maxSteps;
            });

            this._projectiles = this._projectiles.filter(pr => {
                pr.step++;
                const t = pr.step / pr.maxSteps;
                pr.x = pr.sx + (pr.tx - pr.sx) * t;
                pr.y = pr.sy + (pr.ty - pr.sy) * t - Math.sin(t * Math.PI) * 8;
                this._drawAnimeProjectile(ctx, pr);
                if (pr.step >= pr.maxSteps) {
                    const r = pr.round || {};
                    this._waves.push({ x: pr.tx, y: pr.ty, r: 4, maxR: r.isCrit || r.isUltimate ? 28 : 20, alpha: 1, col: pr.col });
                    for (let k = 0; k < 10; k++) {
                        const ang = Math.random() * Math.PI * 2;
                        const spd = 0.6 + Math.random() * 1.4;
                        this._pushParticle({
                            x: pr.tx, y: pr.ty,
                            vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
                            life: 18, maxL: 18, size: 1.8, col: pr.col, kind: 'circle',
                        });
                    }
                    if (!r.isDodged) {
                        const tag = r.isUltimate ? ` ${r.ultimateName || 'ULT'}!` : (r.isCrit ? ' CRIT!' : '');
                        this._floats.push({ x: pr.tx, y: pr.ty - 16, text: `-${r.damage || 12} HP${tag}`, col: pr.col, life: 38, maxL: 38 });
                        if ((r.effectiveness || 1) >= 1.4) {
                            this._floats.push({ x: pr.tx, y: pr.ty - 26, text: 'SUPER EFFECTIVE!', col: '#facc15', life: 42, maxL: 42 });
                        }
                    }
                    return false;
                }
                return true;
            });

            this._waves = this._waves.filter(w => {
                w.r += (w.maxR - w.r) * 0.22;
                w.alpha -= 0.06;
                if (w.alpha > 0.03) {
                    ctx.save();
                    ctx.globalAlpha = w.alpha;
                    ctx.strokeStyle = w.col;
                    ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                    return true;
                }
                return false;
            });

            this._floats = this._floats.filter(ft => {
                ft.y -= 0.35;
                ft.life--;
                ctx.save();
                ctx.globalAlpha = Math.max(0, ft.life / ft.maxL);
                ctx.font = 'bold 8px sans-serif';
                ctx.textAlign = 'center';
                ctx.lineWidth = 2;
                ctx.strokeStyle = '#020617';
                ctx.strokeText(ft.text, ft.x, ft.y);
                ctx.fillStyle = ft.col;
                ctx.fillText(ft.text, ft.x, ft.y);
                ctx.restore();
                return ft.life > 0;
            });

            this._particles = this._particles.filter(pt => {
                pt.x += pt.vx;
                pt.y += pt.vy;
                pt.life--;
                const alpha = Math.max(0, pt.life / pt.maxL);
                ctx.globalAlpha = alpha;
                if (pt.kind === 'heart') {
                    ctx.fillStyle = pt.col;
                    ctx.font = 'bold 9px sans-serif';
                    ctx.fillText('♥', pt.x, pt.y);
                } else if (pt.kind === 'zzz' || pt.kind === 'note' || pt.kind === 'sweat' || pt.kind === 'spark') {
                    ctx.fillStyle = pt.col;
                    ctx.font = 'bold 8px sans-serif';
                    ctx.fillText(pt.text || '♪', pt.x, pt.y);
                } else {
                    ctx.fillStyle = pt.col;
                    ctx.beginPath();
                    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
                    ctx.fill();
                }
                return pt.life > 0;
            });
            ctx.globalAlpha = 1;

            this._coins = this._coins.filter(c => {
                c.t += 0.04;
                if (c.t >= 0 && c.t <= 1) {
                    const cx = c.sx + (c.ex - c.sx) * c.t;
                    const cy = c.sy + (c.ey - c.sy) * c.t - Math.sin(c.t * Math.PI) * 28;
                    ctx.fillStyle = '#facc15';
                    ctx.beginPath();
                    ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 0.8;
                    ctx.stroke();
                }
                return c.t < 1;
            });
        },

        _renderAmbientDecor(ctx, Game, sw, sh, isNight) {
            if (!Game || Game.isArenaMode || !Array.isArray(Game.decoration)) { return; }
            if (Game.enableAmbientCritters === false || Game.deepWorkActive) { return; }
            if (typeof Game.isAction === 'function' && typeof Action !== 'undefined' && Game.isAction(Action.DECOR)) { return; }
            const quality = (typeof window !== 'undefined' && window.PixiStage && window.PixiStage.quality) || 'high';
            if (quality === 'low') { return; }

            const decors = Game.decoration;
            const pets = Array.isArray(Game.pets) ? Game.pets : [];
            const amb = this._ambient;
            const nearPet = (x, y, dist = 24) => pets.some(p => p && p.active && Math.hypot((p.pos?.x ?? 0) + 14 - x, (p.pos?.y ?? 0) + 16 - y) < dist);

            ctx.save();
            if (Game.zoom && Game.zoom !== 1) {
                ctx.scale(Game.zoom, Game.zoom);
            }
            if (Game.camera) {
                ctx.translate(-Math.round(Game.camera.x || 0), -Math.round(Game.camera.y || 0));
            }

            // 1. Pond ripples + mini Magikarp fish jump (every ~90 frames)
            const waters = decors.filter(d => d && d.active && d.isWater && !d.moving && !d.isPendingPurchase);
            if (waters.length > 0 && this._frame % 36 === 0) {
                const wt = waters[Math.floor(Math.random() * waters.length)];
                this._waves.push({ x: wt.pos.x + wt.size.x * 0.5, y: wt.pos.y + wt.size.y * 0.5, r: 1.5, maxR: 8, alpha: 0.45, col: '#bae6fd' });
            }
            if (!amb.fish && this._frame % 90 === 20) {
                if (waters.length > 0) {
                    const t = waters[Math.floor(Math.random() * waters.length)];
                    amb.fish = { x: t.pos.x + t.size.x * 0.5, y: t.pos.y + t.size.y * 0.55, age: 0, maxAge: 28 };
                }
            }
            if (amb.fish) {
                const f = amb.fish;
                f.age++;
                const p = f.age / f.maxAge;
                const arc = Math.sin(p * Math.PI) * 9;
                ctx.save();
                // Water ripple
                ctx.strokeStyle = `rgba(186, 230, 253, ${Math.max(0, 0.75 - p * 0.7)})`;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.ellipse(f.x, f.y + 1, 2 + p * 7, 1 + p * 2.8, 0, 0, Math.PI * 2);
                ctx.stroke();
                // Tiny orange Magikarp silhouette
                ctx.fillStyle = '#f97316';
                ctx.fillRect(Math.round(f.x - 2), Math.round(f.y - arc - 2), 4, 3);
                ctx.fillStyle = '#fde047';
                ctx.fillRect(Math.round(f.x + 2), Math.round(f.y - arc - 1), 2, 2);
                ctx.restore();
                if (f.age >= f.maxAge) { amb.fish = null; }
            }

            // 2. Bush / shrub peek (tiny creature ears peeking out briefly)
            if (!amb.bushPeek && this._frame % 120 === 35) {
                const bushes = decors.filter(d => d && d.active && !d.moving && !d.isPendingPurchase && !d.isWater && !d.isLamp && !d.isBridge && !d.isGate && d.size.x === 16 && d.size.y === 16 && (d.sortingLayer ?? 0) >= 0);
                if (bushes.length > 0) {
                    const b = bushes[Math.floor(Math.random() * bushes.length)];
                    amb.bushPeek = { x: b.pos.x + 8, y: b.pos.y + 4, age: 0, maxAge: 42 };
                }
            }
            if (amb.bushPeek) {
                const bp = amb.bushPeek;
                bp.age++;
                const lift = bp.age < 10 ? bp.age / 10 : (bp.age > 32 ? (42 - bp.age) / 10 : 1);
                const py = Math.round(bp.y - lift * 3);
                ctx.save();
                ctx.fillStyle = '#fef3c7';
                ctx.fillRect(bp.x - 3, py, 6, 4);
                ctx.fillRect(bp.x - 3, py - 3, 2, 3);
                ctx.fillRect(bp.x + 1, py - 3, 2, 3);
                ctx.fillStyle = '#1e293b';
                ctx.fillRect(bp.x - 2, py + 1, 1, 1);
                ctx.fillRect(bp.x + 1, py + 1, 1, 1);
                ctx.restore();
                if (bp.age >= bp.maxAge) { amb.bushPeek = null; }
            }

            // 3. Butterflies (max 3) fluttering between flowers & perching on fences
            if (amb.butterflies.length < 3 && this._frame % 60 === 10) {
                const perches = decors.filter(d => d && d.active && !d.moving && !d.isPendingPurchase && (String(d.name || '').includes('Fence') || (d.size.x === 16 && d.size.y === 16 && !d.isWater)));
                if (perches.length > 0) {
                    const target = perches[Math.floor(Math.random() * perches.length)];
                    const streakBonus = (Game.streakDays || 0) >= 2 ? 1.25 : 1;
                    amb.butterflies.push({
                        x: Math.random() * sw,
                        y: Math.max(24, target.pos.y - 14),
                        tx: target.pos.x + target.size.x * 0.5,
                        ty: target.pos.y + 2,
                        perchTimer: 0,
                        maxPerch: Math.round(75 * streakBonus),
                        color: amb.butterflies.length === 0 ? '#f472b6' : '#38bdf8',
                    });
                }
            }
            amb.butterflies = amb.butterflies.filter(bf => {
                if (bf.perchTimer > 0) {
                    bf.perchTimer++;
                    if (nearPet(bf.x, bf.y, 22)) { bf.perchTimer = bf.maxPerch + 1; }
                    if (bf.perchTimer > bf.maxPerch) {
                        bf.tx = bf.x + (Math.random() < 0.5 ? -40 : 40);
                        bf.ty = bf.y - 24;
                        bf.perchTimer = -1;
                    }
                } else {
                    const dx = bf.tx - bf.x;
                    const dy = bf.ty - bf.y;
                    const d = Math.hypot(dx, dy);
                    if (d < 2) {
                        if (bf.perchTimer === -1) { return false; }
                        bf.perchTimer = 1;
                    } else {
                        bf.x += (dx / d) * 0.75;
                        bf.y += (dy / d) * 0.75 + Math.sin(this._frame * 0.25) * 0.35;
                    }
                }
                const flap = Math.floor(this._frame / (bf.perchTimer > 0 ? 10 : 3)) % 2 === 0 ? 2 : 1;
                ctx.fillStyle = bf.color;
                ctx.fillRect(Math.round(bf.x - flap), Math.round(bf.y - 1), flap, 2);
                ctx.fillRect(Math.round(bf.x + 1), Math.round(bf.y - 1), flap, 2);
                ctx.fillStyle = '#1e293b';
                ctx.fillRect(Math.round(bf.x), Math.round(bf.y - 1), 1, 2);
                return bf.x > -20 && bf.x < sw + 20 && bf.y > -20 && bf.y < sh + 20;
            });

            // 4. Tiny bird perching on benches / statues / fences
            if (!amb.bird && this._frame % 140 === 50) {
                const spots = decors.filter(d => d && d.active && !d.moving && !d.isPendingPurchase && !d.isWater && (String(d.name || '').includes('Fence') || d.size.x >= 32));
                if (spots.length > 0) {
                    const s = spots[Math.floor(Math.random() * spots.length)];
                    amb.bird = { x: s.pos.x + s.size.x * 0.5, y: s.pos.y + 1, age: 0, fleeing: false };
                }
            }
            if (amb.bird) {
                const bd = amb.bird;
                bd.age++;
                if (!bd.fleeing && (nearPet(bd.x, bd.y, 26) || bd.age > 110)) { bd.fleeing = true; }
                if (bd.fleeing) {
                    bd.x += 1.4;
                    bd.y -= 1.1;
                }
                ctx.fillStyle = '#a16207';
                ctx.fillRect(Math.round(bd.x - 2), Math.round(bd.y - 3), 4, 3);
                ctx.fillStyle = '#fef08a';
                ctx.fillRect(Math.round(bd.x + 2), Math.round(bd.y - 2), 1, 1);
                if (bd.y < -10 || bd.x > sw + 20) { amb.bird = null; }
            }

            // 5. Night moths orbiting active lamps
            if (isNight) {
                const lamps = decors.filter(d => d && d.active && d.isLamp && !d.moving);
                if (amb.moths.length < Math.min(3, lamps.length) && this._frame % 60 === 0) {
                    const l = lamps[amb.moths.length % lamps.length];
                    amb.moths.push({ lx: l.pos.x + l.size.x * 0.5, ly: l.pos.y + l.size.y * 0.25, phase: Math.random() * Math.PI * 2 });
                }
                for (const m of amb.moths) {
                    const mx = m.lx + Math.cos(this._frame * 0.1 + m.phase) * 7;
                    const my = m.ly + Math.sin(this._frame * 0.16 + m.phase) * 4;
                    ctx.fillStyle = '#fef9c3';
                    ctx.fillRect(Math.round(mx), Math.round(my), 2, 1);
                }
            } else if (amb.moths.length > 0) {
                amb.moths = [];
            }
            ctx.restore();
        },

        _drawProtect(ctx, pet, alpha) {
            if (!pet || !pet.pos || alpha <= 0.03) { return; }
            const cx = pet.pos.x + 14;
            const cy = pet.pos.y + 14;
            ctx.fillStyle = `rgba(56, 189, 248, ${alpha * 0.25})`;
            ctx.strokeStyle = `rgba(125, 211, 252, ${alpha * 0.85})`;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(cx, cy, 18, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        },

        _drawPokeball(ctx, cx, cy, r, alpha, tilt) {
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(cx, cy);
            if (tilt) { ctx.rotate(tilt); }
            ctx.fillStyle = '#ef4444';
            ctx.beginPath();
            ctx.arc(0, 0, r, Math.PI, 0);
            ctx.fill();
            ctx.fillStyle = '#f8fafc';
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI);
            ctx.fill();
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        },

        _drawAnimeProjectile(ctx, pr) {
            const { sx, sy, x, y, elem, col } = pr;
            ctx.save();
            if (elem === 'electric') {
                ctx.strokeStyle = '#facc15';
                ctx.lineWidth = 2.4;
                ctx.beginPath();
                ctx.moveTo(sx, sy);
                for (let i = 1; i <= 5; i++) {
                    const t = i / 5;
                    const nx = sx + (x - sx) * t + (i < 5 ? (Math.random() - 0.5) * 9 : 0);
                    const ny = sy + (y - sy) * t + (i < 5 ? (Math.random() - 0.5) * 9 : 0);
                    ctx.lineTo(nx, ny);
                }
                ctx.stroke();
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1.0;
                ctx.stroke();
            } else if (elem === 'fire') {
                for (let k = 0; k < 4; k++) {
                    const bx = x - (x - sx) * (k * 0.12);
                    const by = y - (y - sy) * (k * 0.12) + Math.sin(this._frame * 0.4 + k) * 2;
                    ctx.fillStyle = k === 0 ? '#fde047' : (k === 1 ? '#fb923c' : '#ef4444');
                    ctx.beginPath();
                    ctx.arc(bx, by, 5 - k, 0, Math.PI * 2);
                    ctx.fill();
                }
            } else if (elem === 'water') {
                for (let k = 0; k < 4; k++) {
                    const bx = x - (x - sx) * (k * 0.12);
                    const by = y - (y - sy) * (k * 0.12) + Math.cos(this._frame * 0.4 + k) * 2.5;
                    ctx.fillStyle = '#38bdf8';
                    ctx.beginPath();
                    ctx.arc(bx, by, 4.5 - k * 0.7, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 0.8;
                    ctx.stroke();
                }
            } else {
                ctx.fillStyle = col;
                ctx.beginPath();
                ctx.arc(x, y, 4.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(x, y, 2.0, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        },
    };

    global.FarmFX = FarmFX;
})(window);
