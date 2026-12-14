/**
 * A place as the Runs core reads it off the wire and names it: the same in every agent module, moved here from
 * each module's `live.ts` (and `NamedPlace` from its `record.ts`). Pure.
 */
import { type Place, type SpaceStep } from '../page/place.js';
/** A place with the names a person knows it by. */
export interface NamedPlace extends Place {
    /** What the kehikko is called now. Stored for reading, never compared. */
    kehikkoName?: string;
    /** The host's row number for it today. Stored beside a key as a note, never compared. */
    kehikkoId?: number;
    /**
     * What a person calls each of `parts`, in the same order. Never stored and
     * never compared: it is carried so that a notice can name the place in
     * words (see `Notice` in live.ts).
     */
    partNames?: string[];
    /** The space the host said the place is (`context.space`, root first): what it is filed under, by its ids, and named by. */
    space?: SpaceStep[];
}
/**
 * What a session is called in its program's own lists, from where it belongs: the agent kit's (`placeName`), the
 * same in every agent module — the project's folder, each step of its space by name, the kehikko.
 */
export declare function placeName(projectPath: string, place: NamedPlace | null): string;
/** A number off the wire, kept between `least` and `most`; `otherwise` for anything that is not a positive number. */
export declare const size: (raw: unknown, least: number, most: number, otherwise: number) => number;
/** A place off the wire, or null. Ids and the kehikko's key are checked; the names — the kehikko's, the parts' — are labels and only bounded. */
export declare function readPlace(raw: unknown): NamedPlace | null;
/** A place as `places.json` holds it, as the rest of the Runs core names one. */
export declare function placeOf(entry: {
    epic: string | null;
    parts: readonly string[];
    kehikko: {
        key?: string;
        id?: number;
        name?: string;
    } | null;
}): NamedPlace;
