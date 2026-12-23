/**
 * Grid-based obstacle collision and A* pathfinding for characters.
 * Works both in the browser webview (global `Navigation`) and in Node.js tests.
 */
class Navigation {
    static CELL_SIZE = 8;
    static FOOT_WIDTH = 12;
    static FOOT_HEIGHT = 10;

    static WATER_SPECIES = new Set([
        'squirtle', 'wartortle', 'blastoise',
        'totodile', 'croconaw', 'feraligatr',
        'mudkip', 'marshtomp', 'swampert',
        'piplup', 'prinplup', 'empoleon',
        'oshawott', 'dewott', 'samurott',
        'vaporeon', 'gyarados',
    ]);

    static FLYING_SPECIES = new Set([
        'charizard', 'butterfree', 'beedrill', 'pidgey', 'pidgeotto', 'pidgeot',
        'zubat', 'golbat', 'crobat', 'dragonite', 'togetic', 'rayquaza',
    ]);

    /**
     * Returns true if the given species or form name is a Water-type capable of swimming in ponds.
     */
    static isWaterSpecies(name) {
        if (typeof name !== 'string') { return false; }
        return Navigation.WATER_SPECIES.has(name.trim().toLowerCase());
    }

    /**
     * Returns true if the given species or form name can fly over low fences and water.
     */
    static isFlyingSpecies(name) {
        if (typeof name !== 'string') { return false; }
        return Navigation.FLYING_SPECIES.has(name.trim().toLowerCase());
    }

    /**
     * Computes the ground-contact bounding box (feet) of a character at (x, y).
     * Using the bottom footprint preserves 2.5D depth where sprites can pass
     * behind the upper portion of tall trees, fences, and houses.
     */
    static getFootBox(x, y, spriteWidth, spriteHeight) {
        const width = spriteWidth > 32
            ? Math.max(Navigation.FOOT_WIDTH, Math.round(spriteWidth * 0.72))
            : Math.min(Navigation.FOOT_WIDTH, Math.max(6, spriteWidth - 4));
        const height = spriteHeight > 32
            ? Math.max(Navigation.FOOT_HEIGHT, Math.round(spriteHeight * 0.36))
            : Math.min(Navigation.FOOT_HEIGHT, Math.max(6, spriteHeight));
        return {
            x: x + Math.floor((spriteWidth - width) / 2),
            y: y + spriteHeight - height,
            width,
            height,
        };
    }

    /**
     * Extracts solid collision rectangles from active decorations.
     * Water tiles (Pond) block their full area unless `options.allowWater` is true;
     * tall solid structures block their 16px base footprint.
     */
    static getObstacleRects(decorations, options = {}) {
        const rects = [];
        if (!Array.isArray(decorations)) { return rects; }
        const allowWater = Boolean(options && options.allowWater);
        const allowFlying = Boolean(options && options.allowFlying);

        // Collect bridge rects first so water tiles covered by bridges become walkable
        const bridges = [];
        for (const decor of decorations) {
            if (!decor || !decor.active || decor.moving || decor.isPendingPurchase) { continue; }
            if (decor.isBridge) {
                bridges.push({
                    x: decor.pos?.x ?? 0,
                    y: decor.pos?.y ?? 0,
                    width: decor.size?.x ?? 16,
                    height: decor.size?.y ?? 16,
                });
            }
        }

        for (const decor of decorations) {
            if (!decor || !decor.active) { continue; }
            if (decor.isPlant || decor.moving || decor.isPendingPurchase || decor.isBridge) { continue; }
            if (decor.isGate && decor.isOpen) { continue; }

            const isWater = Boolean(decor.isWater);
            const isGround = decor.sortingLayer < 0;
            if (isGround && !isWater) { continue; }
            if (isWater && allowWater) { continue; }

            const isVegetation = Boolean(
                !isWater && !decor.isLamp && !decor.isFence && !decor.isGate && !decor.isHouse && !decor.isGym && (
                    String(decor.category || '').toUpperCase() === 'DECOR_PLANTS' ||
                    /\b(tree|bush|shrub|hedge|flower|plant|palm|cactus|bonsai|ivy|fern|bamboo|mushroom|moss|clover|tulip|rose|sunflower)s?\b/i.test(decor.name || '')
                )
            );
            if (isVegetation) { continue; }

            const w = decor.size?.x ?? 16;
            const h = decor.size?.y ?? 16;
            const x = decor.pos?.x ?? 0;
            const y = decor.pos?.y ?? 0;

            if (isWater) {
                const cx = x + w / 2;
                const cy = y + h / 2;
                const coveredByBridge = bridges.some(b =>
                    cx >= b.x && cx <= b.x + b.width && cy >= b.y && cy <= b.y + b.height
                );
                if (coveredByBridge) { continue; }
            }

            const isNamedDecor = Boolean(
                decor.isFence ||
                decor.isGate ||
                decor.isLamp ||
                decor.isHouse ||
                decor.isGym ||
                decor.name ||
                decor.category
            );
            const isFence = Boolean(
                decor.isFence ||
                decor.isGate ||
                /fence/i.test(decor.name || '') ||
                String(decor.category || '').toUpperCase() === 'FENCES'
            );

            if (isFence) {
                const pad = 3;
                rects.push({
                    x: x - pad,
                    y: y - pad,
                    width: w + pad * 2,
                    height: h + pad * 2,
                    isWater: false,
                });
            } else if (!isWater && isNamedDecor) {
                const pad = 3;
                if (h <= 32) {
                    rects.push({
                        x: x - pad,
                        y: y - pad,
                        width: w + pad * 2,
                        height: h + pad * 2,
                        isWater: false,
                    });
                } else {
                    rects.push({
                        x: x - pad,
                        y: y + h - 20 - pad,
                        width: w + pad * 2,
                        height: 20 + pad * 2,
                        isWater: false,
                    });
                }
            } else if (isWater || h <= 16) {
                rects.push({ x, y, width: w, height: h, isWater });
            } else {
                rects.push({ x, y: y + h - 16, width: w, height: 16, isWater: false });
            }
        }
        if (!allowWater && typeof Game !== 'undefined' && typeof Game.getNaturalPondRect === 'function') {
            const pond = Game.getNaturalPondRect();
            if (pond) { rects.push({ ...pond, isWater: true }); }
        }
        if (typeof Game !== 'undefined' && typeof Game.getGroundMinY === 'function' && !Game.isArenaMode) {
            const skyH = Game.getGroundMinY();
            if (skyH > 0) {
                rects.push({ x: 0, y: 0, width: 4000, height: skyH, isWater: false });
            }
        }
        return rects;
    }

    /**
     * Axis-aligned bounding box overlap check (strictly overlapping, touching edges allowed).
     */
    static rectsOverlap(a, b) {
        return (
            a.x < b.x + b.width &&
            a.x + a.width > b.x &&
            a.y < b.y + b.height &&
            a.y + a.height > b.y
        );
    }

    /**
     * Returns true if the character placed at top-left (x, y) collides with any obstacle.
     */
    static collidesAt(x, y, spriteWidth, spriteHeight, obstacles) {
        if (!obstacles || obstacles.length === 0) { return false; }
        const foot = Navigation.getFootBox(x, y, spriteWidth, spriteHeight);
        for (let i = 0; i < obstacles.length; i++) {
            if (Navigation.rectsOverlap(foot, obstacles[i])) {
                return true;
            }
        }
        return false;
    }

    /**
     * Computes overlap area between character footbox at (x, y) and all obstacles.
     * Used to let characters escape if a decoration was placed on top of them.
     */
    static overlapAreaAt(x, y, spriteWidth, spriteHeight, obstacles) {
        if (!obstacles || obstacles.length === 0) { return 0; }
        const foot = Navigation.getFootBox(x, y, spriteWidth, spriteHeight);
        let area = 0;
        for (let i = 0; i < obstacles.length; i++) {
            const o = obstacles[i];
            const ox = Math.max(0, Math.min(foot.x + foot.width, o.x + o.width) - Math.max(foot.x, o.x));
            const oy = Math.max(0, Math.min(foot.y + foot.height, o.y + o.height) - Math.max(foot.y, o.y));
            area += ox * oy;
        }
        return area;
    }

    /**
     * Builds a boolean walkability grid for the given sprite size and bounds.
     */
    static buildGrid(spriteWidth, spriteHeight, maxPosX, maxPosY, obstacles) {
        const cell = Navigation.CELL_SIZE;
        const cols = Math.max(1, Math.floor(Math.max(0, maxPosX) / cell) + 1);
        const rows = Math.max(1, Math.floor(Math.max(0, maxPosY) / cell) + 1);
        const walkable = new Uint8Array(cols * rows);

        for (let r = 0; r < rows; r++) {
            const py = Math.min(r * cell, Math.max(0, maxPosY));
            for (let c = 0; c < cols; c++) {
                const px = Math.min(c * cell, Math.max(0, maxPosX));
                walkable[r * cols + c] = Navigation.collidesAt(px, py, spriteWidth, spriteHeight, obstacles) ? 0 : 1;
            }
        }

        return { cols, rows, cell, walkable, maxPosX, maxPosY };
    }

    /**
     * Finds the nearest walkable grid cell to (gx, gy) using breadth-first search.
     */
    static findNearestWalkableCell(grid, gx, gy, maxRadius = 15) {
        const { cols, rows, walkable } = grid;
        if (!Number.isFinite(cols) || !Number.isFinite(rows) || cols <= 0 || rows <= 0) {
            return { c: 0, r: 0 };
        }
        const safeGx = Number.isFinite(gx) ? gx : 0;
        const safeGy = Number.isFinite(gy) ? gy : 0;
        const clampC = Math.max(0, Math.min(cols - 1, safeGx));
        const clampR = Math.max(0, Math.min(rows - 1, safeGy));
        if (walkable[clampR * cols + clampC] === 1) {
            return { c: clampC, r: clampR };
        }

        const visited = new Uint8Array(cols * rows);
        const queue = [{ c: clampC, r: clampR, d: 0 }];
        visited[clampR * cols + clampC] = 1;
        let head = 0;

        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
        while (head < queue.length) {
            const cur = queue[head++];
            if (cur.d >= maxRadius) { continue; }
            for (let i = 0; i < dirs.length; i++) {
                const nc = cur.c + dirs[i][0];
                const nr = cur.r + dirs[i][1];
                if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) { continue; }
                const idx = nr * cols + nc;
                if (visited[idx]) { continue; }
                if (walkable[idx] === 1) {
                    return { c: nc, r: nr };
                }
                visited[idx] = 1;
                queue.push({ c: nc, r: nr, d: cur.d + 1 });
            }
        }
        return null;
    }

    /**
     * Finds a collision-free path from (startX, startY) to (targetX, targetY)
     * using 8-directional A* pathfinding that routes around walls and water.
     * Returns an array of { x, y } waypoints (excluding start), or [] if unreachable.
     */
    static findPath(startX, startY, targetX, targetY, spriteWidth, spriteHeight, maxPosX, maxPosY, obstacles, options = {}) {
        const safeMaxX = Number.isFinite(maxPosX) ? Math.max(0, maxPosX) : 0;
        const safeMaxY = Number.isFinite(maxPosY) ? Math.max(0, maxPosY) : 0;
        if (!obstacles || obstacles.length === 0) {
            return [{
                x: Math.max(0, Math.min(safeMaxX, Math.round(Number.isFinite(targetX) ? targetX : 0))),
                y: Math.max(0, Math.min(safeMaxY, Math.round(Number.isFinite(targetY) ? targetY : 0))),
            }];
        }

        const grid = Navigation.buildGrid(spriteWidth, spriteHeight, maxPosX, maxPosY, obstacles);
        const { cols, rows, cell, walkable } = grid;

        const startCellRaw = {
            c: Math.max(0, Math.min(cols - 1, Math.round(startX / cell))),
            r: Math.max(0, Math.min(rows - 1, Math.round(startY / cell))),
        };
        const goalCellRaw = {
            c: Math.max(0, Math.min(cols - 1, Math.round(targetX / cell))),
            r: Math.max(0, Math.min(rows - 1, Math.round(targetY / cell))),
        };

        const startCell = Navigation.findNearestWalkableCell(grid, startCellRaw.c, startCellRaw.r, 12);
        const goalCell = Navigation.findNearestWalkableCell(grid, goalCellRaw.c, goalCellRaw.r, 12);
        if (!startCell || !goalCell) { return []; }

        const total = cols * rows;
        const startIdx = startCell.r * cols + startCell.c;
        const goalIdx = goalCell.r * cols + goalCell.c;

        if (startIdx === goalIdx) {
            const fx = Math.max(0, Math.min(maxPosX, goalCell.c * cell));
            const fy = Math.max(0, Math.min(maxPosY, goalCell.r * cell));
            return [{ x: fx, y: fy }];
        }

        const gScore = new Float32Array(total);
        gScore.fill(Infinity);
        const cameFrom = new Int32Array(total);
        cameFrom.fill(-1);
        const closed = new Uint8Array(total);
        const inOpen = new Uint8Array(total);

        const heuristic = (c1, r1, c2, r2) => {
            const dx = Math.abs(c1 - c2);
            const dy = Math.abs(r1 - r2);
            return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
        };

        // Binary Min-Heap entries: { idx, f } for O(log N) A* on large farms
        const heap = [{ idx: startIdx, f: heuristic(startCell.c, startCell.r, goalCell.c, goalCell.r) }];
        const heapPush = (node) => {
            heap.push(node);
            let i = heap.length - 1;
            while (i > 0) {
                const p = (i - 1) >> 1;
                if (heap[p].f <= heap[i].f) { break; }
                const tmp = heap[p];
                heap[p] = heap[i];
                heap[i] = tmp;
                i = p;
            }
        };
        const heapPop = () => {
            const top = heap[0];
            const last = heap.pop();
            if (heap.length > 0) {
                heap[0] = last;
                let i = 0;
                const len = heap.length;
                while (true) {
                    const l = i * 2 + 1;
                    const r = l + 1;
                    let smallest = i;
                    if (l < len && heap[l].f < heap[smallest].f) { smallest = l; }
                    if (r < len && heap[r].f < heap[smallest].f) { smallest = r; }
                    if (smallest === i) { break; }
                    const tmp = heap[i];
                    heap[i] = heap[smallest];
                    heap[smallest] = tmp;
                    i = smallest;
                }
            }
            return top;
        };
        gScore[startIdx] = 0;
        inOpen[startIdx] = 1;

        const dirs = [
            [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
            [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
        ];

        let found = false;
        let bestClosedIdx = -1;
        let bestClosedH = Infinity;
        let iterations = 0;
        const maxIterations = Math.min(total * 2 + 200, 18000);

        while (heap.length > 0 && iterations++ < maxIterations) {
            const current = heapPop();

            const curIdx = current.idx;
            if (closed[curIdx]) { continue; }
            inOpen[curIdx] = 0;
            if (curIdx === goalIdx) {
                found = true;
                break;
            }
            closed[curIdx] = 1;

            const cc = curIdx % cols;
            const cr = Math.floor(curIdx / cols);
            const curH = heuristic(cc, cr, goalCell.c, goalCell.r);
            if (curH < bestClosedH) {
                bestClosedH = curH;
                bestClosedIdx = curIdx;
            }

            for (let d = 0; d < dirs.length; d++) {
                const dc = dirs[d][0];
                const dr = dirs[d][1];
                const cost = dirs[d][2];
                const nc = cc + dc;
                const nr = cr + dr;

                if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) { continue; }
                const nIdx = nr * cols + nc;
                if (closed[nIdx] || walkable[nIdx] === 0) { continue; }

                // Prevent corner-cutting through diagonal gaps between walls/water
                if (dc !== 0 && dr !== 0) {
                    if (walkable[cr * cols + nc] === 0 || walkable[nr * cols + cc] === 0) {
                        continue;
                    }
                }

                const tentativeG = gScore[curIdx] + cost;
                if (tentativeG < gScore[nIdx]) {
                    cameFrom[nIdx] = curIdx;
                    gScore[nIdx] = tentativeG;
                    const f = tentativeG + heuristic(nc, nr, goalCell.c, goalCell.r);
                    inOpen[nIdx] = 1;
                    heapPush({ idx: nIdx, f });
                }
            }
        }

        if (!found && !(options && options.allowPartial && bestClosedIdx !== -1 && bestClosedIdx !== startIdx)) {
            return [];
        }

        // Reconstruct & simplify collinear waypoints
        const rawCells = [];
        let trace = found ? goalIdx : bestClosedIdx;
        while (trace !== -1 && trace !== startIdx) {
            rawCells.push({ c: trace % cols, r: Math.floor(trace / cols) });
            trace = cameFrom[trace];
        }
        rawCells.reverse();
        if (rawCells.length === 0) { return []; }

        const waypoints = [];
        let prevDc = null;
        let prevDr = null;
        let prevC = startCell.c;
        let prevR = startCell.r;

        for (let i = 0; i < rawCells.length; i++) {
            const cur = rawCells[i];
            const dc = cur.c - prevC;
            const dr = cur.r - prevR;
            if (prevDc !== null && (dc !== prevDc || dr !== prevDr)) {
                waypoints.push({
                    x: Math.min(maxPosX, prevC * cell),
                    y: Math.min(maxPosY, prevR * cell),
                });
            }
            prevDc = dc;
            prevDr = dr;
            prevC = cur.c;
            prevR = cur.r;
        }

        const last = rawCells[rawCells.length - 1];
        const finalX = (found && goalCell.c === goalCellRaw.c && goalCell.r === goalCellRaw.r &&
            !Navigation.collidesAt(Math.round(targetX), Math.round(targetY), spriteWidth, spriteHeight, obstacles))
            ? Math.max(0, Math.min(maxPosX, Math.round(targetX)))
            : Math.min(maxPosX, last.c * cell);
        const finalY = (found && goalCell.c === goalCellRaw.c && goalCell.r === goalCellRaw.r &&
            !Navigation.collidesAt(Math.round(targetX), Math.round(targetY), spriteWidth, spriteHeight, obstacles))
            ? Math.max(0, Math.min(maxPosY, Math.round(targetY)))
            : Math.min(maxPosY, last.r * cell);

        waypoints.push({ x: finalX, y: finalY });
        return waypoints;
    }

    /**
     * Picks a random walkable position within bounds (falls back to center if crowded).
     */
    static getRandomWalkablePoint(spriteWidth, spriteHeight, maxPosX, maxPosY, obstacles) {
        const safeMaxX = Math.max(0, Math.floor(maxPosX));
        const safeMaxY = Math.max(0, Math.floor(maxPosY));
        for (let attempt = 0; attempt < 25; attempt++) {
            const x = Math.floor(Math.random() * (safeMaxX + 1));
            const y = Math.floor(Math.random() * (safeMaxY + 1));
            if (!Navigation.collidesAt(x, y, spriteWidth, spriteHeight, obstacles)) {
                return { x, y };
            }
        }
        const grid = Navigation.buildGrid(spriteWidth, spriteHeight, safeMaxX, safeMaxY, obstacles);
        const cell = Navigation.findNearestWalkableCell(grid, Math.floor(grid.cols / 2), Math.floor(grid.rows / 2), 20);
        if (cell) {
            return { x: Math.min(safeMaxX, cell.c * grid.cell), y: Math.min(safeMaxY, cell.r * grid.cell) };
        }
        return { x: Math.floor(safeMaxX / 2), y: Math.floor(safeMaxY / 2) };
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { Navigation };
}
