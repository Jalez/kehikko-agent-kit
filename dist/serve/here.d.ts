/**
 * The module's "here" command (`/space-here`, or however the program spells a command): a person types it
 * in a conversation, and that conversation is filed under the space they have on screen. The answer, and
 * what it writes, are the same in every agent module; what is the program's is passed in (`HerePort`):
 *
 * - its words: the program's name, a container of it, its command, and what is said when it cannot be
 *   shown that the conversation is real;
 * - `where`: where the conversation runs, as the program says, or the evidence the module has instead.
 *   Anything on this machine can reach the module's door, so the id is a claim: it is believed only as far
 *   as `where` finds it;
 * - the record: the place record's own reads and writes, at the module's paths.
 *
 * The target is never guessed: the place a framed page of the module has on screen in that project, with a
 * container of it on the open kehikko (`showingIn`). None, or more than one, is said with the kehikot to
 * choose from (`kehikko: <key>`), and nothing is written. What it can do is what "Assign here" in the
 * container does: file one conversation under one place of its own project, and make it that place's own
 * when it had none or `own` was said. `off` alone is the container's "Disconnect this conversation", for
 * a conversation on screen in none. It starts, ends and types nothing.
 */
/** What answers start with, so the command can tell the module's answer from anything else on the port. */
export declare const SAID = "Kehikot:";
type Result<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    error: string;
};
/** A place of the record, as far as this reads it: its kehikko and the conversations it lists. */
export interface HereEntry {
    kehikko: {
        key?: string;
        id?: number;
        name?: string;
    } | null;
    sessions: readonly string[];
}
/** The place record, as far as this reads it. */
export interface HereRecord<E extends HereEntry = HereEntry> {
    places: Record<string, E>;
    sessions: Record<string, {
        label?: string;
    } | undefined>;
}
/** What the module says in its program's words. */
export interface HereWords {
    /** The command as a person types it: `/space-here`. */
    command: string;
    /** A conversation of the program, with its article: “a <program> conversation”. */
    aConversation: string;
    /** A container of the module, with its article: “a <program> container”. */
    aContainer: string;
    /** Why nothing could be done when `where` found nothing, without the end: “… does not list this conversation as running”. */
    notFound: string;
}
/** A place, as far as this reads it: its kehikko (by key when it has one) and what the kehikko is called. */
export interface HerePlace {
    kehikko: unknown;
    kehikkoName?: string;
}
export interface HerePort<P extends HerePlace, E extends HereEntry, R extends HereRecord<E>> {
    words: HereWords;
    /** Whether `id` is spelled as one of the program's conversation ids. */
    isId(id: string): boolean;
    /** Where the conversation runs: the folder, as the program says or as the module's evidence has it; null when neither. */
    where(id: string): Promise<{
        folder: string;
    } | null>;
    /** The project a folder is in. */
    projectRoot(folder: string): Result<string>;
    /** Whether the host holds a folder as a project; null when no host answered in time, which says nothing about the folder. */
    hostHas(folder: string): Promise<boolean | null>;
    readPlaces(project: string): Result<R>;
    /** The places pages have on screen in a project, latest first. */
    showingIn(project: string): readonly {
        place: P;
    }[];
    /** A record entry as a place. */
    placeOf(entry: E): P;
    placeKey(place: P): string;
    /** A place's space in words: “space Thesis (sub-spaces Methods + Results)”. */
    placeSpace(place: P | E): string;
    homeOf(places: R, id: string): string | null;
    ownOf(places: R, key: string): string | null;
    isDetached(places: R, id: string): boolean;
    assign(project: string, place: P, id: string, options: {
        own: boolean;
    }): Result<unknown>;
    disconnect(project: string, id: string): Result<unknown>;
    /** The record changed under this project: the lists are said again, and the page on `assigned`'s place puts it on screen. */
    told(project: string, assigned?: {
        key: string;
        session: string;
    }): void;
    /**
     * The conversation's place token, issued to the host (protocol 2.96.0), so a conversation Kehikot did not
     * start can prove which one it is on the kehikko door: the token, or null when it has no record or the
     * host did not take it.
     */
    issueKey(project: string, id: string, kehikko: string | null): Promise<string | null>;
}
/** What a person can add after the command: `own`, `kehikko: <key>`, or `off` alone (disconnect it). */
export declare function readSay(say: string): {
    own: boolean;
    kehikko: string | null;
    off: boolean;
} | null;
/**
 * Do what the command with `say` asks for the conversation `id`, and say what was done in one answer for the
 * person — always starting with `SAID`. Only an assignment or disconnection changes the place record.
 */
export declare function answerHere<P extends HerePlace, E extends HereEntry, R extends HereRecord<E>>(id: string, say: string, port: HerePort<P, E, R>): Promise<string>;
type Found = {
    file: string | null;
};
type Running = {
    known: false;
} | {
    known: true;
    active: readonly {
        session: string;
        cwd?: string | null;
    }[];
};
export interface HereNeeds<Program, Showing, Env> {
    program: Program;
    showingIn(projectPath: string): Showing[];
    knownProjects(): string[];
    hostHas(folder: string): Promise<boolean | null>;
    told(projectPath: string, assigned?: {
        key: string;
        session: string;
    }): void;
    env?: Env;
}
/** Undefined means the list was unavailable. A known list without this session is a refusal. */
export declare function runningFolder<Env>(id: string, found: Found, needs: {
    program: {
        supports(file: string): Promise<{
            lists: boolean;
        }>;
        active(file: string, env?: Env): Promise<Running>;
    };
    env?: Env;
}): Promise<{
    folder: string;
    via: "running";
} | null | undefined>;
export declare function recordedFolder<Env>(id: string, needs: {
    program: {
        find(env?: Env): Found;
        supports(file: string): Promise<{
            lists: boolean;
        }>;
        active(file: string, env?: Env): Promise<Running>;
    };
    env?: Env;
    knownProjects(): string[];
}, folderOfRecord: (id: string, env?: Env) => Promise<string | null>): Promise<{
    folder: string;
    via: "running";
} | {
    folder: string;
    via: "record";
} | null>;
/** Bind the command to the calling module's own record and place key. */
export declare function moduleHere<P extends HerePlace, E extends HereEntry, R extends HereRecord<E>>(id: string, say: string, needs: Pick<HerePort<P, E, R>, 'showingIn' | 'hostHas' | 'told'> & {
    program: {
        isId(id: string): boolean;
    };
}, port: Pick<HerePort<P, E, R>, 'words' | 'where' | 'placeOf' | 'placeKey' | 'placeSpace'> & {
    module: string;
    freshToken(): string;
    projectIdAt(project: string): string | null | Promise<string | null>;
    rememberPlaced(token: string, project: string): void;
    record: Pick<HerePort<P, E, R>, 'projectRoot' | 'readPlaces' | 'homeOf' | 'ownOf' | 'isDetached' | 'assign' | 'disconnect'> & {
        tokenFor(project: string, id: string, fresh: () => string): string | null;
    };
}): Promise<string>;
/** Standard wording for programs that can list running conversations. */
export declare function hereWords(command: string, program: string, article: 'a' | 'an', container?: string): HereWords;
export {};
