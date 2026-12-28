interface Elsewhere {
    kind: 'interactive' | 'background' | 'other';
    called: string;
    cwd: string;
    pid: number | null;
    since: number | null;
    name: string;
}
import { type Place, type SpaceStep } from './place.js';
/**
 * A place as the page of an agent module holds it, what the views it keeps mounted are, and a notice as the
 * line a panel draws: the same in every agent module. What is the module's is passed in: its place key
 * (bound to its id), and how a place is said in words. Pure: what is passed in is all it reads.
 */
/** A place as the page holds it: the project's folder with the key inside it. */
export interface Standing extends Place {
    /** Where the project's folder is now. After a rename, the same project (`projectId`) at a new path. */
    projectPath: string;
    /**
     * The project's permanent id (protocol 2.1.0, `context.projectId`), absent from an older host.
     * What a place, a view and what is remembered are filed under (`projectOf`), so a folder renamed
     * while a session runs is the same project and not a switch to another.
     */
    projectId?: string;
    kehikkoName: string;
    /** What a person calls each picked part, by id. For a notice's words; never compared. */
    partNames: Record<string, string>;
    /** The space the host stands in, root first (`[]` the root): what the place is filed under, and its words. */
    space: SpaceStep[];
    /** The host's row number for the kehikko today: a note beside a key, and all there is without one. */
    kehikkoId: number | null;
    key: string;
}
/**
 * What the host said, as a place — or null when there is nothing to open:
 * the page has not been greeted, nothing is framing it, or no project is
 * open. A session with no project is a session in no folder, which nobody
 * asked for; a plain terminal falls back to a home shell there, and this does not.
 *
 * The kehikko is named by its `key` whenever the host sends one (protocol
 * 1.1.0), because the key is the same after the project is removed and added
 * again and on another machine, and the `id` is a row number that is not. A
 * host that sends no key is an older one, and the place falls back to the id.
 */
export declare function standing(host: {
    where: 'listening' | 'unhosted' | 'hosted';
    projectPath: string | null;
    epic: string | null;
    parts: readonly {
        id: string;
        picked: boolean;
        heading?: string;
    }[];
    kehikko: {
        id: number;
        name: string;
        key?: string;
    } | null;
    projectId?: string | null;
    /** `context.space`: the space the host stands in. */
    space?: {
        path: readonly SpaceStep[];
    } | null;
    /** `context.instance` (protocol 2.133.0): the instance the host says this is, by its space. */
    instance?: {
        space?: readonly string[];
    } | null;
    /** `context.scope`: at `project` the place is the root space, the project itself. */
    scope?: string | null;
}, placeKey: (place: Place) => string): Standing | null;
/** How many terminal views the page keeps mounted. A view let go is only a viewer: its session runs on. */
export declare const MOST_VIEWS = 8;
export interface View {
    /** This page's own number for it; a fresh one makes a fresh emulator and a fresh socket. */
    n: number;
    at: Standing;
    /** The session it is on. Null until the server has said which id a new one got. */
    session: string | null;
    shownAt: number;
    /**
     * Whether there is anything in it to keep: the program has a record of the
     * session, or somebody has typed into it. A view that is neither is let go
     * when the canvas moves on, and the server ends what was behind it.
     */
    kept: boolean;
    /** A person, told the session is open in another process, chose to open a copy of it here anyway. */
    copy?: boolean;
    /**
     * Opened as a new conversation this module started for its place: filed there by itself, as the
     * place's own when it has none, once its person speaks to it — nobody types the command for it.
     */
    started?: true;
    /** A person asked for this new conversation ("New conversation"): the place does not switch it for its own. */
    chosen?: true;
}
/** A notice of a session that needs its person or is finished, as far as its line reads it. */
export interface PlaceNotice {
    state: 'needs-you' | 'finished';
    label: string;
    epic: string | null;
    /** The picked parts by what a person calls them, falling back to their ids. */
    parts: string[];
    kehikko: string;
    /** The picked parts' ids, as the place holds them (a press goes by id, never by name). */
    partIds?: string[];
    /** The space the place is, as the host said it (root first), for the notice's words. */
    space?: SpaceStep[];
    /** What it needs, when its turn ended needing the person (protocol 2.55.0). */
    asks?: string;
    /** The kehikko's key, when the place is held by one. */
    kehikkoKey?: string | null;
}
/**
 * A notice as the line a panel draws and the level it draws it at, in the
 * protocol's own format. Null when it cannot be filed: the format files
 * every line under an epic, and a session in a place with no epic, noticed
 * while the canvas is on none, has nothing true to be filed under.
 *
 * It says which of the two it is first, then which session, then where —
 * and nothing about who is speaking: the panel says that itself. Where is
 * the module's `placeWords`, the place in a person's words.
 */
export declare function noticeLine(placeWords: (at: Pick<PlaceNotice, 'epic' | 'parts' | 'kehikko' | 'space'>) => string, notice: Pick<PlaceNotice, 'state' | 'label' | 'epic' | 'parts' | 'kehikko' | 'partIds' | 'kehikkoKey' | 'asks' | 'space'>, canvasEpic: string | null): {
    epic: string;
    message: string;
    level: 'attention' | 'done';
    place?: {
        epic: string;
        parts?: string[];
        kehikko?: string;
    };
} | null;
/** How a session was opened, as far as its words read it: with which other process, if any, and what it was not given. */
export interface OpenedHow<E> {
    background?: E;
    copyOf?: E;
    unchecked?: 'too-old' | 'failed';
    leftOut?: string[];
}
/**
 * The word beside a session opened in a way a person should know, and what it means; null when it was opened plainly.
 * What is the module's is passed in: where another process has it, in words (`where`), what opening a copy means
 * (`copyMeans`) and the word for folders left out (`leftOut`).
 */
export declare function standingWords<E>(how: OpenedHow<E> | undefined, program: string, now: number, words: {
    where: (there: E, now: number) => string;
    copyMeans: string;
    leftOut: string;
}): {
    word: string;
    means: string;
} | null;
/**
 * The views to point at the project's new folder: those of the same project (by id) still holding
 * the old path. Only the path changes — the view, its socket and its session are kept.
 */
export declare function relinked(views: readonly View[], at: Pick<Standing, 'projectPath' | 'projectId'> | null): View[] | null;
/**
 * How long a place has to be stood on before a NEW session is started for it.
 * Picking three parts is three places on the way to the fourth, and only the
 * last is wanted. Reopening a session that exists does not wait.
 */
export declare const SETTLE_MS = 600;
/** The views to let go of, least recently shown first, never the one on screen. */
export declare function surplus(views: readonly View[], shown: number | null, most?: number): View[];
/** What a session is called where there is room for a few words, short enough to cost nothing. */
export declare function brief(label: string, most?: number): string;
/** The quiet line after "Leave it": where the conversation is, and that nothing was started here. */
export declare function leftSaid(program: string, label: string, there: Elsewhere | null): string;
/** The two plain actions beside that line. */
export declare const COPY_HERE = "Open a copy";
export declare const NEW_HERE = "Start a new conversation";
export declare function elsewhereWords(kindWords: (there: Elsewhere) => string, explanation: string): {
    whereWords: (there: Elsewhere, now: number) => string;
    elsewhereSaid: (program: string, label: string, there: Elsewhere | null, now: number) => string;
};
export declare const LEAVE: {
    word: string;
    means: string;
};
export declare const LEFT_OUT = "folders left out";
type NoticePlace = Pick<PlaceNotice, 'epic' | 'parts' | 'kehikko'> & {
    space?: readonly SpaceStep[];
};
/** Keep the module's place key and space spelling together for notices and navigation. */
export declare function placeRules(projectKey: (project: {
    projectPath: string;
    projectId?: string | null;
}) => {
    key: string;
} | null, key: Parameters<typeof standing>[1], spaceName: (place: Omit<NoticePlace, 'kehikko'>) => string): {
    standing: (host: Parameters<typeof standing>[0]) => Standing | null;
    projectOf: (at: {
        projectPath: string;
        projectId?: string | null;
    }) => string;
    placeId: (at: {
        projectPath: string;
        projectId?: string | null;
        key: string;
    }) => string;
    placeWords: (at: NoticePlace) => string;
    noticeLine: (notice: Parameters<typeof noticeLine>[1], canvasEpic: string | null) => {
        epic: string;
        message: string;
        level: "attention" | "done";
        place?: {
            epic: string;
            parts?: string[];
            kehikko?: string;
        };
    } | null;
};
/** How a process holding the conversation is identified. */
export declare function processKind(interactive: string): (there: Pick<Elsewhere, "kind" | "called">) => string;
export declare function unlockedCopy(program: string): {
    word: string;
    means: string;
};
export {};
