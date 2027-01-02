import { type sessionRecords } from '../record/sessions.js';
import type { CutKind, Places, Result, SessionEntry } from '../record/model.js';
import { elsewhereOf, type Elsewhere } from '../run/project.js';
import type { PlaceKeys } from '../page/place.js';
import type { Waiting } from './needs-you.js';
type State = keyof typeof DOING;
type Active = Parameters<typeof elsewhereOf>[0] & {
    session: string;
};
type Running = {
    known: true;
    active: Active[];
} | {
    known: false;
    why: 'too-old' | 'failed';
};
export interface SessionRun {
    id: string;
    settled: string | null;
    key: string | null;
    projectPath: string;
    projectId: string | null;
    label: string;
    startedAt: number;
    state: State | null;
    stateSince: number;
    joined: Active | null;
    copyOf: Active | null;
    waiting?: Waiting | null;
}
export interface Transcript {
    id: string;
    label: string;
    title?: string;
    lastActive: number;
    next?: string[];
    firstPrompt?: string;
    lastPrompt?: string;
    prs?: {
        number: number;
        url: string;
    }[];
}
export interface MeterReading {
    tokens: number | null;
    window: number;
    windowSure: boolean;
    percent: number | null;
    compactAt: number;
    soon: boolean;
    model: unknown;
    cost: {
        usd: number;
        live: boolean;
    } | null;
    compacted: {
        times: number;
        last: {
            at: number | null;
        };
    } | null;
    afterCompact: boolean;
    split: unknown;
    at: number | null;
}
export interface Source<D> {
    name: string;
    sessions(root: string, ids: string[]): Promise<D[]>;
    find(): Found | Promise<Found>;
    supports(file: string): Promise<{
        ok: boolean;
        missing: string | null;
    }>;
    install(): {
        line: string;
        lands: string;
    };
}
interface Found {
    file: string | null;
    looked: string[];
    usual: string[];
}
export interface Registry<R, C> {
    sessions(): R[];
    know(root: string): void;
    claim(run: R, root: string, id: string | null): void;
    settle(run: R): Promise<unknown>;
    running(file?: string): Promise<Running>;
    others(running: Running, id: string): {
        background: Active | null;
        open: Active | null;
    };
    sighted(root: string, id: string, via: 'agents', name: string): void;
    contextOf(root: string, id: string): Promise<C | null>;
}
type Records<K extends CutKind> = Pick<ReturnType<typeof sessionRecords<K>>, 'follow' | 'homeOf' | 'ownOf' | 'recordedIds' | 'sessionsAt'> & {
    readPlaces(root: string): Result<Places<K>>;
    projectRoot(path: string | null): Result<string>;
};
/** One session, as a row in a list. */
export interface Row<Context> {
    origin?: string;
    id: string;
    customName?: string;
    /** What it is called: its name, else the program's title for it, else its first prompt. `''` when it has none yet. */
    label: string;
    /** The first line of its first prompt, when that is not already the label. */
    firstPrompt?: string;
    /** The last thing its person said. */
    lastPrompt?: string;
    /** The pull requests it opened or pushed to, newest last. */
    prs?: {
        number: number;
        url: string;
    }[];
    /** Milliseconds, or null when nothing is known. */
    lastActive: number | null;
    /** Whether this module is running it now. */
    running: boolean;
    /**
     * What its program last said it is doing, and since when — for one that is
     * running and has said. Absent otherwise: a copy too old to say, a session
     * nobody has spoken to yet, one that is not running.
     */
    state?: State;
    since?: number;
    /**
     * Set when the record lists it for this place and the program has nothing
     * by that id on this computer: it ran on another one, or its transcript has
     * been cleaned away here. It cannot be opened, and is shown so that the
     * list agrees with the file.
     */
    missing?: true;
    /** A run Kehikot started for the space: listed while it is not done, and never what the place opens. */
    task?: true;
    /** Whether a recorded conversation here is waiting on a decision. No question content is included. */
    attention?: true;
    /**
     * Set when the program is running it in a process this module did not
     * start, as the program itself said a moment ago (the provider’s process check):
     * `background` is a session with no terminal, and opening it here attaches
     * to it — no second process; anything else is open in a terminal or an
     * editor, cannot be attached to, and opening it here asks first. Absent
     * when nothing else has it, and when the program cannot be asked.
     */
    elsewhere?: Elsewhere;
    /**
     * For one this module is running: `background` when what runs here is a
     * view of a background session, `copy` when a person opened it here beside
     * another process that has it too. Absent for a session that is only here.
     */
    as?: 'background' | 'copy';
    /**
     * How full its context window is, its model, cost and compactions, as its transcript and — for
     * one started here — its own status line say (meter.ts). Only on the place's own rows; absent
     * when nothing is known.
     */
    context?: Context;
    /**
     * Among the project's others: the places of the SAME TOP-LEVEL SPACE that already
     * hold this session — under other sub-spaces, or on another kehikko — in words.
     * Those are the ones most likely to be wanted, and they are listed first.
     */
    near?: string[];
    /**
     * Among the project's others: it belongs to no place (never assigned, or taken off one with
     * "Disconnect this conversation") and was not said to be no Kehikot conversation. The chooser never
     * lists these: typing the command in one connects it.
     */
    unplaced?: true;
}
export interface Listing<Context> {
    ok: true;
    program: {
        name: string;
        /** The binary, or null when it was not found. `foundAt` is the same with the home folder as `~`. */
        found: string | null;
        foundAt: string | null;
        looked: string[];
        /** The same, short enough for one sentence: PATH as one word, then the usual places. */
        where: string;
        /** What an installed copy lacks, when it is too old to use. Null otherwise. */
        lacks: string | null;
        install: {
            line: string;
            lands: string;
        };
        /**
         * Whether the program could be asked what is running elsewhere: `yes`, or
         * why not. `too-old` is a copy whose leases cannot be read;
         * its rows never say `elsewhere`, which is then not the same as nothing
         * running elsewhere.
         */
        asked: 'yes' | 'too-old' | 'failed';
    };
    /** The sessions of this place, in the order they were added. */
    sessions: Row<Context>[];
    /** The one last open here, which opens directly. Null, or absent, when the place has none. */
    current?: string | null;
    /** This place's OWN conversation: the one its frame names as its own. Null when it has none. */
    attached?: string[];
    own?: string | null;
    /** Where each listed conversation belongs, by id, when it belongs to another place: that place in a few words. */
    homes?: Record<string, string>;
    /** Whether sessions started outside Kehikot are reported here (the SessionStart hook is installed). */
    hook?: boolean;
    /**
     * The project's other sessions: they belong to no place, or to another.
     * The ones another place of this space holds first (`near`), then the rest,
     * each by when it was last active.
     */
    others: Row<Context>[];
    /**
     * Everything running, in any project. Said, and not counted against
     * anything: there is no number of sessions at which an open is refused.
     */
    running: {
        id: string;
        label: string;
        projectPath: string;
        place: string | null;
        here: boolean;
        startedAt: number;
        state?: State;
        since?: number;
    }[];
}
/**
 * The run that is running conversation `id` now: the one whose process is on it. A run is on the
 * conversation it last settled on — after `/clear` or `/resume` in it, the new one — so the
 * conversation it was opened under, and has left, is not running in it any more.
 */
export declare function runOf<Run extends SessionRun>(live: readonly Run[], id: string): Run | undefined;
/** A state in words an agent reads without the key to `needs-you`. */
export declare const DOING: {
    readonly working: "working on a turn";
    readonly 'needs-you': "waiting for its person";
    readonly finished: "its turn is over; at its prompt";
};
/** Bind the page and the read-only agent view to the same project and session registry. */
export declare function sessionListing<Run extends SessionRun, Recorded extends Transcript, Context extends MeterReading, Runs extends Registry<Run, Context>, Program extends Source<Recorded>, K extends CutKind = CutKind>(liveModule: {
    theRuns(): Runs;
    sameProject(run: Run, root: string, id?: string | null): boolean;
}, provider: {
    headOf(id: string, known: Map<string, Recorded>, holding: Set<string>): string;
    home(): string;
}, record: Records<K>, keys: PlaceKeys, FOLDERED: Program, placeSpace: (entry: Places['places'][string]) => string, meter: {
    contextWords(c: Context): {
        line: string;
    };
    costSaid(usd: number): string;
    percentOf(n: number, window: number): number;
}, policy: {
    windowField: string;
    keyNow?: (run: Run) => string | null;
    visible?: (run: Run) => boolean;
    prime?: (root: string) => Promise<void>;
    resolveRoot?: (path: string) => Promise<Result<string>>;
    learn?: (runs: Runs, one: Recorded) => void;
    followLabel?: (one: Recorded | undefined, kept?: SessionEntry) => string | undefined;
    title: (runs: Runs, id: string, one: Recorded | undefined, kept?: SessionEntry) => string | undefined;
    origin?: (entry: SessionEntry) => string;
    hook?: () => Promise<boolean>;
}): {
    FOLDERED: Program;
    contextSaid: (context: Context) => {
        at: string | null;
        lastRequest?: {} | undefined;
        compacted?: {
            times: number;
            last: {
                at: string | null;
            };
        } | undefined;
        cost?: {
            usd: number;
            said: string;
            live: boolean;
        } | undefined;
        model: unknown;
        afterCompact?: boolean | undefined;
        said: string;
        tokens: number | null;
        window: number;
        percent: number | null;
        compactsAtAbout: number;
        compactsAtPercent: number;
        compactsSoon: boolean;
    };
    besides: (id: string, run: Run | undefined, running: Running, runs: Runs) => {
        elsewhere?: Elsewhere;
        as?: "background" | "copy";
    };
    ordered: (held: readonly Recorded[], here: readonly string[], key: string, places: Places<K>) => {
        one: Recorded;
        near: string[];
    }[];
    listing: (projectPath: string, key: string, runs?: Runs, program?: Program, projectId?: string | null) => Promise<Listing<Context> | {
        ok: false;
        error: string;
    }>;
    lookedIn: (usual: readonly string[], at?: string) => string;
    keyNow: (run: Run) => string | null;
    sessionSnapshot: (project: string | null, epic: string | null) => Promise<{
        root: {
            ok: true;
            value: string;
        };
        read: {
            ok: true;
            value: Places<K>;
        };
        epic: string | null;
        recorded: Recorded[];
        held: Map<string, Recorded>;
        runs: Runs;
        live: Run[];
        running: Running;
        contexts: Map<string, Context | null>;
    }>;
    sameProject: (run: Run, root: string, id?: string | null) => boolean;
    keys: PlaceKeys;
    sessionsAt: (places: Places<K>, key: string) => string[];
};
export {};
