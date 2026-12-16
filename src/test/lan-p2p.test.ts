import * as assert from 'assert';
import { describe, it } from 'vitest';
import { LanP2PService, type LanIncomingRaid, type LanRaidOutcome } from '../lan-p2p';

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
});
