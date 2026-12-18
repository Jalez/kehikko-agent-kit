import { activityPlace } from './needs-you.js';
import type { Place, Kehikko } from '../page/place.js';
/**
 * The Inbox item that says a place holds more than its one conversation (the module's own report, `activity.set`;
 * never host state). The same in every agent module.
 *
 * A place opens its own conversation and nothing else (`page/open-step`). Every other conversation listed there —
 * one a person typed `/kehikot-here` in, one moved in, one left from before — is said here, in plain words, with what
 * each one is: its title, whether it is working, waiting for the person or idle, and when it was last active. The
 * item goes to the place, where the module's page lists the same conversations with a Delete beside each
 * (`page/others-here`).
 *
 * It is said, never asked: `done`, low (Jalez/kehikko#1113). Keeping several conversations is no decision, and a
 * leftover one waits on nobody, so it never counts in Needs you. A finished item the person does not go to leaves
 * for Earlier after a day; the module's page keeps the list with its Delete buttons for as long as they are there.
 *
 * Runs Kehikot started for the space leave by themselves once they end done and idle (`record/runs`), so a place
 * whose only extras are runs still going says nothing: the item is for what will not go away on its own. When it is
 * said, a run still going is named in it too, so the count is the count the page shows.
 */
export interface Extra {
    id: string;
    title: string;
    lastActive: number | null;
    doing: 'working' | 'needs-you' | null;
    /** A run Kehikot started for the space, still listed because it is not done. */
    run: boolean;
}
/** The item's id for a place: never a session id, so a host's Go to it opens the place, not one conversation. */
export declare const extrasItemId: (key: string) => string;
/** How long ago, in a few words. */
export declare function agoWords(at: number, now: number): string;
/** One extra in words: “title” · working · 2 h ago. */
export declare function extraWords(one: Extra, now: number): string;
/**
 * The item, or null when there is nothing to say: no extras, or only runs still going.
 * `since` is when the oldest extra that will not leave by itself was listed here: the same extras said again are the
 * same item, never news.
 */
export declare function extrasItem(o: {
    key: string;
    place: (Partial<Place> & {
        kehikko?: Kehikko | null;
    }) | null;
    /** What a person calls the place ("UI improvements", "Root"). */
    name: string;
    extras: readonly Extra[];
    since: number;
    project: string;
    now: number;
}): {
    id: string;
    state: 'done';
    label: string;
    detail: string;
    since: number;
    priority: 'low';
    place?: NonNullable<ReturnType<typeof activityPlace>>;
    project: string;
} | null;
