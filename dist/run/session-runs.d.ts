import { sessionDoors, foregroundSession, SessionLaunches, type RunLifecycle } from './lifecycle.js';
import { announceSession, type ForegroundRun } from './session.js';
import { type WorkQueue, type DeliveryState, type TurnKind, type DoorPlace, type AgentTaskStopResult, type TurnEnd, type PlacedGuard, type SessionFacts, type AgentMessage, type Held as RestartEnds, type RecordedPlaceResult } from 'kehikot-module-protocol';
import { type Pty, type Screen, type Spawn, type Viewer } from './pty.js';
import { type Told, type Found } from '../serve/research.js';
import { Guards, type GuardsPort, type TokensPort, type TokensRecord, Tokens } from './tokens.js';
import { WorkQueueLookup, type KeptWorkQueue, type FindProviders } from '../serve/work-queue.js';
import { SessionOpener } from './open.js';
import { type DeliverySession, type ToolReporter } from 'kehikot-module-protocol/serve';
import { type WatchSetup, ForegroundRuns } from './live.js';
import { type RestartsPort, type Listing, Restarts } from './restarts.js';
import { type DoorsAsked, type HostPlace, type SessionDoor } from '../serve/host-place.js';
import { placeOf, type NamedPlace } from './place.js';
import { type AnswerWay } from '../serve/told.js';
import type { DecisionRecord } from './decisions.js';
import { RunDecisions } from './run-decisions.js';
import type { ActivityRow } from './rows.js';
import type { sessionActivity } from '../record/activity.js';
import { FactsPush } from '../serve/facts-push.js';
import { QuestionWakes } from '../serve/answer-wake.js';
import type { Top } from '../serve/top.js';
import type { Started, Said } from '../record/context-history.js';
import type { ViewedRun } from './viewers.js';
import type { State, WatchActive, Running, Read, Written, Unviewed } from './watch.js';
import type { Refusal, RecordedPlace } from './project.js';
import { ToolCalls } from './tool-calls.js';
import { type Follower, type Showing, type Opening, type WatchOpening, type TaskWatch } from './opening.js';
type WorkFacts = NonNullable<SessionFacts['work']>[number];
type Session = ForegroundRun<State, Told, Found, WatchActive, unknown> & ViewedRun;
type RecordOfSessions = TokensRecord & {
    sessions: Record<string, {
        token?: string;
        added: string;
    }>;
};
type Reports = Parameters<ReturnType<typeof sessionActivity>['tellAdopted']>[0];
type Address = Pick<DoorPlace, 'project' | 'conversation' | 'address'>;
interface Services<P extends RecordOfSessions, R extends Session> {
    tokens: Pick<TokensPort<R, P, NamedPlace, Said, WorkFacts>, 'root' | 'placeKey' | 'placeAt' | 'homeOf' | 'byToken' | 'exists' | 'readTold'>;
    files: Pick<WatchSetup<R, P>, 'headOf' | 'recordRows' | 'mark' | 'markAll' | 'entryOf' | 'idsOf' | 'transcript' | 'stat' | 'cutOffs' | 'lastPrompt' | 'midTurn'>;
    readKeptGuards(file: string): {
        at: number;
        guards: PlacedGuard[];
    } | null;
    writeKeptGuards(file: string, guards: PlacedGuard[]): void;
    placedKeys: Map<string, string>;
    byToken(places: P, token: string): {
        id: string;
    } | null | undefined;
    markSession(path: string, id: string, edit: (entry: DecisionRecord & {
        token?: string;
    }) => boolean): Written;
    tellAdopted(reports: Reports, token: string, kind: string, label: string, choices?: string[]): string | null;
    tellVouched(reports: Reports, token: string, kind: string, label: string, place: Address, choices?: string[]): string | null;
    tellUnheard(reports: Reports, ask: (run: R, end: TurnEnd) => string, run: R, token: string, kind: TurnKind, words: string, choices?: string[]): string;
    currentActivity(expired: (row: ActivityRow) => boolean, runs: Iterable<R>, project: string | null, unseen: Iterable<Unviewed>, extras: ActivityRow[]): ActivityRow[];
    rejectSwitchedStop?: boolean;
    subagents?: boolean;
    module: string;
    token: RegExp;
    readPlaces(path: string): Read<P>;
    readSettings(path: string): {
        actOnMessages: boolean;
        wakeOnMessages: boolean;
        remindTurnEnd: boolean;
        resumeCutOff: boolean;
    };
    seen(one: Unviewed): unknown[];
    skipSwitched?: boolean;
    skipSwitchedDigest?: boolean;
}
type Parent<R extends Session, P extends RecordOfSessions, C> = ForegroundRuns<R, P, Follower<C>, Showing, C>;
/** The host-facing state of one foreground server. Its maps never span module instances. */
export declare abstract class SessionRuns<Run extends Session, Places extends RecordOfSessions, Context, Answer = unknown> extends ForegroundRuns<Run, Places, Follower<Context>, Showing, Context> {
    protected tokens: Tokens<Run, Places, NamedPlace, Said, WorkFacts>;
    protected restarts: Restarts<Run, Places, SessionDoor, NonNullable<Run['joined']>>;
    protected abstract readonly services: Services<Places, Run>;
    protected abstract readonly options: {
        doors?: (asked: DoorsAsked) => Promise<SessionDoor[] | null>;
        host?: string | null;
        tools?: ToolReporter;
        spawn: Spawn;
        screen(cols: number, rows: number): Screen | Promise<Screen>;
    };
    protected switchedToken(_token: string): boolean;
    abstract startedOf(token: string): Started | null;
    abstract placeOf(token: string, projectPath: string | null): RecordedPlace | null;
    /** Install the three record-backed services only after the viewer/watch port exists. */
    protected bindRecord<A>(tokens: Pick<TokensPort<Run, Places, NamedPlace, Said, WorkFacts>, 'root' | 'placeKey' | 'placeAt' | 'homeOf' | 'byToken' | 'exists' | 'readTold'>, guards: GuardsPort<Run, Places, PlacedGuard, A>, restarts: RestartsPort<Run, Places, SessionDoor, NonNullable<Run['joined']>>): Guards<Run, Places, {
        name: string;
        module: string;
        guard: {
            id: string;
            why: string;
            action: "rewrite" | "deny";
            tool: "shell" | "edit";
            match: {
                commands: string[];
                scripts?: string[] | undefined;
                paths?: string[] | undefined;
                checkouts?: "main"[] | undefined;
            };
            rewrite?: string | undefined;
            allow?: string[] | undefined;
            allowPaths?: string[] | undefined;
        };
    }, A>;
    protected reporting(able: {
        tells?: boolean;
    }, mint: () => string, projectPath: string, projectId?: string | null): {
        projectId: string | null;
        port: number | null;
        tells: boolean;
        secret: string | null;
    };
    protected secretFor(tells: boolean, mint: () => string): {
        port: number | null;
        tells: boolean;
        secret: string | null;
    };
    protected hookGuards(queue: WorkQueueLookup): {
        keepGuards: (one: string, guards: PlacedGuard[]) => void;
        keptGuards: (one: string) => {
            at: number;
            guards: {
                name: string;
                module: string;
                guard: {
                    id: string;
                    why: string;
                    action: "rewrite" | "deny";
                    tool: "shell" | "edit";
                    match: {
                        commands: string[];
                        scripts?: string[] | undefined;
                        paths?: string[] | undefined;
                        checkouts?: "main"[] | undefined;
                    };
                    rewrite?: string | undefined;
                    allow?: string[] | undefined;
                    allowPaths?: string[] | undefined;
                };
            }[];
        } | null;
        workQueue: () => Promise<{
            name: string;
            run: {
                test?: string | undefined;
                build?: string | undefined;
                install?: string | undefined;
                typecheck?: string | undefined;
            };
            marks: string[];
            tool?: string | undefined;
            wants?: {
                test?: {
                    minCpu?: number | undefined;
                    sustainedSeconds?: number | undefined;
                    wholeSuiteOnly?: boolean | undefined;
                } | undefined;
                build?: {
                    minCpu?: number | undefined;
                    sustainedSeconds?: number | undefined;
                    wholeSuiteOnly?: boolean | undefined;
                } | undefined;
                install?: {
                    minCpu?: number | undefined;
                    sustainedSeconds?: number | undefined;
                    wholeSuiteOnly?: boolean | undefined;
                } | undefined;
                typecheck?: {
                    minCpu?: number | undefined;
                    sustainedSeconds?: number | undefined;
                    wholeSuiteOnly?: boolean | undefined;
                } | undefined;
            } | undefined;
            cli?: string | undefined;
            direct?: string | undefined;
            hold?: string | undefined;
            lease?: string | undefined;
            personFlag?: string | undefined;
        } | null>;
    };
    protected listing(program: Parameters<SessionRuns<Run, Places, Context>['sessionRestarts']>[0], hostDoors: (asked: DoorsAsked) => Promise<SessionDoor[] | null>, withOwnDoor: Parameters<SessionRuns<Run, Places, Context>['sessionRestarts']>[2], folders: (path: string) => readonly string[]): RestartsPort<Run, Places, SessionDoor, NonNullable<Run["joined"]>>;
    protected initialize(guards: GuardsPort<Run, Places, PlacedGuard, Answer>, listing: RestartsPort<Run, Places, SessionDoor, NonNullable<Run['joined']>>, timers: Parameters<Parent<Run, Places, Context>['startTimers']>[0], queue: Parameters<SessionRuns<Run, Places, Context>['queueFor']>): void;
    protected guardRecord(): {
        readGuards: (file: string) => {
            at: number;
            guards: PlacedGuard[];
        } | null;
        writeGuards: (file: string, guards: PlacedGuard[]) => void;
        every: number | null;
        setting: string;
        followed(): number;
        say(stated: import("./watch.js").Stated): void;
        noticeOf(one: Unviewed): void;
        placed(run: Run, listed: import("./watch.js").ActiveOf<Run> | null, at: number): void;
        entered(projectPath: string, id: string, state: State): number;
        statedOf(id: string): {
            state: State;
            since: number;
        } | undefined;
        moveTo(run: Run, session: string, running?: Running<import("./watch.js").ActiveOf<Run>> | undefined): Promise<void>;
        wake(projectPath: string, id: string, at: import("./watch.js").WatchPlace): Promise<Refusal | Run>;
        located(): string | null;
        running(file?: string | null): Promise<Running<import("./watch.js").ActiveOf<Run>>>;
        settled(projectPath: string, id: string): Promise<string | null>;
        heads(projectPath: string, ids: string[], live: ReadonlySet<string>): Promise<Map<string, string>>;
        resumes(projectPath: string): boolean;
        entryOf(record: Places, id: string): import("./watch.js").WatchPlace | null;
        idsOf(record: Places): string[];
        rows(record: Places, projectPath: string, now: number): ActivityRow[];
        transcript(projectPath: string, id: string): Promise<string | null>;
        stat(file: string): Promise<{
            size: number;
            mtimeMs: number;
        }>;
        tail(file: string): Promise<string>;
        cutOffs(tail: string): import("./watch.js").CutOff[];
        lastPrompt(tail: string): number;
        midTurn(tail: string): boolean;
        now(): number;
        log(line: string): void;
        schedule(run: () => void, ms: number): () => void;
        runs(): Iterable<Run>;
        find(id: string): Run | null;
        changed(): void;
        become(run: Run, state: State | null): void;
        read(projectPath: string): Read<Places>;
        mark(projectPath: string, id: string, edit: import("./watch.js").Edit): Written;
        markAll(projectPath: string, edits: Map<string, import("./watch.js").Edit>): Written;
    };
    protected fileGuardOptions<P, T>(program: P, host: (asked: DoorsAsked) => Promise<HostPlace | null>, posting?: T): {
        kitOf: (one: string) => string | null;
        toldFile: (one: string) => string;
        posting?: NonNullable<T> | undefined;
        host: (asked: DoorsAsked) => Promise<HostPlace | null>;
        startedOf: (one: string) => Started | null;
        keptGuards: (one: string) => {
            at: number;
            guards: {
                name: string;
                module: string;
                guard: {
                    id: string;
                    why: string;
                    action: "rewrite" | "deny";
                    tool: "shell" | "edit";
                    match: {
                        commands: string[];
                        scripts?: string[] | undefined;
                        paths?: string[] | undefined;
                        checkouts?: "main"[] | undefined;
                    };
                    rewrite?: string | undefined;
                    allow?: string[] | undefined;
                    allowPaths?: string[] | undefined;
                };
            }[];
        } | null;
        keepGuards: (one: string, guards: PlacedGuard[]) => void;
        program: P;
    };
    protected guardOptions<P, T>(program: P, host: (asked: DoorsAsked) => Promise<HostPlace | null>, posting?: T): {
        posting?: NonNullable<T> | undefined;
        host: (asked: DoorsAsked) => Promise<HostPlace | null>;
        startedOf: (one: string) => Started | null;
        keptGuards: (one: string) => {
            at: number;
            guards: {
                name: string;
                module: string;
                guard: {
                    id: string;
                    why: string;
                    action: "rewrite" | "deny";
                    tool: "shell" | "edit";
                    match: {
                        commands: string[];
                        scripts?: string[] | undefined;
                        paths?: string[] | undefined;
                        checkouts?: "main"[] | undefined;
                    };
                    rewrite?: string | undefined;
                    allow?: string[] | undefined;
                    allowPaths?: string[] | undefined;
                };
            }[];
        } | null;
        keepGuards: (one: string, guards: PlacedGuard[]) => void;
        program: P;
    };
    protected guardHistory(): {
        startedOf: (one: string) => Started | null;
        keptGuards: (one: string) => {
            at: number;
            guards: {
                name: string;
                module: string;
                guard: {
                    id: string;
                    why: string;
                    action: "rewrite" | "deny";
                    tool: "shell" | "edit";
                    match: {
                        commands: string[];
                        scripts?: string[] | undefined;
                        paths?: string[] | undefined;
                        checkouts?: "main"[] | undefined;
                    };
                    rewrite?: string | undefined;
                    allow?: string[] | undefined;
                    allowPaths?: string[] | undefined;
                };
            }[];
        } | null;
        keepGuards: (one: string, guards: PlacedGuard[]) => void;
    };
    /** Recheck a scoped resume at the spawn boundary after preparing the terminal. */
    protected exactLaunchRefusal(projectPath: string, asked: Extract<Opening, {
        what: 'session';
    }>): Refusal | null;
    protected announce(run: Run, place: NamedPlace, port: Omit<Parameters<typeof announceSession>[1], 'readPlaces' | 'log' | 'watch'> & {
        exact?: true;
    }): Run;
    /** An exact resume retains its recorded scope without claiming a new placement. */
    protected announceOpening(run: Run, asked: Pick<Extract<Opening, {
        what: 'session';
    }>, 'place' | 'exact'>, port: Omit<Parameters<typeof announceSession>[1], 'readPlaces' | 'log' | 'watch'>): Run;
    protected abstract follow(run: Run): void;
    protected abstract remember(run: Run, place: NamedPlace): void;
    protected promptBegan(run: Run): void;
    protected finishRecord(run: Run, label: string): void;
    protected watchSetup(): WatchSetup<Run, Places>;
    protected abstract start(path: string, id: string, request: Extract<Opening, {
        what: 'session';
    }>): Promise<Run | Refusal>;
    protected watchFiles(port: Pick<WatchSetup<Run, Places>, 'headOf' | 'recordRows' | 'mark' | 'markAll' | 'entryOf' | 'idsOf' | 'transcript' | 'stat' | 'cutOffs' | 'lastPrompt' | 'midTurn'>, start: (path: string, id: string, request: Extract<Opening, {
        what: 'session';
    }>) => Promise<Run | Refusal>): WatchSetup<Run, Places>;
    protected sessionWatch(port: Omit<WatchSetup<Run, Places>, 'setting' | 'tail' | 'wake'>, start: (path: string, id: string, request: Extract<Opening, {
        what: 'session';
    }>) => Promise<Run | Refusal>): WatchSetup<Run, Places>;
    protected sessionTokens(port: Pick<TokensPort<Run, Places, NamedPlace, Said, WorkFacts>, 'root' | 'placeKey' | 'placeAt' | 'homeOf' | 'byToken' | 'exists' | 'readTold'>): TokensPort<Run, Places, NamedPlace, Said, WorkFacts>;
    abstract toldFileOf(token: string): string;
    protected sessionRestarts(program: Pick<Listing<NonNullable<Run['joined']>>, 'supports' | 'active'> & {
        find(): {
            file: string | null;
        };
    }, doors: (asked: DoorsAsked) => Promise<SessionDoor[] | null>, own: (doors: SessionDoor[], host: string | null, token: string) => SessionDoor[] | null | undefined, folders: (path: string) => readonly string[]): RestartsPort<Run, Places, SessionDoor, NonNullable<Run['joined']>>;
    protected hookHistory(): {
        startedOf: (one: string) => Started | null;
        doorsOf: (one: string) => string[] | null;
        toldFile: (one: string) => string;
        kitOf: (one: string) => string | null;
        told: (projectPath: string, assigned?: {
            key: string;
            session: string;
        }) => void;
        log: (line: string) => void;
        later: (run: () => void, ms: number) => NodeJS.Timeout;
        spacesTree: (project: string) => Promise<import("kehikot-module-protocol").SpaceMapNode[] | null>;
    };
    protected promptStanding(run: Run & {
        statusTaken: number;
    }): {
        state: DeliveryState;
        why: string;
    };
    toldOf(token: string): Said | null;
    toldFor(projectPath: string | null, session: string): Said | null;
    install(asked: Extract<Opening, {
        what: 'install';
    }>, viewer: Viewer): Promise<Run | Refusal>;
    protected guards: Guards<Run, Places, PlacedGuard, Answer>;
    workQueue: WorkQueueLookup;
    protected abstract readonly lifecycle: RunLifecycle<Run>;
    protected keepGuards(token: string, guards: PlacedGuard[], kit?: string): void;
    protected keptGuards(token: string, kit?: string): {
        at: number;
        guards: {
            name: string;
            module: string;
            guard: {
                id: string;
                why: string;
                action: "rewrite" | "deny";
                tool: "shell" | "edit";
                match: {
                    commands: string[];
                    scripts?: string[] | undefined;
                    paths?: string[] | undefined;
                    checkouts?: "main"[] | undefined;
                };
                rewrite?: string | undefined;
                allow?: string[] | undefined;
                allowPaths?: string[] | undefined;
            };
        }[];
    } | null;
    protected queueFor(find: FindProviders | undefined, kept: () => KeptWorkQueue, hook: (queue: WorkQueue | null) => string, write: (dir: string, line: string) => void): WorkQueueLookup;
    protected sessionTerminal(port: Pick<Parameters<Parent<Run, Places, Context>['terminal']>[0], 'home' | 'release' | 'create'> & {
        environment(): NodeJS.ProcessEnv;
        remove(run: Run): void;
    }): RunLifecycle<Run>;
    protected recordedStart(run: Run, written: Written): void;
    protected placed(run: Run, listed: NonNullable<Run['joined']> | null, at: number): void;
    protected statusAt(run: Run & {
        statusTaken: number;
    }, status: Run['status'], taken: number, at?: number): void;
    protected finishResearch(taskOf: (agent: string) => Promise<string | null>, isResearch: (info: {
        agentType: string | null;
        task: string | null;
    }) => boolean, run: Run, agent: string, agentType: string | null): Promise<void>;
    protected resolve(project: string, session: string, edit: (entry: DecisionRecord) => boolean): void;
    protected decisionProject(token: string): string | undefined;
    received(token: string, messages: readonly AgentMessage[]): void;
    protected readonly reports: {
        projects: Set<string>;
        toldAdopted: Map<string, ActivityRow>;
        now: () => number;
        know: (projectPath: string) => void;
        changed: () => void;
        keepDecision: (projectPath: string, id: string, decision: Run["decision"]) => void;
        answerWay: (token: string, projectPath: string, id: string) => AnswerWay;
        activity: (project?: string | null) => ActivityRow[];
        shownIn: (projectPath: string) => boolean;
        switchedToken: (_token: string) => boolean;
    };
    tellAdopted(token: string, kind: string, label: string, choices?: string[]): string | null;
    tellVouched(token: string, kind: string, label: string, place: Pick<DoorPlace, 'project' | 'conversation' | 'address'>, choices?: string[]): string | null;
    tellFinished(token: string, kind: string, label: string, choices?: string[]): string | null;
    stopTask(asked: string): AgentTaskStopResult;
    activity(project?: string | null): ActivityRow[];
    private decisions?;
    protected get questions(): RunDecisions;
    private readonly taskWatches;
    private taskRun;
    private taskPlace;
    /** Permit a task view to attach to this exact terminal instance and scope. */
    taskWatch(session: string, projectPath: string | null): TaskWatch | null;
    /** A stale watch cannot reopen a terminal or change placement. */
    watchOne(asked: WatchOpening, viewer: Viewer): Run | Refusal;
    abstract sessionOf(asked: string): string;
    abstract end(id: string): boolean;
    protected outlived(row: ActivityRow): boolean;
    /** Only a prompt bearing the record's current token may close its question. */
    protected addressPrompt(session: string, token: string | null, prompt?: string): string | null;
    protected updateLabel(run: Run, label?: string | null): void;
    protected readonly taskIds: Set<string>;
    protected readonly readOnlyIds: Set<string>;
    protected readonly guardsKept: Map<string, {
        at: number;
        guards: PlacedGuard[];
    }>;
    delivery: {
        tick(sessions?: readonly string[]): Promise<number>;
    } | null;
    readonly answersOnly: Set<string>;
    readonly wakes: QuestionWakes;
    protected readonly asleep: Map<string, {
        projectPath: string;
        place: NamedPlace;
    }>;
    protected readonly issued: Map<string, Started>;
    host(): string | null;
    protected toolCalls: ToolCalls | null;
    protected get calls(): ToolCalls;
    protected called(token: string | null, phase: 'pre' | 'post'): void;
    protected runOf(key: string): Run | null;
    knownProjects(): string[];
    protected issue(token: string, started: Started): void;
    doorNamesOf(token: string): string[] | null;
    kitOf(token: string): string | null;
    restartEnds(): RestartEnds;
    doorsChanged(id: string): Promise<{
        added: string[];
        removed: string[];
    } | null>;
    foldersChanged(run: Run): boolean;
    settingsSaved(projectPath: string): void;
    restartIn(id: string, why?: 'moved' | 'doors' | 'folders'): true | string;
    running(file?: string | null): Promise<Running<NonNullable<Run['joined']>>>;
    others(running: Running<NonNullable<Run['joined']>>, session: string): {
        background: NonNullable<Run['joined']> | null;
        open: NonNullable<Run['joined']> | null;
    };
    toldNothing(token: string | null, vouched: 'no' | 'another module’s' | 'this module’s'): void;
    protected shownIn(projectPath: string): boolean;
    protected answerWay(token: string, projectPath: string, id: string): AnswerWay;
    recorded(): void;
    protected factsPush: FactsPush | null;
    protected get facts(): FactsPush;
    protected readonly factsOffered: Map<string, string>;
    protected factsDigest(token: string): string | null;
    protected liveTokens(): Iterable<string>;
    protected offerMoves(): void;
    recorderSettled(): Promise<void>;
    actsOnMessages(token: string): boolean;
    sessions(): Run[];
    type(run: Run, data: string): void;
}
interface Local<P extends RecordOfSessions, R extends Session> extends Services<P, R> {
    isDetached(places: P, id: string): boolean;
    homeOf(places: P, id: string): string | null | undefined;
    assign(path: string, place: NamedPlace, id: string, detail: {
        label: string;
        lastActive: number;
    }): Written;
    attach(path: string, place: NamedPlace, id: string, detail: {
        label: string;
        lastActive: number;
    }): Written;
    freshToken(): string;
    changeAttachment: Parameters<SessionLaunches<R>['start']>[6]['change'];
    learnedSession(id: string): string | null | undefined;
    isPlaceless(places: P, id: string): boolean;
    placeEntryFor(places: P, id: string): Parameters<typeof placeOf>[0] | null;
    placeKey(place: NamedPlace): string;
    projectRoot(path: string): Read<string>;
    learnSession(id: string, now: string): void;
    reserveSwitched?: boolean;
    switching?(run: R): void;
    removeKit(plugin: R['plugin']): void;
    follow(project: string, id: string, top: string, known: {
        label?: string;
        lastActive?: number;
        provenAlias?: true;
    }): Written;
}
/** Sessions resumed in a local terminal. Delivery rechecks both placement and ownership at send time. */
export declare abstract class LocalRuns<Run extends Session, Places extends RecordOfSessions, Context, Answer = unknown> extends SessionRuns<Run, Places, Context, Answer> {
    protected abstract readonly services: Local<Places, Run>;
    protected abstract readonly program: Parent<Run, Places, Context>['program'] & {
        newId(): string;
        topOf(project: string, id: string): Promise<Top | null>;
    };
    protected abstract switchedToken(token: string): boolean;
    abstract deliver(key: string, text: string, messages?: readonly AgentMessage[]): boolean;
    find(id: string): Run | null;
    sessionOf(asked: string): string;
    startedOf(token: string): Started | null;
    placeOf(token: string, projectPath: string | null): RecordedPlace | null;
    recordedPlace(token: string, projectPath: string | null, facts?: boolean): Promise<RecordedPlaceResult>;
    end(id: string): boolean;
    protected recordTurn(run: Run, end: TurnEnd): void;
    endAll(): void;
    remindStalls(): number;
    resumeFor(key: string, text: string, messages?: readonly AgentMessage[]): Promise<boolean>;
    protected canDeliver(run: Run): boolean;
    protected topOf(projectPath: string, id: string): Promise<Top | Refusal | null>;
    /** Detached sessions stay detached. Opening a placeless task at root never claims it. */
    protected remember(run: Run, place: NamedPlace): void;
    protected localSpawn(file: string, args: string[], asked: Extract<Opening, {
        what: 'session';
    }>, cwd: string, projectPath: string, name: string, plugin: string | null, environment: () => NodeJS.ProcessEnv): Promise<Refusal | {
        pty: Pty;
        screen: Screen;
    }>;
    protected establish(run: Run): Promise<boolean>;
    protected launchOptions(prepare: boolean | undefined): {
        closed: {
            readonly ended: 4000;
            readonly rested: 4001;
            readonly installed: 4010;
            readonly notInstalled: 4011;
            readonly refused: 4403;
            readonly missing: 4404;
            readonly silent: 4408;
            readonly elsewhere: 4409;
            readonly orphaned: 4410;
            readonly moved: 4002;
            readonly failed: 4500;
        };
        prepare: boolean | undefined;
        readOnlyIds: Set<string>;
        log: (line: string) => void;
    };
    protected reserve(request: Extract<Opening, {
        what: 'session';
    }> & {
        placeless?: true;
        task?: true;
    }, path: string, id: string, launch: (token?: string) => Promise<Run | Refusal>): Promise<Refusal | Run>;
    protected releaseLaunch(run: Run): void;
    protected launchDoors(configures: boolean | undefined, projectPath: string, projectId: string | null, settled: string | null, reservedToken: string | undefined, place: NamedPlace, placeless: boolean | undefined, port: Omit<Parameters<typeof sessionDoors>[5], 'issue' | 'kehikko' | 'host' | 'log'>): Promise<{
        token: null;
        doors: never[];
        present: never[];
        everywhere: null;
        kehikkoSkills: null;
    } | {
        doors: SessionDoor[];
        present: string[];
        everywhere: {
            name: string;
            module: string;
            version: string;
            origin: string;
        }[] | null;
        kehikkoSkills: {
            name: string;
            text: string;
            description: string;
        }[] | null;
        token: string;
    }>;
    /** Secrets go only to this child, never into its arguments or a file. */
    protected sessionEnvironment(base: NodeJS.ProcessEnv, folder: NodeJS.ProcessEnv, secret: string | null, port: number | null, id: string): {
        KEHIKOT_TELL_PORT?: string | undefined;
        KEHIKOT_TELL_SECRET?: string | undefined;
        KEHIKOT_TELL_SESSION?: string | undefined;
        TERM: string;
        NODE_ENV?: string;
        TZ?: string;
    };
    protected localTerminal(home: Parameters<SessionRuns<Run, Places, Context>['sessionTerminal']>[0]['home'], environment: () => NodeJS.ProcessEnv, create: Parameters<SessionRuns<Run, Places, Context>['sessionTerminal']>[0]['create']): RunLifecycle<Run>;
    protected readonly launches: SessionLaunches<Run>;
    protected localSession<A>(terminal: {
        pty: Pty;
        screen: Screen;
    }, details: Omit<Parameters<typeof foregroundSession<A>>[0], 'at' | 'key' | 'place'> & {
        place: NamedPlace;
    }): {
        reminder: import("kehikot-module-protocol").TurnReminder;
        joined: null;
        config: null;
        owned: boolean;
        kept: null;
        status: null;
        idleAt: number;
        leftOut?: string[] | undefined;
        folders?: string[] | undefined;
        cwd: string;
        folder: string | null | undefined;
        id: string;
        settled: string | null;
        projectPath: string;
        projectId: string | null;
        place: NamedPlace | null;
        at: NamedPlace | null;
        key: string | null;
        secret: string | null;
        copyOf: A | null;
        unchecked: "too-old" | "failed" | null;
        token: string | null;
        doors: SessionDoor[];
        plugin: string | null;
        what: "session";
        statusAt: number;
        restarting: boolean;
        label: string;
        asked: number;
        touched: boolean;
        stirredAt: number;
        printedAt: number;
        attendedAt: number;
        typedAt: number;
        state: null;
        told: null;
        turnEnd: null;
        decision: null;
        agents: Map<any, any>;
        found: never[];
        stateSince: number;
        turned: boolean;
        seen: boolean;
        notices: {
            left: number;
            at: number;
        };
        background: number;
        rested: boolean;
        trackedAt: number;
        idle: null;
        startedAt: number;
        pty: Pty;
        screen: Screen;
        viewers: Set<Viewer>;
        joining: Map<Viewer, string[]>;
        looking: Set<Viewer>;
        ended: boolean;
        prompt: import("../page/input.js").Prompt;
    };
    protected readonly opener: SessionOpener<Run>;
    open(asked: Extract<Opening, {
        what: 'session';
    }>, viewer: Viewer): Promise<Run | Refusal>;
    deliverySessions(): DeliverySession[];
    protected moveTo(run: Run, said: string, _running?: Running<NonNullable<Run['joined']>>): Promise<void>;
}
export declare abstract class TitledRuns<R extends Session, P extends RecordOfSessions, C, Answer, Request extends Extract<Opening, {
    what: 'session';
}>> extends LocalRuns<R, P, C, Answer> {
    protected abstract readonly titleLimit: number;
    private heldTitles?;
    protected get titles(): SessionTitles;
    titled(session: string, known: {
        label: string;
        firstPrompt?: string;
    } | undefined, kept?: {
        title?: string;
    }): string;
    protected abstract launchSession(path: string, id: string, token: string | undefined, asked: Request): Promise<R | Refusal>;
    protected start(path: string, id: string, asked: Request): Promise<R | Refusal>;
}
export declare class SessionTitles extends Map<string, string> {
    private readonly limit;
    constructor(limit: number);
    titled(session: string, known: {
        label: string;
        firstPrompt?: string;
    } | undefined, kept?: {
        title?: string;
    }): string;
    entitle(session: string, title: string): void;
}
export declare function withAddress<T extends {
    hookSpecificOutput: {
        additionalContext?: string;
    };
}>(notes: T | null, addressed: string | null): T | {
    hookSpecificOutput: {
        hookEventName: "UserPromptSubmit";
        additionalContext: string;
    };
} | null;
export {};
