import { WildPokemonSpecies } from './game-data';
import { EPIC_LEGENDARY_SPECIES } from './models';

export type TimeOfDay = 'day' | 'night';

export const EPIC_WILD_SPAWN_CHANCE = 0.15;

/**
 * Determines time-of-day based on the system clock.
 * Night = 20:00 – 06:00, Day = 06:00 – 20:00.
 */
export class DayNightCycle {

    /** Returns the current time of day with configurable night start/end hours. */
    public static getTimeOfDay(
        date: Date = new Date(),
        nightStartHour: number = 20,
        nightEndHour: number = 6,
    ): TimeOfDay {
        const hour = date.getHours();
        const start = Math.max(0, Math.min(23, Math.floor(nightStartHour)));
        const end = Math.max(0, Math.min(23, Math.floor(nightEndHour)));
        if (start === end) { return 'day'; }
        if (start > end) {
            return (hour >= end && hour < start) ? 'day' : 'night';
        }
        return (hour >= start && hour < end) ? 'night' : 'day';
    }

    /** Returns the overlay opacity for the given time of day. */
    public static getOverlayOpacity(timeOfDay: TimeOfDay): number {
        switch (timeOfDay) {
            case 'night':
                return 0.65;
            case 'day':
            default:
                return 0;
        }
    }

    /**
     * Picks a random wild Pokémon eligible for the current time of day.
     * With EPIC_WILD_SPAWN_CHANCE (15%), spawns a roaming Epic Legendary Shiny showcase.
     * Night-only species only appear at night; non night-only appear anytime.
     */
    public static pickWildPokemon(
        date: Date = new Date(),
        nightStartHour: number = 20,
        nightEndHour: number = 6,
        epicRoll: number = Math.random(),
    ): string | undefined {
        if (epicRoll < EPIC_WILD_SPAWN_CHANCE && EPIC_LEGENDARY_SPECIES.length > 0) {
            return EPIC_LEGENDARY_SPECIES[Math.floor(Math.random() * EPIC_LEGENDARY_SPECIES.length)];
        }
        const timeOfDay = this.getTimeOfDay(date, nightStartHour, nightEndHour);
        const eligible = WildPokemonSpecies.filter(
            entry => !entry.nightOnly || timeOfDay === 'night',
        );

        if (eligible.length === 0) { return undefined; }
        return eligible[Math.floor(Math.random() * eligible.length)].specie;
    }
}
