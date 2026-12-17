/**
 * FarmFX — Modular Canvas 2D Visual & Anime Effects Engine for wPokemon Farm.
 * Renders ambient nature (swaying grass, wildflowers, butterflies/fireflies, water ripples,
 * clouds, rain puddles, dawn/dusk mist), pet life FX (footprints, dust, passive elemental sparks,
 * Zzz/hearts/notes, house smoke & warm night windows, lamp halos, harvest sparkles), and
 * anime-style Farm Duel effects (Pokéball entry/exit, Protect shield, trailing HP, gold coins).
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

    const FarmFX = {
        _inited: false,
        _frame: 0,
        _tufts: [],
        _flowers: [],
        _critters: [],
        _leaves: [],
        _puddles: [],
        _footprints: [],
        _particles: [],
        _projectiles: [],
        _waves: [],
        _floats: [],
        _coins: [],
        _duel: null,
        _lastPetPos: new Map(),

        init(w, h) {
            if (this._inited) { return; }
            this._inited = true;
            const sw = Math.max(240, w || 480);
            const sh = Math.max(160, h || 260);

            for (let i = 0; i < 24; i++) {
                this._tufts.push({
                    x: Math.random() * sw,
                    y: 44 + Math.random() * Math.max(60, sh - 60),
                    phase: Math.random() * Math.PI * 2,
                    h: 3 + Math.random() * 3,
                });
            }
            const flowerCols = ['#f472b6', '#facc15', '#60a5fa', '#c084fc', '#fb923c'];
            for (let i = 0; i < 14; i++) {
                this._flowers.push({
                    x: 16 + Math.random() * Math.max(100, sw - 32),
                    y: 48 + Math.random() * Math.max(60, sh - 68),
                    col: flowerCols[i % flowerCols.length],
                    phase: Math.random() * Math.PI * 2,
                });
            }
            for (let i = 0; i < 5; i++) {
                this._critters.push({
                    x: Math.random() * sw,
                    y: 36 + Math.random() * Math.max(60, sh - 60),
                    vx: (Math.random() - 0.5) * 0.6,
                    vy: (Math.random() - 0.5) * 0.4,
                    phase: Math.random() * Math.PI * 2,
                    col: i % 2 === 0 ? '#f472b6' : '#facc15',
                });
            }
            for (let i = 0; i < 5; i++) {
                this._leaves.push({
                    x: Math.random() * sw,
                    y: Math.random() * sh,
                    vx: 0.35 + Math.random() * 0.3,
                    vy: 0.2 + Math.random() * 0.2,
                    phase: Math.random() * Math.PI * 2,
                });
            }
        },

        spawnDust(x, y, count = 4) {
            for (let i = 0; i < count; i++) {
                this._particles.push({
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
            this._particles.push({
                x,
                y,
                vx: (Math.random() - 0.5) * 0.25,
                vy: -0.45,
                life: 44,
                maxL: 44,
                size: 4,
                col: kind === 'heart' ? '#fb7185' : (kind === 'note' ? '#38bdf8' : '#facc15'),
                kind,
                text,
            });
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
        },

        triggerProtect(pet) {
            if (!this._duel) { return; }
            if (pet === this._duel.leftPet) { this._duel.protectLeft = 24; }
            if (pet === this._duel.rightPet) { this._duel.protectRight = 24; }
            const cx = (pet?.pos?.x ?? 100) + 14;
            const cy = (pet?.pos?.y ?? 100) + 4;
            this._floats.push({ x: cx, y: cy, text: 'DODGE!', col: '#cbd5e1', life: 36, maxL: 36 });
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
            }
            this._duel = null;
        },

        render(ctx, Game) {
            if (!ctx || !Game || !Game.windowSizeScaled) { return; }
            const sw = Game.windowSizeScaled.x || 480;
            const sh = Game.windowSizeScaled.y || 260;
            const scale = Game.pixelScale || 1;
            this.init(sw, sh);
            this._frame++;

            ctx.save();
            ctx.scale(scale, scale);

            const isNight = Boolean(Game.nightOverlayActive);
            const isRain = (typeof WeatherSystem !== 'undefined' && WeatherSystem.current === 'rain');

            // 1. Swaying grass tufts & wildflowers (#1, #2)
            const sway = Math.sin(this._frame * 0.05) * 1.6;
            ctx.lineWidth = 1;
            for (const t of this._tufts) {
                const s = Math.sin(this._frame * 0.05 + t.phase) * 1.4;
                ctx.strokeStyle = isNight ? 'rgba(34, 197, 94, 0.25)' : 'rgba(74, 222, 128, 0.35)';
                ctx.beginPath();
                ctx.moveTo(t.x, t.y);
                ctx.lineTo(t.x + s, t.y - t.h);
                ctx.moveTo(t.x + 2, t.y);
                ctx.lineTo(t.x + 2 + s * 0.8, t.y - t.h * 0.8);
                ctx.stroke();
            }
            for (const f of this._flowers) {
                const fx = f.x + Math.sin(this._frame * 0.04 + f.phase) * 0.8;
                ctx.fillStyle = f.col;
                ctx.globalAlpha = isNight ? 0.55 : 0.85;
                ctx.beginPath();
                ctx.arc(fx, f.y, 1.8, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;

            // 2. Drifting soft cloud shadows during day (#5) & low dawn/dusk mist (#8)
            if (!isNight) {
                const cx = ((this._frame * 0.18) % (sw + 140)) - 70;
                ctx.fillStyle = 'rgba(15, 23, 42, 0.05)';
                ctx.beginPath();
                ctx.ellipse(cx, sh * 0.45, 55, 18, 0, 0, Math.PI * 2);
                ctx.fill();
            } else {
                const grad = ctx.createLinearGradient(0, sh - 44, 0, sh);
                grad.addColorStop(0, 'rgba(148, 163, 184, 0)');
                grad.addColorStop(1, 'rgba(148, 163, 184, 0.09)');
                ctx.fillStyle = grad;
                ctx.fillRect(0, sh - 44, sw, 44);
            }

            // 3. Rain puddles (#7)
            if (isRain && this._frame % 20 === 0 && this._puddles.length < 7) {
                this._puddles.push({
                    x: 20 + Math.random() * Math.max(80, sw - 40),
                    y: 48 + Math.random() * Math.max(60, sh - 68),
                    r: 2,
                    life: 36,
                });
            }
            this._puddles = this._puddles.filter(p => {
                p.r += 0.18;
                p.life--;
                ctx.strokeStyle = `rgba(125, 211, 252, ${Math.max(0, p.life / 36) * 0.5})`;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.ellipse(p.x, p.y, p.r, p.r * 0.45, 0, 0, Math.PI * 2);
                ctx.stroke();
                return p.life > 0;
            });

            // 4. Falling breeze leaves (#6)
            for (const l of this._leaves) {
                l.x = (l.x + l.vx) % sw;
                l.y = (l.y + l.vy) % sh;
                ctx.fillStyle = 'rgba(134, 239, 172, 0.45)';
                ctx.beginPath();
                ctx.ellipse(l.x, l.y + Math.sin(this._frame * 0.06 + l.phase) * 2, 2.2, 1.1, 0.5, 0, Math.PI * 2);
                ctx.fill();
            }

            // 5. Daytime butterflies / Nighttime fireflies (#3)
            for (const c of this._critters) {
                c.x += c.vx + Math.sin(this._frame * 0.05 + c.phase) * 0.2;
                c.y += c.vy + Math.cos(this._frame * 0.06 + c.phase) * 0.2;
                if (c.x < 10 || c.x > sw - 10) { c.vx *= -1; }
                if (c.y < 32 || c.y > sh - 16) { c.vy *= -1; }
                if (isNight) {
                    const pulse = 0.4 + 0.6 * Math.abs(Math.sin(this._frame * 0.08 + c.phase));
                    ctx.fillStyle = `rgba(250, 204, 21, ${pulse})`;
                    ctx.beginPath();
                    ctx.arc(c.x, c.y, 1.8, 0, Math.PI * 2);
                    ctx.fill();
                } else {
                    const wing = 1.5 + Math.abs(Math.sin(this._frame * 0.25 + c.phase)) * 1.5;
                    ctx.fillStyle = c.col;
                    ctx.beginPath();
                    ctx.ellipse(c.x, c.y, wing, 1.4, 0, 0, Math.PI * 2);
                    ctx.fill();
                }
            }

            // 6. Decorations: Lamps radial glow (#23), Houses chimney smoke & night window (#21, #22)
            if (Array.isArray(Game.decoration)) {
                for (const d of Game.decoration) {
                    if (!d || !d.pos) { continue; }
                    const cat = (d.category || '').toLowerCase();
                    if (isNight && cat.includes('lamp')) {
                        const lx = d.pos.x + 8;
                        const ly = d.pos.y + 8;
                        const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, 28);
                        g.addColorStop(0, 'rgba(253, 224, 71, 0.28)');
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
                            this._particles.push({
                                x: hx + 6,
                                y: hy,
                                vx: 0.15,
                                vy: -0.35,
                                life: 40,
                                maxL: 40,
                                size: 2.6,
                                col: 'rgba(241, 245, 249, 0.6)',
                                kind: 'circle',
                            });
                        }
                        if (isNight && occupied) {
                            ctx.fillStyle = 'rgba(251, 191, 36, 0.45)';
                            ctx.fillRect(d.pos.x + 11, d.pos.y + 18, 6, 6);
                        }
                    }
                }
            }

            // 7. Harvestable plant golden sparkles (#24)
            if (Array.isArray(Game.plants)) {
                for (const pl of Game.plants) {
                    if (pl && pl.pos && Number(pl.phase) >= 3 && (this._frame + (pl.index || 0) * 11) % 36 < 12) {
                        const sx = pl.pos.x + 8 + Math.sin(this._frame * 0.2) * 4;
                        const sy = pl.pos.y + 4;
                        ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
                        ctx.fillRect(sx - 1, sy - 3, 2, 6);
                        ctx.fillRect(sx - 3, sy - 1, 6, 2);
                    }
                }
            }

            // 8. Pet footprints (#11), soft oval shadows (#17), dust (#12), passive elemental sparks (#18), Zzz (#15), notes/hearts
            if (Array.isArray(Game.pets)) {
                for (const p of Game.pets) {
                    if (!p || !p.active || p.insideHouse || p.awayRaiding || !p.pos) { continue; }
                    const px = p.pos.x + 14;
                    const py = p.pos.y + 26;
                    const prev = this._lastPetPos.get(p);
                    const moved = prev ? Math.hypot(px - prev.x, py - prev.y) : 0;

                    // Soft radial oval shadow under every pet (#17)
                    const gSh = ctx.createRadialGradient(px, py + 1, 1, px, py + 1, 10);
                    gSh.addColorStop(0, 'rgba(2, 6, 23, 0.34)');
                    gSh.addColorStop(1, 'rgba(2, 6, 23, 0)');
                    ctx.fillStyle = gSh;
                    ctx.beginPath();
                    ctx.ellipse(px, py + 1, 10, 3.6, 0, 0, Math.PI * 2);
                    ctx.fill();

                    if (moved > 3.5) {
                        if (this._frame % 8 === 0) {
                            this._footprints.push({ x: px, y: py, life: 30 });
                        }
                        if (moved > 8 && this._frame % 6 === 0) {
                            this.spawnDust(px, py, 2); // Running/jump dust puffs (#12)
                        }
                    }
                    this._lastPetPos.set(p, { x: px, y: py, wasMoving: moved > 1 });

                    const pType = String(p.type || p.element || '').toLowerCase();
                    if (this._frame % 22 === 0 && pType) {
                        const col = ELEM_COLORS[pType];
                        if (col) {
                            this._particles.push({
                                x: px + (Math.random() - 0.5) * 14,
                                y: py - 10 + (Math.random() - 0.5) * 8,
                                vx: 0,
                                vy: -0.35,
                                life: 18,
                                maxL: 18,
                                size: 1.7,
                                col,
                                kind: 'circle',
                            });
                        }
                    }
                    // Happy musical notes or hearts occasionally when mood/hunger is good (#16)
                    if (!isNight && !p.sleeping && this._frame % 150 === 0 && Math.random() < 0.45) {
                        this.spawnEmote(px + 6, py - 24, 'note', '♪');
                    }
                    if (isNight && p.sleeping && this._frame % 40 === 0) {
                        this.spawnEmote(px + 6, py - 24, 'zzz', 'Z');
                    }
                    // Golden streak crown above leader in the farm too (#87)
                    if (p.isLeader && !p.sleeping) {
                        ctx.fillStyle = '#facc15';
                        ctx.fillRect(px - 4, py - 30, 8, 2.5);
                        ctx.fillRect(px - 4, py - 32, 2, 2);
                        ctx.fillRect(px - 1, py - 33, 2, 3);
                        ctx.fillRect(px + 2, py - 32, 2, 2);
                    }
                }
            }

            this._footprints = this._footprints.filter(fp => {
                fp.life--;
                ctx.fillStyle = `rgba(15, 23, 42, ${Math.max(0, fp.life / 28) * 0.22})`;
                ctx.beginPath();
                ctx.arc(fp.x, fp.y, 1.5, 0, Math.PI * 2);
                ctx.fill();
                return fp.life > 0;
            });

            // 9. Duel overlay FX: Protect shield & Pokéball entry (#47)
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
                    this._drawPokeball(ctx, (this._duel.leftPet.pos?.x ?? 80) + 14, (this._duel.leftPet.pos?.y ?? 100) + 12, 8, a);
                    this._drawPokeball(ctx, (this._duel.rightPet.pos?.x ?? 200) + 14, (this._duel.rightPet.pos?.y ?? 100) + 12, 8, a);
                }
            }

            // 9b. Anime elemental projectiles, shockwaves, and floating damage text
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
                        this._particles.push({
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
                ctx.fillStyle = '#020617';
                ctx.fillText(ft.text, ft.x + 0.7, ft.y + 0.7);
                ctx.fillStyle = ft.col;
                ctx.fillText(ft.text, ft.x, ft.y);
                ctx.restore();
                return ft.life > 0;
            });

            // 10. Particles & arcing gold coins (#30)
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
                } else if (pt.kind === 'zzz' || pt.kind === 'note') {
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

        _drawPokeball(ctx, cx, cy, r, alpha) {
            ctx.globalAlpha = alpha;
            ctx.fillStyle = '#ef4444';
            ctx.beginPath();
            ctx.arc(cx, cy, r, Math.PI, 0);
            ctx.fill();
            ctx.fillStyle = '#f8fafc';
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI);
            ctx.fill();
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 1;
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
