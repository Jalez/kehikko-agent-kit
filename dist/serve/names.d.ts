/** The group of the rows that only wait, each for its own conversation, for a host to show as one with a count. */
export declare const WAITING = "waiting";
/** Words joined as a conversation's name: control characters out, spaces folded, ` · ` between, at most 120 characters. */
export declare function sessionName(words: readonly (string | null | undefined)[]): string;
/**
 * The name of a conversation started at a place, from where it belongs: the project's folder, then
 * each step of its space by name (`hippos-portal · Kiosk › Reel`), then the kehikko it was started on.
 * A program that names its conversations is given this; one that does not, never shows it.
 */
export declare function placeName(projectPath: string, place: {
    space?: readonly {
        id: string;
        name?: string;
    }[];
    kehikkoName?: string;
} | null): string;
/**
 * Whether a label is the name this module gave (`placeName`): the project's folder, alone or before
 * the rest of a place. By its start, not by the place as it is now: a space renamed or a conversation
 * moved since keeps the name it was started under.
 */
export declare function isPlaceName(label: string, projectPath: string): boolean;
/**
 * What the Inbox calls a conversation. Kehikot says the project and the place beside every line, so a
 * name that is only those says nothing: its own title instead, or none.
 */
export declare function inboxLabel(label: string, projectPath: string, title?: string): string;
/**
 * Which end of an id tells conversations apart: `head` for random ids, `tail` for ids made from the
 * time (their heads are the same for every conversation started in one minute). The program's.
 */
export type IdEnd = 'head' | 'tail';
/**
 * What an Inbox line calls a conversation: its own name (`inboxLabel`, with `words` its own title),
 * else its folder and branch (`branch`, else what `branchAt` reads for the folder: the module's, it
 * reads the folder's `.git`), eight characters of its id from `idEnd`, and when it started.
 */
export declare function saidName(one: {
    label: string;
    projectPath: string;
    id: string;
    words?: string | undefined;
    branch?: string | undefined;
    started?: number | null | undefined;
}, idEnd: IdEnd, branchAt?: (folder: string) => string): string;
