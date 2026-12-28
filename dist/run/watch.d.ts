/**
 * The background watch of the Runs core, and what it recovers after a restart: the same in every agent module,
 * moved here from each module's `live.ts` (its `Runs`). Asking the program, on a clock, what every conversation of
 * the watched projects' places is doing; keeping the record's `working` mark with it; and, once per project after
 * this process started, finding what a restart cut off and the background work that did not finish.
 *
 * Driven through the module's port (`WatchPort`): what is running, the program's answers, the record, the
 * transcript, and the clock. The kit holds no timer and reads no file: `schedule`, the record and the transcript
 * are the module's. The collections the module's
 * `Runs` reads elsewhere (`projects`, `unviewed`, `extras`) are handed in and shared, so every other use of them in
 * the module stays as it was.
 */
import type { LiveState } from '../serve/live.js';
import type { CorePort } from './core.js';
import { type NamedPlace } from './place.js';
import type { ActiveKind, Refusal } from './project.js';
import type { ActivityRow } from './rows.js';
/** What a conversation is doing, as far as its program says. */
export type State = LiveState;
/** One session's state, as a feed says it. */
export interface Stated {
    session: string;
    state: State | null;
    since: number;
}
/**
 * A background session that belongs to one of a project's places and that no run here is a view of. Its process is
 * not this module's and runs none of its hooks, so what it is doing is what the program says (the program's list of
 * processes, the port's `running`), asked on the same clock as the views (`watch`).
 *
 * Built afresh on every asking from two things and nothing else: what the program says is running, and the
 * project's `places.json` — each place's sessions followed to where the conversation is now (the port's `heads`).
 * Never written anywhere.
 */
export interface Unviewed {
    /** The session the background process holds. */
    session: string;
    /** The project (resolved) whose place holds it. */
    projectPath: string;
    /** The place it belongs to: the one whose `current` it is, else the first that lists it. */
    at: NamedPlace;
    label: string;
    state: State | null;
    since: number;
    /** Whether it has had a turn (`needsYou`). */
    turned: boolean;
    /** A person had it on screen while it was waiting: not news. */
    seen?: boolean;
}
/** One process the program says is running, as much of it as the watch reads. */
export interface WatchActive {
    session: string;
    kind: ActiveKind;
    /** What `attach` would take, for a program that has one. */
    handle: string | null;
    pid: number | null;
    name: string;
    state?: State | null;
}
/** What the program says is running, or why it could not be asked. */
export type Running<A extends WatchActive = WatchActive> = {
    known: true;
    active: A[];
} | {
    known: false;
    why: 'too-old' | 'failed';
};
/** A run of the module's `Runs`, as much of it as the watch reads. */
export interface WatchedRun {
    what: string;
    /** The id it was opened under. */
    id: string;
    settled: string | null;
    projectPath: string;
    ended: boolean;
    /** The background session it is a view of, when it is one. */
    joined: WatchActive | null;
    typedAt: number;
    state: State | null;
    stateSince: number;
    looking: {
        readonly size: number;
    };
    pty: {
        readonly pid: number;
    };
}
/** What the program's list says of a run's process. */
export type ActiveOf<R extends WatchedRun> = NonNullable<R['joined']>;
/** A cut-off task as the record keeps it (the module's transcript reader finds them). */
export interface CutOff {
    /** When it was found, in milliseconds. */
    at: number;
    kind: string;
    /** One line, for the person. */
    summary: string;
    tasks: number;
}
/** A place's entry in the record, as much of it as the watch reads. */
export interface WatchPlace {
    epic: string | null;
    parts: readonly string[];
    kehikko: {
        key?: string;
        id?: number;
        name?: string;
    } | null;
    sessions: string[];
    current?: string;
}
/** A conversation's entry in the record, as much of it as the watch reads and writes. */
export interface WatchSession {
    label: string;
    ignored?: unknown;
    background?: true;
    working?: string;
    looked?: string;
    stated?: {
        state: State;
        since: number;
    };
    resumed?: {
        at: string;
        told?: boolean;
    };
    cutOff?: {
        through: number;
        open: CutOff[];
    };
    decision?: {
        at: number;
    };
    turned?: true;
    /** A restart cut it off mid-turn and the person's setting says to carry on (the kit's restart state). */
    resumeLine?: true;
}
/** The record (`places.json`) as the watch reads it. */
export interface WatchRecord {
    places: Record<string, WatchPlace>;
    sessions: Record<string, WatchSession>;
}
export type Read<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    error: string;
};
export type Written = {
    ok: true;
} | {
    ok: false;
    error: string;
};
export type Edit = (entry: WatchSession) => boolean;
/**
 * What the watch needs of the module: its `Runs`, its program, its record and its clock. The clock, the log, the
 * runs, a run's state and the record are every Runs class's (`CorePort`, `run/core`); the rest is the watch's.
 */
export interface WatchPort<R extends WatchedRun, P extends WatchRecord> extends CorePort<R, P> {
    /** How often the program is asked, while there is anything to ask about; null: never on a clock. */
    every: number | null;
    /** The words of the person's setting that turns resuming off, for the log. */
    setting: string;
    /** How many pages follow along. */
    followed(): number;
    /** Say a session's state to every page following: one the module has no run for. */
    say(stated: Stated): void;
    /** A background session nobody has a view of came to need the person, or finished its turn. */
    noticeOf(one: Unviewed): void;
    /** Where a run's process is, as the program's list said it when it was asked at `at`. */
    placed(run: R, listed: ActiveOf<R> | null, at: number): void;
    /** Since when a conversation has been in this state (kept: the same state is never news). */
    entered(projectPath: string, id: string, state: State): number;
    /** The state a conversation was last seen in, and since when, as the module holds it. */
    statedOf(id: string): {
        state: State;
        since: number;
    } | undefined;
    /** Record that the run's process is on another conversation now. */
    moveTo(run: R, session: string, running?: Running<ActiveOf<R>>): Promise<void>;
    /** Open a conversation a restart cut off, with nobody watching, so it is told and carries on. */
    wake(projectPath: string, id: string, at: WatchPlace): Promise<Refusal | R>;
    /** Where the program is, or null when it is not found. */
    located(): string | null;
    /** What the program says is running (the program found where `located` says, when `file` is not given). */
    running(file?: string | null): Promise<Running<ActiveOf<R>>>;
    /** The conversation's id in the program's records, or null when the program no longer has it. */
    settled(projectPath: string, id: string): Promise<string | null>;
    /** Where each of these sessions is now, by the id it was once under. */
    heads(projectPath: string, ids: string[], live: ReadonlySet<string>): Promise<Map<string, string>>;
    /** Whether the person's setting says to resume a conversation a restart cut off. */
    resumes(projectPath: string): boolean;
    /** The place a conversation is listed at, or null. */
    entryOf(record: P, id: string): WatchPlace | null;
    /** Every conversation the record names. */
    idsOf(record: P): string[];
    /** The Inbox lines the record holds besides the sessions' states. */
    rows(record: P, projectPath: string, now: number): ActivityRow[];
    transcript(projectPath: string, id: string): Promise<string | null>;
    /** A transcript's size and when it last changed (ms); throws when it cannot be read. */
    stat(file: string): Promise<{
        size: number;
        mtimeMs: number;
    }>;
    /** The end of a transcript, as text: empty for one that cannot be read. */
    tail(file: string): Promise<string>;
    /** The background tasks a transcript's end says were cut off or failed. */
    cutOffs(tail: string): CutOff[];
    /** When the person last typed a prompt, as the transcript's end says (not finite: never). */
    lastPrompt(tail: string): number;
    /** Whether the transcript's last turn has not ended. */
    midTurn(tail: string): boolean;
}
/** What the module's `Runs` shares with the watch: read elsewhere in it, written here. */
export interface WatchShared {
    /**
     * The projects (resolved) whose places' background sessions are watched: every project a page or an open has
     * named since this server started.
     */
    projects: Set<string>;
    /** The background sessions of those projects' places that no run here is a view of, by session (see `Unviewed`). */
    unviewed: Map<string, Unviewed>;
    /** The Inbox lines the projects' records hold besides the sessions' states (`rows`), by project. */
    extras: Map<string, ActivityRow[]>;
}
/** The longest wait between two askings after the asking has failed: it doubles up to this. */
export declare const WATCH_MOST = 60000;
/**
 * How recently a conversation recorded before this module kept a "working" mark must have last
 * grown to be judged by its transcript instead (`midTurn`): the update that brought this release
 * ended the sessions the old one held, and only their records say where they were.
 */
export declare const LEGACY_WINDOW: number;
/** How far back a conversation's cut-off tasks are told the first time its transcript is read. */
export declare const FIRST_LOOK: number;
/** How often the transcripts of the watched projects' conversations are read for cut-off work, at most. */
export declare const CUTOFF_EVERY = 20000;
/**
 * How long after an Inbox line's `since` a conversation's going to work is still the program's own
 * answer to what the line is about, and not the person. Working that begins later than this is the
 * person's.
 */
export declare const ENGAGED_GRACE = 30000;
export declare class Watch<R extends WatchedRun, P extends WatchRecord> {
    private readonly port;
    private readonly projects;
    private readonly unviewed;
    private readonly extras;
    /** The next asking about background sessions, while one is due (see `watch`): cancels it. */
    private watchTimer;
    /** An asking in flight: never two at once. */
    private watchBusy;
    /** How many askings in a row have failed: the wait doubles with each, and only the first is logged. */
    private watchFailed;
    /** Where each project's places' sessions were followed to, kept while the record and what is running are unchanged. */
    private readonly heads;
    /** Each watched project's look at what was cut off while this module was not running (`recover`), once per project. */
    private readonly recovering;
    /** What each transcript was when it was last read for cut-off work: its size and time, by project and session. */
    private readonly cutRead;
    /** When the transcripts were last read for cut-off work (`CUTOFF_EVERY`). */
    private cutAt;
    /** When the person last typed a prompt in each conversation, as its record says (`heardPrompt`), by session. */
    private readonly prompted;
    constructor(port: WatchPort<R, P>, shared: WatchShared);
    /** Whether an asking about background sessions is due or under way. */
    get watching(): boolean;
    /** The runs that are views of a background session, still open. */
    private views;
    /**
     * Whether there is anything to ask about: a view of a background session, or a project whose
     * places' background sessions are listed — the latter only while a page follows along, since
     * nothing else reads that list.
     */
    private due;
    /**
     * Watch the background sessions of this project's places from now on (see `Unviewed`): what
     * every epic and part of it has running in the background is listed, whether or not anybody has
     * a view of it here. Asked at once when it is new, and then on the clock.
     */
    know(projectPath: string): void;
    /** The look at what a restart cut off in this project, when one was begun (for a test, and for `start`). */
    recovered(projectPath: string): Promise<void>;
    /**
     * What happened in this project's conversations while this module was not running — asked once,
     * when a page or an open first names the project after this process started.
     *
     * ## A conversation a restart cut off mid-turn
     *
     * A conversation whose process this module holds is ended by a restart of the module or of
     * Kehikot. Each conversation's record carries `working` while this module sees it working; one
     * still marked and no longer held by any process was cut off. A record from before that mark is
     * judged by its transcript instead: grown in the last half hour, and its last turn not ended
     * (`midTurn`).
     *
     * Each such conversation, at most once per interruption (the mark is cleared first), and never
     * one a person ended here (ending it clears the mark): one Inbox line says its turn was cut off,
     * and — unless the person turned off "Resume conversations cut off by a restart" in this project
     * — it is resumed with one sentence of the module's (the port's `wake`).
     *
     * ## Background work that did not finish
     *
     * Then every conversation's transcript is read for background tasks that were cut off or failed
     * (`readCutOffs`), so what happened while this module was down is told too.
     */
    /** The conversations this process has begun to wake after a restart: each once. */
    private readonly wakingNow;
    recover(projectPath: string): Promise<void>;
    /**
     * Whether a conversation recorded before this module kept a `working` mark was cut off mid-turn:
     * never read by this release (no `cutOff`), never run in the background, its transcript grown in
     * the last half hour, and its last turn not ended.
     */
    private legacyOf;
    /**
     * Read the transcripts of this project's conversations for background tasks that were cut off or
     * failed, and keep what is found in the record (`cutOff`): each task once, read up to the last one
     * told; told until the person moves the conversation on. A transcript is read again only when it
     * has grown, and only what is newer than the last one told — the first time, the last day of it.
     * Not more often than `CUTOFF_EVERY` unless `now`.
     */
    readCutOffs(projectPath: string, now?: boolean): Promise<void>;
    /** The newest prompt the person typed in a conversation, as its record says (`lastPrompt`): kept, the newest few thousand. */
    heardPrompt(id: string, at: number): void;
    /**
     * Whether the person has been in a conversation since `since`: a prompt in its record after it
     * (`prompted`, where the program's record is read), whichever process the conversation runs in;
     * typing into a terminal of this module that holds it; and, when `working` counts, it going to
     * work later than `ENGAGED_GRACE` after — as a run here, the sweep of what runs elsewhere or the
     * record says. What ends an Inbox line about the conversation that it was there to ask the person
     * to look at. `sent`: only what
     * they sent counts, as the program's record says; what they send in a terminal here is heard by `type`.
     */
    engagedAfter(projectPath: string, id: string, since: number, working: boolean, sent?: boolean): boolean;
    /** The conversations with a kept question that the program no longer has (`readCutOffs`). */
    private readonly gone;
    /** The Inbox lines of a project's record, read again; said where they changed. */
    recount(projectPath: string): void;
    /**
     * Keep the record's `working` mark with what a conversation is doing: set when it starts working,
     * gone when its turn ends or it stops for the person. Nothing is said of "no state": that is also
     * what a conversation cut off looks like, and the mark is what tells that apart (`recover`).
     */
    markWorking(projectPath: string, id: string | null, state: State | null, held?: boolean, waking?: number): void;
    /** The person has the conversation on screen: its "resumed after a restart" line has been seen, and goes. */
    toldResumed(run: R): void;
    /** Ask now, if something is to be asked about and the clock runs, and then keep the clock. */
    kick(): void;
    /** Have the next asking due, if there is a view to ask about and none is due or under way. */
    keepWatching(): void;
    /**
     * Ask the program what each background session this module has a view of is doing (the program's
     * list of processes, the port's `running`), and make that the run's state — so that it is said,
     * listed and noticed exactly as a session that reports is.
     *
     * Its state is asked, on a clock, for as long as there is a view open, and the clock stops with the
     * last one. One asking at a time. A failed asking changes nothing, waits longer before the next, and
     * is logged once until one works. A session the program no longer lists has no state that still
     * holds.
     */
    watch(): Promise<void>;
    /**
     * The background sessions of every watched project's places that no run here is a view of, from
     * what the program says is running and each project's `places.json` — and nothing else. A place's
     * session is followed to where its conversation is now (the port's `heads`), since a program may
     * carry a conversation on under a new id. A session listed under several places is said once, under
     * the place whose `current` it is, else the first place that lists it. A change of state is said to
     * every follower, and a turn that ended or stopped for the person is noticed as a view's is; one
     * first seen in a state is listed and not noticed, since when it got there is not known.
     */
    private see;
    /**
     * Where each session `places` names is now (the port's `heads`): asked of the program's records
     * once, and kept until the record or what is running changes — a conversation is carried on only
     * by a process starting on it, which changes what is running.
     */
    private headsOf;
    /** Say a session's state to every page following: one this module has no run for. */
    private announce;
    /**
     * A background session this run is a view of is on another conversation now: the program started
     * a new one in the same job (the handle stays; the session id is new). Recorded as the place's
     * session, as for a session in a terminal here; the conversation it left stays listed, and can be
     * opened again.
     */
    private movedOn;
    /** The projects this server has been told of (by a page, an open or a report), resolved. */
    knownProjects(): string[];
}
/** Standard background watch for modules that follow recorded session heads. */
export declare function sessionWatch<R extends WatchedRun, P extends WatchRecord, S extends {
    id: string;
}>(port: Omit<WatchPort<R, P>, 'schedule' | 'followed' | 'say' | 'heads' | 'located' | 'settled' | 'rows' | 'runs' | 'statedOf'> & {
    runs: ReadonlyMap<string, R>;
    followers: ReadonlySet<{
        state(stated: Stated): void;
    }>;
    toldAdopted: {
        delete(session: string): void;
    };
    stated: ReadonlyMap<string, {
        state: State;
        since: number;
    }>;
    program: {
        find(): {
            file: string | null;
        };
        settled(project: string, id: string, wait: number): Promise<string | null>;
        sessions(project: string, ids: string[]): Promise<S[]>;
    };
    headOf(id: string, records: ReadonlyMap<string, S>, live: ReadonlySet<string>): string;
    learnTitles(record: P, project: string): void;
    titles: ReadonlyMap<string, string>;
    recordRows(record: P, project: string, now: number, titles: ReadonlyMap<string, string>): ActivityRow[];
}): WatchPort<R, P>;
