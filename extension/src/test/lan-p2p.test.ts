import * as assert from 'assert';
import { describe, it } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { getDefaultGatewayIp, LanP2PService, type LanIncomingRaid, type LanRaidOutcome } from '../lan-p2p';

describe('LAN P2P zero-server team raid transport', () => {
    /**
     * Validates that two VS Code instances running on the same machine/IP
     * bind distinct ephemeral ports, discover each other via beacon packets
     * within the same teamCode, and execute a direct HTTP raid end-to-end
     * without touching Cloudflare.
     */
    it('discovers peers on different ports of the same host and delivers direct raids', async () => {
        const receivedRaids: LanIncomingRaid[] = [];
        const attackerOutcomes: LanRaidOutcome[] = [];

        const defender = new LanP2PService(
            () => ({ teamCode: 'OFFICE1', trainerId: 'raul@host', displayName: 'Raul', raider: null }),
            async (raid) => {
                receivedRaids.push(raid);
                return {
                    raidId: raid.raidId,
                    defenderWon: true,
                    defenderName: 'Bulbasaur',
                    defenderSpecie: 'bulbasaur',
                    summary: 'Bulbasaur defended on LAN!',
                };
            },
            () => {},
        );

        const attacker = new LanP2PService(
            () => ({ teamCode: 'OFFICE1', trainerId: 'william@host', displayName: 'William', raider: { specie: 'cyndaquil', name: 'Cyndaquil', power: 55 } }),
            async (raid) => ({ raidId: raid.raidId, defenderWon: false, defenderName: 'Guard', defenderSpecie: 'eevee', summary: 'ok' }),
            (outcome) => attackerOutcomes.push(outcome),
        );

        try {
            const defPort = await defender.start(false);
            const atkPort = await attacker.start(false);
            assert.ok(defPort > 0 && atkPort > 0 && defPort !== atkPort);

            // Simulate UDP beacon arrival from defender on the same host IP
            const beacon = Buffer.from(JSON.stringify({
                kind: 'wpokemon_beacon',
                instanceId: defender.instanceId,
                trainerId: 'raul@host',
                displayName: 'Raul',
                teamCode: 'OFFICE1',
                host: '127.0.0.1',
                port: defPort,
                raider: null,
            }), 'utf8');
            attacker.handleBeacon(beacon, '127.0.0.1');

            const peers = attacker.getActivePeers();
            assert.strictEqual(peers.length, 1);
            assert.strictEqual(peers[0].port, defPort);

            const res = await attacker.sendRaidToPeer({ specie: 'cyndaquil', name: 'Cyndaquil', power: 55 }, defender.instanceId);
            assert.strictEqual(res.ok, true);
            assert.strictEqual(res.targetName, 'Raul');
            assert.strictEqual(receivedRaids.length, 1);
            assert.strictEqual(receivedRaids[0].raiderName, 'Cyndaquil');
            assert.strictEqual(attackerOutcomes.length, 1);
            assert.strictEqual(attackerOutcomes[0].defenderName, 'Bulbasaur');
        } finally {
            attacker.stop();
            defender.stop();
        }
    });

    /**
     * Validates that scanLocalhostPorts() automatically discovers another
     * instance bound on 127.0.0.1:47822..47831 via GET /ping even when
     * UDP multicast is disabled.
     */
    it('discovers same-host peers via localhost port scan without UDP multicast', async () => {
        const scanTeam = `DUEL_LAN_${Date.now()}`;
        const peerA = new LanP2PService(
            () => ({ teamCode: scanTeam, trainerId: 'a@pc', displayName: 'WinA', raider: null }),
            async (raid) => ({ raidId: raid.raidId, defenderWon: false, defenderName: 'Pika', defenderSpecie: 'pikachu', summary: 'ok' }),
            () => {},
        );
        const peerB = new LanP2PService(
            () => ({ teamCode: scanTeam, trainerId: 'b@pc', displayName: 'WinB', raider: null }),
            async (raid) => ({ raidId: raid.raidId, defenderWon: true, defenderName: 'Eevee', defenderSpecie: 'eevee', summary: 'ok' }),
            () => {},
        );
        try {
            const portA = await peerA.start(false);
            const portB = await peerB.start(false);
            assert.ok(portA >= 47822 && portB >= 47822 && portA !== portB);

            await peerA.scanLocalhostPorts();
            const found = peerA.getActivePeers();
            assert.strictEqual(found.length, 1);
            assert.strictEqual(found[0].displayName, 'WinB');
            assert.strictEqual(found[0].port, portB);
        } finally {
            peerA.stop();
            peerB.stop();
        }
    });

    /**
     * Validates that two isolated instances (e.g. host VS Code + Docker code-server)
     * discover each other and exchange raids + outcomes via the built-in LAN Hub.
     */
    it('discovers peers and delivers raids across isolated networks via built-in LAN Hub', async () => {
        const received: LanIncomingRaid[] = [];
        const outcomes: LanRaidOutcome[] = [];
        const hubPort = 47991;

        const hostWin = new LanP2PService(
            () => ({ teamCode: 'HUB_TEAM', trainerId: 'host@pc', displayName: 'HostVSCode', raider: null }),
            async (raid) => {
                received.push(raid);
                return { raidId: raid.raidId, defenderWon: false, defenderName: 'Pikachu', defenderSpecie: 'pikachu', summary: 'Host raided!' };
            },
            () => {},
        );
        const containerWin = new LanP2PService(
            () => ({ teamCode: 'HUB_TEAM', trainerId: 'cs2@docker', displayName: 'ContainerCS2', raider: { specie: 'chikorita', name: 'Chikorita', power: 40 } }),
            async (raid) => ({ raidId: raid.raidId, defenderWon: true, defenderName: 'Guard', defenderSpecie: 'eevee', summary: 'ok' }),
            (o) => outcomes.push(o),
        );

        try {
            await hostWin.start(false);
            await containerWin.start(false);
            const h1 = await hostWin.tryStartOrAttachHub(hubPort);
            const h2 = await containerWin.tryStartOrAttachHub(hubPort);
            assert.ok(h1 && h2);

            await hostWin.syncWithHub();
            await containerWin.syncWithHub();
            assert.strictEqual(containerWin.getActivePeers().length, 1);

            const sent = await containerWin.sendRaidToPeer({ specie: 'chikorita', name: 'Chikorita', power: 40 }, hostWin.instanceId);
            assert.strictEqual(sent.ok, true);

            await hostWin.syncWithHub();
            await containerWin.syncWithHub();
            assert.strictEqual(received.length, 1);
            assert.strictEqual(outcomes.length, 1);
            assert.strictEqual(outcomes[0].defenderName, 'Pikachu');
        } finally {
            containerWin.stop();
            hostWin.stop();
        }
    });

    /**
     * Validates that getDefaultGatewayIp parses Linux /proc/net/route little-endian
     * hex gateway entries (e.g. 010018AC -> 172.24.0.1) so Docker containers can
     * dynamically discover the host LAN Hub.
     */
    it('parses Linux /proc/net/route default gateway IP dynamically', () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wpokemon-route-'));
        try {
            const routePath = path.join(tmpDir, 'route');
            fs.writeFileSync(
                routePath,
                [
                    'Iface\tDestination\tGateway\tFlags\tRefCnt\tUse\tMetric\tMask\tMTU\tWindow\tIRTT',
                    'eth0\t00000000\t010018AC\t0003\t0\t0\t0\t00000000\t0\t0\t0',
                    'eth0\t000018AC\t00000000\t0001\t0\t0\t0\t0000FFFF\t0\t0\t0',
                ].join('\n'),
            );
            assert.strictEqual(getDefaultGatewayIp(routePath), '172.24.0.1');
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });

    /**
     * Validates that direct LAN P2P raids return the defender's authoritative combat outcome
     * to the attacker, guaranteeing both sides agree on defenderWon and wagerCoins.
     */
    it('returns authoritative combat outcome to attacker in direct LAN raids', async () => {
        const team = `SYNC_DUEL_${Date.now()}`;
        let defenderSideWon: boolean | undefined;
        let attackerOutcome: LanRaidOutcome | undefined;

        const defender = new LanP2PService(
            () => ({ teamCode: team, trainerId: 'def@pc', displayName: 'DefPlayer', raider: { specie: 'pikachu', name: 'Sparky', power: 35 } }),
            async (raid) => {
                defenderSideWon = true;
                return {
                    raidId: raid.raidId,
                    defenderWon: true,
                    defenderName: 'Sparky',
                    defenderSpecie: 'pikachu',
                    wagerCoins: 750,
                    combat: { defenderWon: true, weather: 'storm', rounds: [] },
                    summary: 'Sparky won!',
                };
            },
            () => {},
        );
        const attacker = new LanP2PService(
            () => ({ teamCode: team, trainerId: 'atk@pc', displayName: 'AtkPlayer', raider: { specie: 'eevee', name: 'Vee', power: 30 } }),
            async (raid) => ({ raidId: raid.raidId, defenderWon: false, defenderName: 'Vee', defenderSpecie: 'eevee', summary: 'ok' }),
            (o) => { attackerOutcome = o; },
        );

        try {
            const defPort = await defender.start(false);
            await attacker.start(false);
            (attacker as any).activeHubUrl = null;
            (defender as any).activeHubUrl = null;
            (attacker as any).peers.set(defender.instanceId, {
                instanceId: defender.instanceId,
                trainerId: 'def@pc',
                displayName: 'DefPlayer',
                teamCode: team,
                host: '127.0.0.1',
                port: defPort,
                raider: { specie: 'pikachu', name: 'Sparky', power: 35 },
                lastSeenAt: Date.now(),
            });

            const res = await attacker.sendRaidToPeer({ specie: 'eevee', name: 'Vee', power: 30 }, defender.instanceId, { codingBuff: true, critBonus: 0.05 });
            assert.strictEqual(res.ok, true);
            assert.strictEqual(defenderSideWon, true);
            assert.strictEqual(res.outcome?.defenderWon, defenderSideWon);
            assert.strictEqual(res.outcome?.wagerCoins, 750);
            assert.strictEqual(attackerOutcome?.defenderWon, defenderSideWon);
        } finally {
            attacker.stop();
            defender.stop();
        }
    });

    /**
     * Validates that even when a LAN Hub is active, sendRaidToPeer delivers directly via /raid
     * when the peer is reachable, and that Hub outcomes survive attacker restarts via trainerId.
     */
    it('prefers direct /raid over Hub and delivers Hub outcomes across instanceId restarts via trainerId', async () => {
        const hubPort = 47995;
        const team = `HUB_RESILIENT_${Date.now()}`;
        const outcomesAfterRestart: LanRaidOutcome[] = [];

        const hubHost = new LanP2PService(
            () => ({ teamCode: team, trainerId: 'hub_def@pc', displayName: 'HubDef', raider: { specie: 'pikachu', name: 'Pika', power: 40 } }),
            async (raid) => ({
                raidId: raid.raidId,
                defenderWon: false,
                defenderName: 'Pika',
                defenderSpecie: 'pikachu',
                wagerCoins: 500,
                winnerSpriteCoins: 2,
                summary: 'Attacker won!',
            }),
            () => {},
        );
        const atkFirstSession = new LanP2PService(
            () => ({ teamCode: team, trainerId: 'persistent_trainer@pc', displayName: 'Atk1', raider: { specie: 'charizard', name: 'Zard', power: 55 } }),
            async (raid) => ({ raidId: raid.raidId, defenderWon: true, defenderName: 'Zard', defenderSpecie: 'charizard', summary: 'ok' }),
            () => {},
        );
        const atkRestartedSession = new LanP2PService(
            () => ({ teamCode: team, trainerId: 'persistent_trainer@pc', displayName: 'Atk1', raider: { specie: 'charizard', name: 'Zard', power: 55 } }),
            async (raid) => ({ raidId: raid.raidId, defenderWon: true, defenderName: 'Zard', defenderSpecie: 'charizard', summary: 'ok' }),
            (o) => outcomesAfterRestart.push(o),
        );

        try {
            const defPort = await hubHost.start(false);
            await atkFirstSession.start(false);
            await hubHost.tryStartOrAttachHub(hubPort);
            await atkFirstSession.tryStartOrAttachHub(hubPort);

            // 1) Direct /raid succeeds even when activeHubUrl is set
            (atkFirstSession as any).peers.set(hubHost.instanceId, {
                instanceId: hubHost.instanceId,
                trainerId: 'hub_def@pc',
                displayName: 'HubDef',
                teamCode: team,
                host: '127.0.0.1',
                port: defPort,
                raider: { specie: 'pikachu', name: 'Pika', power: 40 },
                lastSeenAt: Date.now(),
            });
            const directRes = await atkFirstSession.sendRaidToPeer({ specie: 'charizard', name: 'Zard', power: 55 }, hubHost.instanceId);
            assert.strictEqual(directRes.ok, true);
            assert.strictEqual(directRes.outcome?.defenderWon, false);
            assert.strictEqual(directRes.outcome?.winnerSpriteCoins, 2);

            // 2) Hub fallback + attacker restarts with a new instanceId before collecting outcome
            (atkFirstSession as any).peers.set(hubHost.instanceId, {
                instanceId: hubHost.instanceId,
                trainerId: 'hub_def@pc',
                displayName: 'HubDef',
                teamCode: team,
                host: '127.0.0.1',
                port: 1, // unreachable port -> forces Hub fallback
                raider: { specie: 'pikachu', name: 'Pika', power: 40 },
                lastSeenAt: Date.now(),
            });
            const hubRes = await atkFirstSession.sendRaidToPeer({ specie: 'charizard', name: 'Zard', power: 55 }, hubHost.instanceId);
            assert.strictEqual(hubRes.ok, true);
            assert.strictEqual(hubRes.outcome, undefined);

            await hubHost.syncWithHub(); // processes raid & posts outcome keyed by trainerId
            atkFirstSession.stop(); // old session dies before receiving outcome

            await atkRestartedSession.start(false);
            await atkRestartedSession.tryStartOrAttachHub(hubPort);
            await atkRestartedSession.syncWithHub();
            assert.strictEqual(outcomesAfterRestart.length, 1);
            assert.strictEqual(outcomesAfterRestart[0].raidId, hubRes.raidId);
            assert.strictEqual(outcomesAfterRestart[0].winnerSpriteCoins, 2);
        } finally {
            atkRestartedSession.stop();
            atkFirstSession.stop();
            hubHost.stop();
        }
    });

    it('synchronizes the Monday Weekly Boss and shared damage across LAN peers', async () => {
        const team = 'BOSS-LAN';
        const hubPort = 47962;
        const hostPeer = new LanP2PService(
            () => ({ trainerId: 'host@pc', displayName: 'Host', teamCode: team }),
            async () => ({ raidId: 'x', defenderInstanceId: 'h', defenderId: 'host@pc', defenderName: 'Host', defenderWon: false, winnerSpriteCoins: 0, log: [] }),
            () => {},
        );
        const clientPeer = new LanP2PService(
            () => ({ trainerId: 'cli@pc', displayName: 'Client', teamCode: team }),
            async () => ({ raidId: 'y', defenderInstanceId: 'c', defenderId: 'cli@pc', defenderName: 'Client', defenderWon: false, winnerSpriteCoins: 0, log: [] }),
            () => {},
        );

        try {
            await hostPeer.start(false);
            await hostPeer.tryStartOrAttachHub(hubPort);
            await clientPeer.start(false);
            await clientPeer.tryStartOrAttachHub(hubPort);
            await clientPeer.syncWithHub();

            const bHost = hostPeer.getSyncedBoss();
            const bCli = clientPeer.getSyncedBoss();
            assert.ok(bHost && bCli, 'both LAN peers should receive the weekly Boss');
            assert.strictEqual(bCli.specie, bHost.specie);
            assert.strictEqual(bCli.name, bHost.name);

            const updated = await clientPeer.reportLanBossDamage(120, 'Client', 1000);
            assert.ok(updated);
            assert.strictEqual(updated.hp, updated.maxHp - 120);
            assert.strictEqual(updated.lastHitBy, 'Client');
        } finally {
            clientPeer.stop();
            hostPeer.stop();
        }
    });
});
