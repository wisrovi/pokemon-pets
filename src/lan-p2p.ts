import * as crypto from 'node:crypto';
import * as dgram from 'node:dgram';
import * as http from 'node:http';
import * as os from 'node:os';

export const LAN_MULTICAST_ADDR = '239.255.77.77';
export const LAN_MULTICAST_PORT = 47821;
export const LAN_PEER_TTL_MS = 16_000;

export type LanPeer = {
    instanceId: string;
    trainerId: string;
    displayName: string;
    teamCode: string;
    host: string;
    port: number;
    raider?: { specie: string; name: string; power: number } | null;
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
};

export type LanRaidOutcome = {
    raidId: string;
    defenderWon: boolean;
    defenderName: string;
    defenderSpecie: string;
    summary: string;
};

export type LanIdentityProvider = () => {
    teamCode: string;
    trainerId: string;
    displayName: string;
    raider: { specie: string; name: string; power: number } | null;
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
    private udpSocket?: dgram.Socket;
    private beaconInterval?: ReturnType<typeof setInterval>;
    private listenPort = 0;
    private readonly peers = new Map<string, LanPeer>();

    constructor(
        private readonly getIdentity: LanIdentityProvider,
        private readonly onIncomingRaid: (raid: LanIncomingRaid) => Promise<LanRaidOutcome>,
        private readonly onRaidOutcome: (outcome: LanRaidOutcome) => void,
    ) {}

    public getPort(): number {
        return this.listenPort;
    }

    public async start(enableMulticast = true): Promise<number> {
        if (this.httpServer) { return this.listenPort; }
        await new Promise<void>((resolve, reject) => {
            const srv = http.createServer((req, res) => {
                void this.handleHttp(req, res);
            });
            srv.once('error', reject);
            srv.listen(0, '0.0.0.0', () => {
                const addr = srv.address();
                this.listenPort = (addr && typeof addr === 'object') ? addr.port : 0;
                this.httpServer = srv;
                resolve();
            });
        });

        if (enableMulticast) {
            this.startUdpDiscovery();
        }
        return this.listenPort;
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
            this.beaconInterval = setInterval(() => this.broadcastBeacon(), 5_000);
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
        });
        const buf = Buffer.from(payload, 'utf8');
        try {
            this.udpSocket.send(buf, 0, buf.length, LAN_MULTICAST_PORT, LAN_MULTICAST_ADDR);
        } catch {
            // Ignore transient send errors
        }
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
        const myTeam = this.getIdentity().teamCode.trim().toUpperCase();
        const out: LanPeer[] = [];
        for (const [key, peer] of this.peers.entries()) {
            if (nowMs - peer.lastSeenAt > LAN_PEER_TTL_MS) {
                this.peers.delete(key);
                continue;
            }
            if (!myTeam || peer.teamCode === myTeam) {
                out.push(peer);
            }
        }
        return out;
    }

    public async sendRaidToPeer(
        raider: { specie: string; name: string; power: number },
        targetInstanceId?: string,
    ): Promise<{ ok: boolean; targetName?: string; raidId?: string; error?: string }> {
        const peers = this.getActivePeers();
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
        });

        try {
            const outcome = await this.postJson<LanRaidOutcome>(target.host, target.port, '/raid', body);
            if (outcome) {
                this.onRaidOutcome(outcome);
            }
            return { ok: true, targetName: target.displayName, raidId };
        } catch (err) {
            return { ok: false, error: `LAN peer unreachable: ${String(err)}` };
        }
    }

    private async handleHttp(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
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
        res.writeHead(404);
        res.end();
    }

    private postJson<T>(host: string, port: number, urlPath: string, body: string): Promise<T | null> {
        return new Promise((resolve, reject) => {
            const req = http.request(
                { host, port, path: urlPath, method: 'POST', timeout: 4000, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } },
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
        this.listenPort = 0;
        this.peers.clear();
    }
}
