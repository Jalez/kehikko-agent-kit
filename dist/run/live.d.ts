import type { DeliveryState, TurnEnd } from 'kehikot-module-protocol';
import type { TurnRecorder } from '../record/turns.js';
import { RunLifecycle, type SessionRun, type ForegroundRun } from './lifecycle.js';
import type { NamedPlace } from './place.js';
import type { Viewer } from './pty.js';
import { type ActivityRow } from './rows.js';
import { Viewers, type ViewedRun, type ViewersFollower, type ViewersPort, type ShownPlace } from './viewers.js';
import { Watch, sessionWatch, type Running, type WatchActive, type WatchRecord, type WatchPort, type Unviewed, type State } from './watch.js';
import type { Recorded } from './program-types.js';
export declare const COMMANDS: {
    readonly compact: "/compact";
    readonly clear: "/clear";
};
export type Command = keyof typeof COMMANDS;
export declare const TYPING_QUIET_MS = 4000;
export interface Notice {
    seq: number;
    session: string;
    state: 'needs-you' | 'finished';
    label: string;
    projectPath: string;
    epic: string | null;
    /** The picked parts by what a person calls them, falling back to their ids. */
    parts: string[];
    kehikko: string;
    /** The picked parts' ids, as the place holds them (a press goes by id, never by name). */
    partIds?: string[];
    /** The space the place is, as the host said it (root first), for the notice's words. */
    space?: NamedPlace['space'];
    /** The kehikko's key, when the place is held by one. */
    kehikkoKey?: string | null;
    /** What it needs, when its turn ended needing the person (protocol 2.55.0): "Needs your decision: Merge it?". */
    asks?: string;
    at: number;
}
type Terminal<A extends WatchActive> = SessionRun<State, unknown, unknown, A, unknown> & ViewedRun & {
    switchedTo?: string;
    crons?: number;
};
type Lifecycle<R extends Terminal<WatchActive>> = ConstructorParameters<typeof RunLifecycle<R>>[0];
interface Settings {
    grace?: number;
    quiet?: number;
    stale?: number;
    heldWait?: number;
    port?: () => number | null;
    now?: () => number;
    log?: (line: string) => void;
    recorder?: TurnRecorder | null;
    every?: number | null;
    meterEvery?: number | null;
    watchEvery?: number | null;
}
interface Policy<R> {
    prefix: string;
    name: string;
    quiet: number;
    saidName(input: {
        label: string;
        projectPath: string;
        id: string;
        started?: number;
    }): string;
    noticeAsks(end: TurnEnd): string;
    leavingQuestion?(run: R): void;
    quietJoined?: boolean;
}
/** One instance per server. No identity, permissions or viewer state is shared between servers. */
export declare abstract class LiveRuns<A extends WatchActive, Run extends Terminal<A>, Places extends WatchRecord, Follower extends ViewersFollower<Notice>, Showing extends ShownPlace, U extends Unviewed = Unviewed> {
    protected readonly policy: Policy<Run>;
    readonly runs: Map<string, Run>;
    protected readonly followers: Set<Follower>;
    protected readonly held: Notice[];
    protected readonly activityIs: Map<Follower, string>;
    protected readonly projects: Set<string>;
    protected readonly unviewed: Map<string, U>;
    protected readonly stated: Map<string, {
        state: State;
        since: number;
    }>;
    protected readonly showing: Map<string, Showing>;
    protected readonly feeding: Map<string, number>;
    protected readonly extras: Map<string, ActivityRow[]>;
    protected readonly toldAdopted: Map<string, ActivityRow>;
    protected noticed: number;
    protected readonly grace: number;
    protected readonly quiet: number;
    protected readonly stale: number;
    protected readonly heldWait: number;
    protected readonly now: () => number;
    protected readonly log: (line: string) => void;
    protected readonly recorder: TurnRecorder | null;
    protected readonly watchEvery: number | null;
    port: () => number | null;
    protected constructor(options: Settings, policy: Policy<Run>);
    protected startTimers(options: Settings): void;
    protected viewers(port: ViewersPort<Run, Places, Notice>): Viewers<Run, Places, Follower, Notice, Showing>;
    protected abstract readonly program: ReturnType<Lifecycle<Run>['program']> & {
        isId(id: string): boolean;
    };
    protected abstract readonly viewed: Viewers<Run, Places, Follower, Notice, Showing>;
    protected abstract offerMoves(): void;
    abstract activity(project?: string | null): ActivityRow[];
    protected abstract attach(run: Run, viewer: Viewer, cols: number, rows: number, how: 'install'): void;
    protected abstract settle(run: Run): Promise<void>;
    protected abstract running(file?: string | null): Promise<Running<A>>;
    protected abstract head(project: string, id: string, running: Running<A>): Promise<string>;
    protected abstract others(running: Running<A>, id: string): {
        background: A | null;
        open: A | null;
    };
    protected abstract moveTo(run: Run, id: string, running?: Running<A>): Promise<void>;
    protected abstract meter(run: Run, viewer?: Viewer): Promise<void>;
    protected abstract markWorking(project: string, id: string | null, state: State | null, held?: boolean, waking?: number): void;
    protected terminal(port: Omit<Lifecycle<Run>, 'now' | 'log' | 'runs' | 'program' | 'attach' | 'settle' | 'track' | 'forget' | 'tell'>): RunLifecycle<Run>;
    /** Prefer the terminal's own process. A recorded head is only safe if nobody else holds it. */
    track(run: Run): Promise<void>;
    claim(run: Run, root: string, id?: string | null): boolean;
    sighted(projectPath: string, id: string, via: 'hook' | 'agents', label?: string): boolean;
    show(page: string, showing: Omit<Showing, 'since'> | null): boolean;
    feeds(page: string): () => void;
    unshow(page: string): void;
    showingIn(projectPath: string): Showing[];
    told(projectPath: string, assigned?: {
        key: string;
        session: string;
    }): void;
    look(run: Run, viewer: Viewer, looking: boolean): void;
    protected keepLooked(run: Run): void;
    protected lookedAt(projectPath: string, id: string | null): boolean;
    protected entered(projectPath: string, id: string | null, state: State | null): number;
    subscribe(follower: Follower): () => void;
    rest(): Run[];
    detach(run: Run, viewer: Viewer): void;
    resize(run: Run, cols: number, rows: number): void;
    protected keepDecision(projectPath: string, id: string, decision: Run['decision']): void;
    meters(): Promise<void[]>;
    protected changed(): void;
    protected raise(notice: Notice): void;
    abstract standing(run: Run): {
        state: DeliveryState;
        why: string;
    };
    abstract type(run: Run, data: string): void;
    protected commandSent(_run: Run, _which: Command, _now: number): void;
    command(run: Run, which: Command): true | string;
    protected typedLately(run: Run): boolean;
    protected deliveryState(run: Run): DeliveryState;
    readiness(run: Run): string | null;
    protected release(run: Run): void;
    protected typeAtPrompt(run: Run, text: string): void;
    protected afterState(_run: Run): void;
    protected become(run: Run, state: State | null): void;
    protected noticeLabel(run: Run): string;
    protected notice(run: Run, state: 'needs-you' | 'finished', asks?: string): void;
    protected tell(run: Run): void;
}
type Foreground = ForegroundRun<State, unknown, unknown, WatchActive, unknown> & ViewedRun;
export type WatchSetup<R extends Foreground, P extends WatchRecord> = Omit<Parameters<typeof sessionWatch<R, P, Recorded>>[0], 'every' | 'now' | 'log' | 'runs' | 'followers' | 'toldAdopted' | 'stated' | 'program' | 'titles' | 'learnTitles' | 'find' | 'changed' | 'noticeOf' | 'placed' | 'become' | 'entered' | 'moveTo' | 'running'>;
/** Sessions whose program follows recorded heads and accepts single-key answers. */
export declare abstract class ForegroundRuns<Run extends Foreground, Places extends WatchRecord, Follower extends ViewersFollower<Notice> & {
    context?(said: {
        session: string;
        context: Context | null;
    }): void;
}, Showing extends ShownPlace, Context> extends LiveRuns<NonNullable<Run['joined']>, Run, Places, Follower, Showing> {
    protected abstract readonly program: LiveRuns<NonNullable<Run['joined']>, Run, Places, Follower, Showing>['program'] & {
        escapedEnter?: boolean;
        find(): {
            file: string | null;
        };
        settled(project: string, id: string, wait: number): Promise<string | null>;
        sessions(project: string, ids: string[]): Promise<Recorded[]>;
    };
    protected abstract watchSetup(): WatchSetup<Run, Places>;
    protected abstract find(id: string): Run | null;
    protected abstract placed(run: Run, listed: NonNullable<Run['joined']> | null, at: number): void;
    protected abstract sessions(): Run[];
    protected abstract foldersChanged(run: Run): boolean;
    protected abstract contextOf(projectPath: string, session: string): Promise<Context | null>;
    private readonly metered;
    private readonly titlesAsked;
    private readonly titling;
    protected readonly programTitles: Map<string, string>;
    protected watched: Watch<Run, Places>;
    attach(run: Run, viewer: Viewer, cols: number, rows: number, how: 'new' | 'resumed' | 'attached' | 'background' | 'copy' | 'install', watched?: boolean): void;
    protected noticeOf(one: Unviewed): void;
    protected learnTitles(places: Places, projectPath: string): void;
    inboxOf(projectPath: string): Promise<ActivityRow[]>;
    protected meter(run: Run, viewer?: Viewer): Promise<void>;
    head(projectPath: string, id: string, running?: Running<NonNullable<Run['joined']>>): Promise<string>;
    protected watchPort(): WatchPort<Run, Places>;
    protected followSessions({ sameProject, root, sight, took }: Pick<ViewersPort<Run, Places, Notice>, 'sameProject' | 'root' | 'sight'> & {
        took(run: Run): boolean;
    }): Viewers<Run, Places, Follower, Notice, Showing>;
    get watching(): boolean;
    know(projectPath: string): void;
    recovered(projectPath: string): Promise<void>;
    readCutOffs(projectPath: string, now?: boolean): Promise<void>;
    heardPrompt(id: string, at: number): void;
    engagedAfter(projectPath: string, id: string, since: number, working: boolean, sent?: boolean): boolean;
    protected recount(projectPath: string): void;
    protected markWorking(projectPath: string, id: string | null, state: State | null, held?: boolean, waking?: number): void;
    protected keepWatching(): void;
    watch(): Promise<void>;
}
export {};
