import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as dgram from 'node:dgram';
import * as http from 'node:http';
import * as os from 'node:os';
import type { GymFighterSnapshot, GymPvpBattleResult } from './gym';
import { getMondayWeekKey, getWeeklyBossForDate } from './boss-raid';

export type LanBossState = {
    weekKey: string;
    specie: string;
    name: string;
    hp: number;
    maxHp: number;
    defeatedCount: number;
    lastHitBy?: string;
    updatedAt: number;
};

export const LAN_MULTICAST_ADDR = '239.255.77.77';
export const LAN_MULTICAST_PORT = 47821;
export const LAN_PORT_BASE = 47822;
export const LAN_PORT_COUNT = 10;
export const LAN_HUB_PORT = 47835;
export const LAN_PEER_TTL_MS = 16_000;

const DEFAULT_HUB_CANDIDATES = ['172.17.0.1', '172.19.0.1', '172.18.0.1', 'host.docker.internal', '127.0.0.1'];

/**
 * Reads `/proc/net/route` on Linux containers to discover the default gateway IP
 * (e.g. `172.24.0.1`) so Docker containers can attach to the host LAN Hub.
 */
export function getDefaultGatewayIp(routeFilePath = '/proc/net/route'): string | undefined {
    try {
        if (!fs.existsSync(routeFilePath)) { return undefined; }
        const lines = fs.readFileSync(routeFilePath, 'utf8').split('\n');
        for (let i = 1; i < lines.length; i++) {
            const cols = lines[i].trim().split(/\s+/);
            if (cols.length >= 3 && cols[1] === '00000000' && cols[2] !== '00000000' && /^[0-9a-fA-F]{8}$/.test(cols[2])) {
                const hex = cols[2];
                const b = [
                    parseInt(hex.slice(6, 8), 16),
                    parseInt(hex.slice(4, 6), 16),
                    parseInt(hex.slice(2, 4), 16),
                    parseInt(hex.slice(0, 2), 16),
                ];
                return b.join('.');
            }
        }
    } catch {
        // Ignore on non-Linux or restricted environments
    }
    return undefined;
}

export function getHubCandidates(): string[] {
    const gw = getDefaultGatewayIp();
    if (!gw || DEFAULT_HUB_CANDIDATES.includes(gw)) {
        return DEFAULT_HUB_CANDIDATES;
    }
    return [gw, ...DEFAULT_HUB_CANDIDATES];
}

export type LanGymStatus = {
    ready: boolean;
    waiting: boolean;
    autoAccept: boolean;
    busy: boolean;
    gymName: string;
    gymLevel: number;
    defenderCount: number;
};

export type LanGymChallengeRequest = {
    battleId: string;
    challengerInstanceId: string;
    challengerId: string;
    challengerName: string;
    challengerGymName: string;
    challengerGymLevel: number;
    challengerTeam: GymFighterSnapshot[];
    challengerGold: number;
};

export type LanGymChallengeResponse = {
    accepted: boolean;
    busy?: boolean;
    reason?: string;
    result?: GymPvpBattleResult;
};

export type LanPeer = {
    instanceId: string;
    trainerId: string;
    displayName: string;
    teamCode: string;
    host: string;
    port: number;
    raider?: { specie: string; name: string; power: number; sprite?: string; spriteSize?: number } | null;
    gymStatus?: LanGymStatus | null;
    lastSeenAt: number;
};

export type LanIncomingRaid = {
    raidId: string;
    attackerInstanceId: string;
    attackerId: string;
    attackerName: string;
    attackerHost: string;
    attackerPort: number;
    raiderSpecie: string;
    raiderName: string;
    raiderPower: number;
    raiderSprite?: string;
    raiderSpriteSize?: number;
    raiderCodingBuff?: boolean;
    raiderCritBonus?: number;
};

export type LanRaidOutcome = {
    raidId: string;
    defenderWon: boolean;
    defenderName: string;
    defenderSpecie: string;
    summary: string;
    defenderSprite?: string;
    defenderSpriteSize?: number;
    wagerCoins?: number;
    winnerSpriteCoins?: number;
    combat?: any;
};

export type LanTrailVisitRequest = {
    requesterInstanceId: string;
    requesterId: string;
    requesterName: string;
    durationMs: number;
};

export type LanTrailVisitResponse = {
    accepted: boolean;
    friendName?: string;
    friendSpecie?: string;
    friendSprite?: string;
};

export type LanIdentityProvider = () => {
    teamCode: string;
    trainerId: string;
    displayName: string;
    raider: { specie: string; name: string; power: number } | null;
    gymStatus?: LanGymStatus | null;
};

function getPrimaryLanIpv4(): string {
    const nets = os.networkInterfaces();
    for (const entries of Object.values(nets)) {
        if (!entries) { continue; }
        for (const info of entries) {
            if (info.family === 'IPv4' && !info.internal) {
                return info.address;
            }
        }
    }
    return '127.0.0.1';
}

/**
 * Zero-server LAN P2P discovery (UDP multicast) and direct HTTP raid transport.
 * Multiple VS Code windows on the same host share an IP but bind distinct ephemeral ports,
 * allowing them to discover and battle each other independently.
 */
export class LanP2PService {
    public readonly instanceId = crypto.randomBytes(6).toString('hex');
    private httpServer?: http.Server;
    private hubServer?: http.Server;
    private udpSocket?: dgram.Socket;
    private beaconInterval?: ReturnType<typeof setInterval>;
    private listenPort = 0;
    private activeHubUrl = '';
    private readonly hubPeers = new Map<string, LanPeer>();
    private readonly hubRaidQueue = new Map<string, LanIncomingRaid[]>();
    private readonly hubOutcomeQueue = new Map<string, LanRaidOutcome[]>();
    private readonly hubOutcomeByTrainer = new Map<string, LanRaidOutcome[]>();
    private readonly hubBosses = new Map<string, LanBossState>();
    private syncedBoss?: LanBossState;
    private readonly peers = new Map<string, LanPeer>();
    private onIncomingTrailVisit?: (req: LanTrailVisitRequest) => Promise<LanTrailVisitResponse>;

    public setTrailVisitHandler(handler: (req: LanTrailVisitRequest) => Promise<LanTrailVisitResponse>): void {
        this.onIncomingTrailVisit = handler;
    }

    public async requestTrailVisit(targetNameOrId: string, durationMs = 12000): Promise<LanTrailVisitResponse> {
        const key = targetNameOrId.trim().toLowerCase();
        const target = this.getActivePeers().find(
            p => p.displayName.toLowerCase() === key || p.trainerId.toLowerCase() === key || p.instanceId.toLowerCase() === key,
        );
        if (!target) { return { accepted: false }; }
        const me = this.getIdentity();
        const payload: LanTrailVisitRequest = {
            requesterInstanceId: this.instanceId,
            requesterId: me.trainerId,
            requesterName: me.displayName,
            durationMs,
        };
        try {
            const resp = await this.postJson<LanTrailVisitResponse>(target.host, target.port, '/trail-visit', JSON.stringify(payload), 1200);
            return resp ?? { accepted: false };
        } catch {
            return { accepted: false };
        }
    }

    constructor(
        private readonly getIdentity: LanIdentityProvider,
        private readonly onIncomingRaid: (raid: LanIncomingRaid) => Promise<LanRaidOutcome>,
        private readonly onRaidOutcome: (outcome: LanRaidOutcome) => void,
        private readonly onIncomingGymChallenge?: (req: LanGymChallengeRequest) => Promise<LanGymChallengeResponse>,
    ) {}

    public getPort(): number {
        return this.listenPort;
    }

    public getSyncedBoss(nowMs = Date.now()): LanBossState | undefined {
        const weekKey = getMondayWeekKey(nowMs);
        if (this.syncedBoss && this.syncedBoss.weekKey === weekKey) {
            return this.syncedBoss;
        }
        const team = this.getIdentity().teamCode.trim().toUpperCase() || 'LAN';
        return this.hubBosses.get(`${team}:${weekKey}`);
    }

    public async reportLanBossDamage(damage: number, attackerName: string, baseHp = 1000): Promise<LanBossState | undefined> {
        const id = this.getIdentity();
        const team = id.teamCode.trim().toUpperCase() || 'LAN';
        if (this.activeHubUrl) {
            try {
                const parsed = new URL(this.activeHubUrl);
                const resp = await this.postJson<{ ok?: boolean; boss?: LanBossState }>(
                    parsed.hostname,
                    Number(parsed.port),
                    '/hub/boss/damage',
                    JSON.stringify({ teamCode: team, damage, attackerName, baseHp }),
                );
                if (resp?.boss) {
                    this.syncedBoss = resp.boss;
                    return resp.boss;
                }
            } catch { /* fallback below */ }
        }
        const boss = this.getOrInitHubBoss(team, Date.now(), baseHp);
        if (damage > 0) {
            boss.hp -= Math.round(damage);
            if (boss.hp <= 0) {
                boss.defeatedCount += 1;
                boss.hp = boss.maxHp;
            }
            boss.lastHitBy = attackerName;
            boss.updatedAt = Date.now();
        }
        this.syncedBoss = boss;
        return boss;
    }

    private getOrInitHubBoss(team: string, nowMs: number, baseHp = 1000): LanBossState {
        const weekKey = getMondayWeekKey(nowMs);
        const key = `${team}:${weekKey}`;
        let boss = this.hubBosses.get(key);
        if (!boss) {
            const tpl = getWeeklyBossForDate(nowMs, team);
            const maxHp = Math.max(500, Math.min(5000, baseHp || tpl.maxHp));
            boss = {
                weekKey,
                specie: tpl.specie,
                name: tpl.name,
                hp: maxHp,
                maxHp,
                defeatedCount: 0,
                updatedAt: nowMs,
            };
            this.hubBosses.set(key, boss);
        }
        return boss;
    }

    public async start(enableMulticast = true): Promise<number> {
        if (this.httpServer) { return this.listenPort; }
        const tryListen = (port: number): Promise<number> => new Promise((resolve, reject) => {
            const srv = http.createServer((req, res) => {
                void this.handleHttp(req, res);
            });
            srv.once('error', reject);
            srv.listen(port, '0.0.0.0', () => {
                const addr = srv.address();
                const bound = (addr && typeof addr === 'object') ? addr.port : port;
                this.httpServer = srv;
                resolve(bound);
            });
        });

        let boundPort = 0;
        for (let i = 0; i < LAN_PORT_COUNT; i++) {
            try {
                boundPort = await tryListen(LAN_PORT_BASE + i);
                break;
            } catch {
                // Port busy by another VS Code instance; try next slot
            }
        }
        if (!boundPort) {
            boundPort = await tryListen(0);
        }
        this.listenPort = boundPort;

        if (enableMulticast) {
            this.startUdpDiscovery();
            await this.tryStartOrAttachHub();
            void this.scanLocalhostPorts();
        }
        return this.listenPort;
    }

    /**
     * Tries to bind the shared LAN Hub on 0.0.0.0:47835 (e.g. from local desktop VS Code)
     * or discovers an existing Hub on localhost / Docker host gateways (172.17.0.1, 172.19.0.1).
     */
    public async tryStartOrAttachHub(hubPort = LAN_HUB_PORT): Promise<string> {
        const candidates = getHubCandidates();
        // If we are running an isolated local hub, periodically re-probe non-localhost
        // host/gateway candidates so containers attach to the host Hub once available.
        if (this.activeHubUrl) {
            if (this.hubServer) {
                for (const host of candidates) {
                    if (host === '127.0.0.1') { continue; }
                    const ok = await this.probeHub(host, hubPort);
                    if (ok) {
                        try { this.hubServer.close(); } catch { /* ignore */ }
                        this.hubServer = undefined;
                        this.activeHubUrl = `http://${host}:${hubPort}`;
                        return this.activeHubUrl;
                    }
                }
            }
            return this.activeHubUrl;
        }
        // Probe existing Hub on host/gateway FIRST so containers attach to the host Hub instead of creating isolated hubs
        for (const host of candidates) {
            const ok = await this.probeHub(host, hubPort);
            if (ok) {
                this.activeHubUrl = `http://${host}:${hubPort}`;
                await this.syncWithHub();
                return this.activeHubUrl;
            }
        }
        const startedHub = await new Promise<boolean>(resolve => {
            const srv = http.createServer((req, res) => { void this.handleHubHttp(req, res); });
            srv.once('error', () => resolve(false));
            srv.listen(hubPort, '0.0.0.0', () => {
                this.hubServer = srv;
                this.activeHubUrl = `http://127.0.0.1:${hubPort}`;
                resolve(true);
            });
        });
        if (startedHub) {
            await this.syncWithHub();
            return this.activeHubUrl;
        }
        return '';
    }

    private probeHub(host: string, port: number): Promise<boolean> {
        return new Promise(resolve => {
            const req = http.get({ host, port, path: '/hub/health', timeout: 280 }, res => {
                res.resume();
                resolve(res.statusCode === 200);
            });
            req.on('error', () => resolve(false));
            req.on('timeout', () => { req.destroy(); resolve(false); });
        });
    }

    private async handleHubHttp(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
        if (req.method === 'GET' && req.url === '/hub/health') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true }));
            return;
        }
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        for await (const c of req) {
            const buf = Buffer.isBuffer(c) ? c : Buffer.from(c);
            totalBytes += buf.length;
            if (totalBytes > 1_048_576) {
                res.writeHead(413, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Payload too large' }));
                return;
            }
            chunks.push(buf);
        }
        const raw = Buffer.concat(chunks).toString('utf8');
        let body: any = {};
        try { body = raw ? JSON.parse(raw) : {}; } catch { body = {}; }

        if (req.method === 'POST' && req.url === '/hub/sync') {
            const peer = body.peer as LanPeer | undefined;
            const nowMs = Date.now();
            if (peer?.instanceId && peer.teamCode) {
                this.hubPeers.set(peer.instanceId, { ...peer, teamCode: peer.teamCode.toUpperCase(), lastSeenAt: nowMs });
            }
            for (const [k, p] of this.hubPeers.entries()) {
                if (nowMs - p.lastSeenAt > LAN_PEER_TTL_MS * 2) {
                    this.hubPeers.delete(k);
                    this.hubRaidQueue.delete(k);
                    this.hubOutcomeQueue.delete(k);
                }
            }
            const team = (peer?.teamCode ?? '').toUpperCase();
            const peers = Array.from(this.hubPeers.values()).filter(
                p => p.instanceId !== peer?.instanceId
                    && (!peer?.trainerId || p.trainerId !== peer.trainerId)
                    && (!team || p.teamCode === team),
            );
            const raids = peer?.instanceId ? (this.hubRaidQueue.get(peer.instanceId) ?? []) : [];
            if (peer?.instanceId) { this.hubRaidQueue.delete(peer.instanceId); }
            const instanceOutcomes = peer?.instanceId ? (this.hubOutcomeQueue.get(peer.instanceId) ?? []) : [];
            if (peer?.instanceId) { this.hubOutcomeQueue.delete(peer.instanceId); }
            const trainerOutcomes = peer?.trainerId ? (this.hubOutcomeByTrainer.get(peer.trainerId) ?? []) : [];
            if (peer?.trainerId) { this.hubOutcomeByTrainer.delete(peer.trainerId); }
            const seenOutcomeIds = new Set<string>();
            const outcomes: LanRaidOutcome[] = [];
            for (const o of [...instanceOutcomes, ...trainerOutcomes]) {
                if (o?.raidId && !seenOutcomeIds.has(o.raidId)) {
                    seenOutcomeIds.add(o.raidId);
                    outcomes.push(o);
                }
            }
            const boss = this.getOrInitHubBoss(team || 'LAN', nowMs, Number(body.baseHp) || 1000);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ peers, raids, outcomes, boss }));
            return;
        }

        if (req.method === 'POST' && req.url === '/hub/boss/damage') {
            const team = String(body.teamCode ?? '').trim().toUpperCase() || 'LAN';
            const damage = Math.max(0, Math.round(Number(body.damage ?? 0)));
            const attacker = String(body.attackerName ?? 'Trainer').slice(0, 32);
            const baseHp = Math.max(500, Math.min(5000, Math.round(Number(body.baseHp ?? 1000))));
            const nowMs = Date.now();
            const boss = this.getOrInitHubBoss(team, nowMs, baseHp);
            if (damage > 0) {
                boss.hp -= damage;
                if (boss.hp <= 0) {
                    boss.defeatedCount += 1;
                    boss.hp = boss.maxHp;
                }
                boss.lastHitBy = attacker;
                boss.updatedAt = nowMs;
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, boss }));
            return;
        }

        if (req.method === 'POST' && req.url === '/hub/raid') {
            const targetId = String(body.targetInstanceId ?? '');
            const raid = body.raid as LanIncomingRaid | undefined;
            if (targetId && raid) {
                const list = this.hubRaidQueue.get(targetId) ?? [];
                list.push(raid);
                this.hubRaidQueue.set(targetId, list);
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true }));
            return;
        }

        if (req.method === 'POST' && req.url === '/hub/outcome') {
            const targetId = String(body.targetInstanceId ?? '');
            const targetTrainerId = String(body.targetTrainerId ?? '');
            const outcome = body.outcome as LanRaidOutcome | undefined;
            if (outcome) {
                if (targetTrainerId) {
                    const tList = this.hubOutcomeByTrainer.get(targetTrainerId) ?? [];
                    tList.push(outcome);
                    this.hubOutcomeByTrainer.set(targetTrainerId, tList);
                } else if (targetId) {
                    const list = this.hubOutcomeQueue.get(targetId) ?? [];
                    list.push(outcome);
                    this.hubOutcomeQueue.set(targetId, list);
                }
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true }));
            return;
        }

        res.writeHead(404);
        res.end();
    }

    public async syncWithHub(): Promise<void> {
        if (!this.activeHubUrl) { return; }
        const id = this.getIdentity();
        if (!id.teamCode) { return; }
        try {
            const parsed = new URL(this.activeHubUrl);
            const resp = await this.postJson<{ peers?: LanPeer[]; raids?: LanIncomingRaid[]; outcomes?: LanRaidOutcome[]; boss?: LanBossState }>(
                parsed.hostname,
                Number(parsed.port),
                '/hub/sync',
                JSON.stringify({
                    peer: {
                        instanceId: this.instanceId,
                        trainerId: id.trainerId,
                        displayName: id.displayName,
                        teamCode: id.teamCode.trim().toUpperCase(),
                        host: parsed.hostname,
                        port: this.listenPort,
                        raider: id.raider,
                        gymStatus: id.gymStatus ?? null,
                    },
                }),
            );
            if (!resp) { return; }
            if (resp.boss && resp.boss.weekKey) {
                this.syncedBoss = resp.boss;
            }
            const nowMs = Date.now();
            for (const p of resp.peers ?? []) {
                if (p.instanceId !== this.instanceId) {
                    this.peers.set(p.instanceId, { ...p, lastSeenAt: nowMs });
                }
            }
            for (const raid of resp.raids ?? []) {
                const outcome = await this.onIncomingRaid(raid);
                await this.postJson(parsed.hostname, Number(parsed.port), '/hub/outcome', JSON.stringify({
                    targetInstanceId: raid.attackerInstanceId,
                    targetTrainerId: raid.attackerId,
                    outcome,
                })).catch(() => {});
            }
            for (const outcome of resp.outcomes ?? []) {
                this.onRaidOutcome(outcome);
            }
        } catch {
            // Hub offline; will re-probe on next scan
            this.activeHubUrl = '';
        }
    }

    private startUdpDiscovery(): void {
        try {
            const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
            sock.on('error', () => { /* Ignore UDP errors on restricted sandboxes */ });
            sock.on('message', (buf, rinfo) => {
                this.handleBeacon(buf, rinfo.address);
            });
            sock.bind(LAN_MULTICAST_PORT, () => {
                try {
                    sock.addMembership(LAN_MULTICAST_ADDR);
                    sock.setMulticastLoopback(true);
                } catch {
                    // Multicast may be unavailable in isolated containers
                }
                this.broadcastBeacon();
            });
            this.udpSocket = sock;
            this.beaconInterval = setInterval(() => {
                this.broadcastBeacon();
                void this.syncWithHub();
            }, 4_000);
        } catch {
            // Safe fallback if UDP sockets are blocked
        }
    }

    public broadcastBeacon(): void {
        if (!this.udpSocket || !this.listenPort) { return; }
        const id = this.getIdentity();
        if (!id.teamCode) { return; }
        const payload = JSON.stringify({
            kind: 'wpokemon_beacon',
            instanceId: this.instanceId,
            trainerId: id.trainerId,
            displayName: id.displayName,
            teamCode: id.teamCode.toUpperCase(),
            host: getPrimaryLanIpv4(),
            port: this.listenPort,
            raider: id.raider,
            gymStatus: id.gymStatus ?? null,
        });
        const buf = Buffer.from(payload, 'utf8');
        try {
            this.udpSocket.setBroadcast(true);
            this.udpSocket.send(buf, 0, buf.length, LAN_MULTICAST_PORT, LAN_MULTICAST_ADDR);
            this.udpSocket.send(buf, 0, buf.length, LAN_MULTICAST_PORT, '255.255.255.255');
        } catch {
            // Ignore transient send errors
        }
    }

    /**
     * Probes local VS Code instances bound on 127.0.0.1:47822..47831 so
     * multi-window discovery on the same machine works even when UDP multicast is blocked.
     */
    public async scanLocalhostPorts(): Promise<void> {
        const myTeam = this.getIdentity().teamCode.trim().toUpperCase();
        if (!myTeam) { return; }
        await this.tryStartOrAttachHub();
        await this.syncWithHub();
        const probes: Promise<void>[] = [];
        for (let i = 0; i < LAN_PORT_COUNT; i++) {
            const port = LAN_PORT_BASE + i;
            if (port === this.listenPort) { continue; }
            probes.push(new Promise<void>(resolve => {
                const req = http.get(
                    { host: '127.0.0.1', port, path: '/ping', timeout: 220 },
                    res => {
                        const chunks: Buffer[] = [];
                        res.on('data', d => chunks.push(Buffer.isBuffer(d) ? d : Buffer.from(d)));
                        res.on('end', () => {
                            try {
                                const info = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Partial<LanPeer> & { kind?: string };
                                if (info.kind === 'wpokemon_beacon' && info.instanceId && info.instanceId !== this.instanceId && info.teamCode?.toUpperCase() === myTeam) {
                                    this.peers.set(info.instanceId, {
                                        instanceId: info.instanceId,
                                        trainerId: info.trainerId ?? info.instanceId,
                                        displayName: info.displayName ?? 'Local VS Code',
                                        teamCode: info.teamCode.toUpperCase(),
                                        host: '127.0.0.1',
                                        port,
                                        raider: info.raider ?? null,
                                        lastSeenAt: Date.now(),
                                    });
                                }
                            } catch { /* ignore */ }
                            resolve();
                        });
                    },
                );
                req.on('error', () => resolve());
                req.on('timeout', () => { req.destroy(); resolve(); });
            }));
        }
        await Promise.all(probes);
    }

    public handleBeacon(buf: Buffer, remoteIp: string, nowMs = Date.now()): void {
        try {
            const msg = JSON.parse(buf.toString('utf8')) as Partial<LanPeer> & { kind?: string };
            if (msg.kind !== 'wpokemon_beacon' || !msg.instanceId || msg.instanceId === this.instanceId) { return; }
            if (!msg.teamCode || !msg.port) { return; }
            const myTeam = this.getIdentity().teamCode.trim().toUpperCase();
            if (!myTeam || msg.teamCode.toUpperCase() !== myTeam) { return; }

            const host = (typeof msg.host === 'string' && msg.host) ? msg.host : remoteIp;
            this.peers.set(msg.instanceId, {
                instanceId: msg.instanceId,
                trainerId: msg.trainerId ?? msg.instanceId,
                displayName: msg.displayName ?? 'Teammate',
                teamCode: msg.teamCode.toUpperCase(),
                host,
                port: Number(msg.port),
                raider: msg.raider ?? null,
                gymStatus: msg.gymStatus ?? null,
                lastSeenAt: nowMs,
            });
        } catch {
            // Ignore malformed packets
        }
    }

    public registerManualPeer(peer: Omit<LanPeer, 'lastSeenAt'>): void {
        if (peer.instanceId === this.instanceId) { return; }
        this.peers.set(peer.instanceId, { ...peer, lastSeenAt: Date.now() });
    }

    public getActivePeers(nowMs = Date.now()): LanPeer[] {
        const me = this.getIdentity();
        const myTeam = me.teamCode.trim().toUpperCase();
        const myTrainerId = me.trainerId.trim();
        const out: LanPeer[] = [];
        for (const [key, peer] of this.peers.entries()) {
            if (nowMs - peer.lastSeenAt > LAN_PEER_TTL_MS) {
                this.peers.delete(key);
                continue;
            }
            if (myTrainerId && peer.trainerId === myTrainerId) {
                continue;
            }
            if (!myTeam || peer.teamCode === myTeam) {
                out.push(peer);
            }
        }
        return out;
    }

    public async sendRaidToPeer(
        raider: { specie: string; name: string; power: number; sprite?: string; spriteSize?: number },
        targetInstanceId?: string,
        options?: { codingBuff?: boolean; critBonus?: number },
    ): Promise<{ ok: boolean; targetName?: string; targetInstanceId?: string; targetRaider?: { specie: string; name: string; power: number; sprite?: string; spriteSize?: number } | null; raidId?: string; outcome?: LanRaidOutcome; error?: string }> {
        const allPeers = this.getActivePeers();
        const peersWithRaider = allPeers.filter(p => Boolean(p.raider));
        const peers = peersWithRaider.length > 0 ? peersWithRaider : allPeers;
        if (peers.length === 0) {
            return { ok: false, error: 'No LAN teammates discovered in your group yet.' };
        }
        const target = (targetInstanceId ? peers.find(p => p.instanceId === targetInstanceId || p.trainerId === targetInstanceId) : undefined)
            ?? peers[Math.floor(Math.random() * peers.length)];
        const me = this.getIdentity();
        const raidId = `lan_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const body = JSON.stringify({
            raidId,
            attackerInstanceId: this.instanceId,
            attackerId: me.trainerId,
            attackerName: me.displayName,
            attackerHost: getPrimaryLanIpv4(),
            attackerPort: this.listenPort,
            raiderSpecie: raider.specie,
            raiderName: raider.name,
            raiderPower: raider.power,
            raiderSprite: raider.sprite,
            raiderSpriteSize: raider.spriteSize,
            raiderCodingBuff: Boolean(options?.codingBuff),
            raiderCritBonus: Number(options?.critBonus ?? 0),
        });

        try {
            // Try direct HTTP delivery first (even when Hub is active) so both sides settle immediately
            if (target.host && target.port > 0) {
                try {
                    const directOutcome = await this.postJson<LanRaidOutcome>(target.host, target.port, '/raid', body, 1500);
                    if (directOutcome) {
                        this.onRaidOutcome(directOutcome);
                        return { ok: true, targetName: target.displayName, targetInstanceId: target.instanceId, targetRaider: target.raider, raidId, outcome: directOutcome };
                    }
                } catch {
                    if (!this.activeHubUrl) {
                        throw new Error(`Direct peer ${target.host}:${target.port} unreachable`);
                    }
                }
            }
            if (this.activeHubUrl) {
                const parsed = new URL(this.activeHubUrl);
                await this.postJson(parsed.hostname, Number(parsed.port), '/hub/raid', JSON.stringify({
                    targetInstanceId: target.instanceId,
                    raid: JSON.parse(body),
                }));
                setTimeout(() => { void this.syncWithHub(); }, 1500).unref?.();
                setTimeout(() => { void this.syncWithHub(); }, 4000).unref?.();
                return { ok: true, targetName: target.displayName, targetInstanceId: target.instanceId, targetRaider: target.raider, raidId };
            }
            return { ok: false, error: 'No direct LAN route or active Hub available.' };
        } catch (err) {
            return { ok: false, error: `LAN peer unreachable: ${String(err)}` };
        }
    }

    /**
     * Sends a 3v3 Gym PvP challenge to an eligible ready LAN peer (who is either
     * waiting for a Gym battle or has Auto-Accept enabled and is not busy).
     */
    public async sendGymChallengeToPeer(
        reqPayload: Omit<LanGymChallengeRequest, 'challengerInstanceId' | 'challengerId' | 'challengerName'>,
        targetInstanceId?: string,
    ): Promise<{ ok: boolean; targetName?: string; response?: LanGymChallengeResponse; error?: string }> {
        const allPeers = this.getActivePeers();
        const eligible = allPeers.filter(p =>
            p.gymStatus
            && p.gymStatus.ready
            && !p.gymStatus.busy
            && p.gymStatus.defenderCount > 0
            && (p.gymStatus.waiting || p.gymStatus.autoAccept),
        );
        if (eligible.length === 0) {
            return { ok: false, error: 'Waiting for another Gym to be ready for a challenge.' };
        }
        const target = (targetInstanceId ? eligible.find(p => p.instanceId === targetInstanceId || p.trainerId === targetInstanceId) : undefined)
            ?? eligible[Math.floor(Math.random() * eligible.length)];
        if (!target.host || target.port <= 0) {
            return { ok: false, error: 'Target Gym peer has no reachable LAN port.' };
        }
        const me = this.getIdentity();
        const fullReq: LanGymChallengeRequest = {
            ...reqPayload,
            challengerInstanceId: this.instanceId,
            challengerId: me.trainerId,
            challengerName: me.displayName,
        };
        try {
            const response = await this.postJson<LanGymChallengeResponse>(
                target.host,
                target.port,
                '/gym-challenge',
                JSON.stringify(fullReq),
                2500,
            );
            if (!response) {
                return { ok: false, error: 'No response from target Gym peer.' };
            }
            return { ok: true, targetName: target.displayName, response };
        } catch (err) {
            return { ok: false, error: `LAN Gym peer unreachable: ${String(err)}` };
        }
    }

    private async handleHttp(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
        if (req.method === 'GET' && req.url === '/ping') {
            const id = this.getIdentity();
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                kind: 'wpokemon_beacon',
                instanceId: this.instanceId,
                trainerId: id.trainerId,
                displayName: id.displayName,
                teamCode: id.teamCode.trim().toUpperCase(),
                port: this.listenPort,
                raider: id.raider,
                gymStatus: id.gymStatus ?? null,
            }));
            return;
        }
        if (req.method === 'POST' && req.url === '/gym-challenge') {
            const chunks: Buffer[] = [];
            for await (const c of req) { chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)); }
            try {
                if (!this.onIncomingGymChallenge) {
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ accepted: false, reason: 'Gym PvP not supported' }));
                    return;
                }
                const payload = JSON.parse(Buffer.concat(chunks).toString('utf8')) as LanGymChallengeRequest;
                const response = await this.onIncomingGymChallenge(payload);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(response));
            } catch (err) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ accepted: false, reason: String(err) }));
            }
            return;
        }
        if (req.method === 'POST' && req.url === '/raid') {
            const chunks: Buffer[] = [];
            for await (const c of req) { chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)); }
            try {
                const payload = JSON.parse(Buffer.concat(chunks).toString('utf8')) as LanIncomingRaid;
                const outcome = await this.onIncomingRaid(payload);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(outcome));
            } catch (err) {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: String(err) }));
            }
            return;
        }
        if (req.method === 'POST' && req.url === '/trail-visit') {
            const chunks: Buffer[] = [];
            for await (const c of req) { chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)); }
            try {
                if (!this.onIncomingTrailVisit) {
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ accepted: false }));
                    return;
                }
                const payload = JSON.parse(Buffer.concat(chunks).toString('utf8')) as LanTrailVisitRequest;
                const reply = await this.onIncomingTrailVisit(payload);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(reply));
            } catch {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ accepted: false }));
            }
            return;
        }
        res.writeHead(404);
        res.end();
    }

    private postJson<T>(host: string, port: number, urlPath: string, body: string, timeoutMs = 4000): Promise<T | null> {
        return new Promise((resolve, reject) => {
            const req = http.request(
                { host, port, path: urlPath, method: 'POST', timeout: timeoutMs, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } },
                res => {
                    const chunks: Buffer[] = [];
                    res.on('data', d => chunks.push(Buffer.isBuffer(d) ? d : Buffer.from(d)));
                    res.on('end', () => {
                        try {
                            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as T);
                        } catch {
                            resolve(null);
                        }
                    });
                },
            );
            req.on('error', reject);
            req.on('timeout', () => { req.destroy(new Error('timeout')); });
            req.write(body);
            req.end();
        });
    }

    public stop(): void {
        if (this.beaconInterval) {
            clearInterval(this.beaconInterval);
            this.beaconInterval = undefined;
        }
        try { this.udpSocket?.close(); } catch {}
        this.udpSocket = undefined;
        try { this.httpServer?.close(); } catch {}
        this.httpServer = undefined;
        try { this.hubServer?.close(); } catch {}
        this.hubServer = undefined;
        this.activeHubUrl = '';
        this.listenPort = 0;
        this.peers.clear();
        this.hubPeers.clear();
        this.hubRaidQueue.clear();
        this.hubOutcomeQueue.clear();
    }
}
