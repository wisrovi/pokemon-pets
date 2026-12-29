import { describe, it, expect } from 'vitest';
import { Pet, PokemonGym } from '../models';
import {
    BossChargeTracker,
    canDeployBossRaid,
    assignExclusiveRole,
    canAssignAsGymDefender,
    computeSquadSynergyMultiplier,
    createBossEncounter,
    applyLiveQualityRegen,
    resolveBossCounterPulse,
    computeBossVictoryRewards,
    getMondayWeekKey,
    getWeeklyBossForDate,
} from '../boss-raid';

describe('Boss Raid 2.0 & 3 Exclusive Combat Roles', () => {
    function makePet(name: string, level = 20): Pet {
        return { name, specie: 'pikachu', color: 'yellow', level, candyFed: level };
    }

    it('enforces mutual exclusivity across Arena Leader, Gym Defender, and Boss Slayer', () => {
        const pets = [makePet('Pika'), makePet('Char'), makePet('Gengar'), makePet('Lucario')];
        const gyms: PokemonGym[] = [{
            id: 'gym-1', x: 100, y: 100, name: 'Code Gym', level: 1,
            assignedPets: ['Char'], prestige: 0, wins: 0, medals: 0,
        }];

        expect(assignExclusiveRole(pets, gyms, 'Pika', 'arena_leader').ok).toBe(true);
        expect(canAssignAsGymDefender(pets[0]).ok).toBe(false);

        // Gym defender cannot be assigned as Boss Slayer without unassigning first
        expect(assignExclusiveRole(pets, gyms, 'Char', 'boss_slayer').ok).toBe(false);

        // Boss Slayer cannot become Gym Defender
        expect(assignExclusiveRole(pets, gyms, 'Gengar', 'boss_slayer').ok).toBe(true);
        expect(canAssignAsGymDefender(pets[2]).ok).toBe(false);

        // Tri-element squad synergy
        const syn = computeSquadSynergyMultiplier(['electric', 'ghost', 'fighting']);
        expect(syn.atkMult).toBe(1.08);
    });

    it('charges Boss exclusively via quality gates, supports live overheal/shield/relay and awards MVP + Last Hit', () => {
        const tracker = new BossChargeTracker(0);
        tracker.recordQualityGate('docker_coverage_80'); // +25
        tracker.recordQualityGate('tdd_green');          // +25
        tracker.recordQualityGate('pylint_93');          // +20
        tracker.recordQualityGate('pre_commit_pass');    // +20
        tracker.recordQualityGate('pomodoro_complete');  // +15 -> capped 100
        expect(tracker.getCharge()).toBe(100);
        expect(canDeployBossRaid(false, [makePet('Gengar')], 100).ok).toBe(false);
        expect(canDeployBossRaid(true, [], 100).ok).toBe(false);
        expect(canDeployBossRaid(true, [makePet('Gengar')], 100).ok).toBe(true);
        expect(tracker.consumeForDeployment()).toBe(true);
        expect(tracker.getCharge()).toBe(0);

        const slayers = [makePet('Gengar', 50), makePet('Lucario', 50)];
        const enc = createBossEncounter(slayers, 'Mewtwo-X', 1, 'ghost');
        const hit1 = applyLiveQualityRegen(enc, 'docker_coverage_80', 'alice', 1_000, true);
        expect(hit1.damageDealt).toBeGreaterThan(0);

        // Quality Shield halves counter-pulse damage
        const pulse = resolveBossCounterPulse(enc, 40, 2_000);
        expect(pulse.damageTaken).toBe(20);

        // Vanguard Relay activates when active Slayer faints
        enc.slayers[0].hp = 10;
        const relay = resolveBossCounterPulse(enc, 100, 10_000_000);
        expect(relay.relayedTo).toBe('Lucario');

        // Finish Boss
        enc.hp = 10;
        applyLiveQualityRegen(enc, 'tdd_green', 'alice', 2_500, true);
        expect(enc.defeated).toBe(true);
        const rewards = computeBossVictoryRewards(enc, 'alice');
        expect(rewards.eligible).toBe(true);
        expect(rewards.isMvp).toBe(true);
        expect(rewards.isLastHit).toBe(true);
        expect(rewards.spriteCoins).toBe(6); // 3 base + 2 MVP + 1 Last Hit
    });

    it('rotates the weekly Boss deterministically every Monday and matches across LAN peers', () => {
        const sun = Date.UTC(2026, 11, 27, 23, 59, 0); // Sunday
        const mon = Date.UTC(2026, 11, 28, 0, 1, 0);   // Monday
        const fri = Date.UTC(2027, 0, 1, 15, 0, 0);    // Friday same week

        expect(getMondayWeekKey(sun)).toBe('2026-12-21');
        expect(getMondayWeekKey(mon)).toBe('2026-12-28');
        expect(getMondayWeekKey(fri)).toBe('2026-12-28');

        const b1 = getWeeklyBossForDate(mon, 'WPIPE-TEAM');
        const b2 = getWeeklyBossForDate(fri, 'wpipe-team');
        expect(b1.specie).toBe(b2.specie);
        expect(b1.name).toBe(b2.name);
        expect(b1.weekKey).toBe('2026-12-28');
    });
});
