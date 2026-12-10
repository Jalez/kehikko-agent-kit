import { type ActivityItem, type ActivityQuestion } from 'kehikot-module-protocol';
import { type Kehikko, type Place } from '../page/place.js';
/** Said of a session that has no place at all: the Inbox has nowhere to take the person for it. */
export declare const NOT_PLACED = "not placed in a space";
/** Said when the module cannot tell what its session waits for. Never a guess at which. */
export declare const CANT_TELL = "can\u2019t tell what it\u2019s waiting for";
/** The protocol's place of an activity item (`placeSchema`), as this file builds it. */
export type ActivityPlace = NonNullable<ActivityItem['place']>;
/**
 * The place a session's item carries: the space by its whole path, root first (`space`; its first id is the
 * `epic`), the depth-2 space as `parts` for a host that reads epics and parts, and the kehikko's key when it
 * was opened on one. A session in Root, the whole project, says Root as every space reference does: `space: []`
 * with no epic or parts (protocol 2.142.0; the protocol's client leaves it out for a host that does not take
 * it). Null only for no place: the item then says `NOT_PLACED`.
 *
 * `epic` and `parts` are said from the space alone (`epicPartsOf`), never from the parts the session picked
 * there: picks are what it looks at, not where it is. A session in P with A picked is P's, not A's
 * (Jalez/kehikko#672).
 */
export declare function activityPlace(place: (Partial<Place> & {
    kehikko?: Kehikko | null;
}) | null | undefined): ActivityPlace | null;
/** What a session waits for, as its program reported it. Absent fields are not known. */
export interface Waiting {
    /** A permission it asks for: the tool, in the program's own words, and the command or path it would run on. */
    permission?: {
        tool: string;
        command?: string | null;
    };
    /** A question it asked the person. */
    question?: string | null;
}
/** What it waits for, in words: the permission's tool and command, else the question, else `CANT_TELL`. */
export declare function waitingWords(waiting: Waiting | null | undefined): string;
/**
 * The item's `detail` for a session that needs the person: what it waits for, and `NOT_PLACED` when it
 * has no place at all (Root is a place). Clipped to the protocol's limit, never refused for its length.
 */
export declare function needsYouDetail(waiting: Waiting | null | undefined, place: ActivityPlace | null): string;
/**
 * The item's question (protocol 2.55.0, 2.120.0): what it waits for, to be answered in the session itself,
 * so the Inbox offers Go to it to that session. Null when it cannot tell (the detail says so), or the session
 * has no id yet.
 */
export declare function needsYouQuestion(waiting: Waiting | null | undefined, to: {
    module: string;
    session: string | null | undefined;
}): ActivityQuestion | null;
