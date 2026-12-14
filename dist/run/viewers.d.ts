/**
 * The viewers of the Runs core: who has a run on screen, what each framed page shows, the pages following along,
 * and what a person's keys and looks do to a run — the same in every agent module, moved here from each module's
 * `live.ts` (its `Runs`). Putting a viewer on a run and taking it off (`attach`, `detach`), its size, what is typed
 * into it, the record's marks of a look (`looked`), a state's `since` (`stated`) and a question kept (`decision`),
 * the followers' notices held for later (`subscribe`), and putting away the runs that are done (`rest`).
 *
 * Driven through the module's port (`ViewersPort`): what is running, the program's own words for a few things (what
 * an id looks like, when a run holds what it was started with), the record, and the clock. The kit holds no timer:
 * `schedule` is the module's, and a run's `idle` is the cancel it returns. The collections the module's `Runs` reads
 * elsewhere (`followers`, `held`, `stated`, `showing`, …) are handed in and shared, so every other use of them in
 * the module stays as it was.
 */
import { type Prompt } from '../page/input.js';
import type { CorePort } from './core.js';
import { elsewhereOf } from './project.js';
import { type Pty, type Screen, type Viewer } from './pty.js';
import type { ActivityRow } from './rows.js';
import type { Read, Stated, State, Unviewed, WatchRecord } from './watch.js';
/** What a view says the program elsewhere is (`elsewhereOf`). */
type ElsewhereOf = Parameters<typeof elsewhereOf>[0];
/** A run of the module's `Runs`, as much of it as the viewers read and write. */
export interface ViewedRun {
    what: string;
    /** The id it was opened under. */
    id: string;
    settled: string | null;
    projectPath: string;
    projectId: string | null;
    /** The folder the program was started in. */
    cwd: string;
    folder?: string | null;
    label: string;
    ended: boolean;
    /** Put away by `rest`. */
    rested: boolean;
    /** Whether a person has typed anything into it. */
    touched: boolean;
    state: State | null;
    stateSince: number;
    seen: boolean;
    stirredAt: number;
    printedAt: number;
    attendedAt: number;
    typedAt: number;
    /** How many background tasks the program said were still running when its turn last ended. */
    background: number;
    /** The clock on an untouched, unrecorded run nobody is watching (`detach`): the cancel `schedule` returned. */
    idle: (() => void) | null;
    /** The background session this run is a view of, when it is one. */
    joined: ElsewhereOf | null;
    /** A background session this module started itself, that the run is a view of. */
    owned?: boolean;
    copyOf: ElsewhereOf | null;
    unchecked: string | null;
    leftOut?: string[];
    /** Its subagents' finished research, each an Inbox item until the person opens the session. */
    found: readonly unknown[];
    /** The decision its agent asked the person for, until they answer. */
    decision: {
        at: number;
        asks?: {
            text: string;
            choices: readonly string[];
        } | null;
    } | null;
    /** Kehikot is typing its own line at the prompt: the person's keys wait here. */
    holding?: string[] | null;
    /** What is typed at its prompt and not sent, counted (`promptAfter`). */
    prompt: Prompt;
    pty: Pty;
    screen: Screen;
    viewers: Set<Viewer>;
    joining: Map<Viewer, string[]>;
    looking: Set<Viewer>;
}
/** A notice no page was there to take, as much of it as the viewers read. */
export interface HeldNotice {
    session: string;
    state: State;
}
/** Something following along, as much of it as the viewers drive. */
export interface ViewersFollower<N extends HeldNotice> {
    /** Whether this one can pass a notice on to a host. */
    notices: boolean;
    /** The project (resolved) whose sessions its activity list is about; null for every project's. */
    project?: string | null;
    state(stated: Stated): void;
    notice(notice: N): void;
    /** The whole activity list, when it changes and once on arrival. */
    activity?(rows: ActivityRow[]): void;
    /** A project's record changed under the page: one was reported started, or one was connected (`assigned`). */
    sessions?(project: string, assigned?: {
        key: string;
        session: string;
    }): void;
}
/** One page's place, as much of it as the viewers read (see `show`). */
export interface ShownPlace {
    /** The project, resolved. */
    projectPath: string;
    /** The place's key. */
    key: string;
    /** Whether the open kehikko has this module's container: false when the page is framed but its kehikko holds none. */
    onScreen: boolean;
    since: number;
}
/** How many pages' places are kept at once: a bound on what anything on loopback with the ticket can grow. */
export declare const SHOWING_PAGES = 32;
/**
 * What the viewers need of the module: its `Runs`, its program's words, its record and its clock. The clock, the
 * log, the runs, a run's state and the record are every Runs class's (`CorePort`, `run/core`); the rest is theirs.
 */
export interface ViewersPort<R extends ViewedRun, P extends WatchRecord, N extends HeldNotice> extends CorePort<R, P> {
    /** How long an untouched, unrecorded run nobody is watching is kept after its last viewer leaves (ms). */
    grace: number;
    /** How long a run that is done, and that nobody is looking at, is kept before it is put away (ms). */
    quiet: number;
    /** How long a run said to be working may print nothing before its state is no longer known (ms). */
    stale: number;
    /** How long after a page begins following it is handed the notices nobody was there for (ms; 0: at once). */
    heldWait: number;
    /** Whether the program takes a backslash before Enter as a new line (`promptAfter`; not said: it does not). */
    escapedEnter(): boolean | undefined;
    /**
     * Whether a question on screen takes its answer with no Enter: then what a person types while the run needs them
     * went to the question, and the prompt is counted from empty again; a lone Esc that dismisses it leaves the prompt
     * as it was. When not, nothing typed while it needs them answers a decision it waits on.
     */
    answersWithoutEnter: boolean;
    /** Whether this is a conversation id of the program's. */
    isId(id: string): boolean;
    /** Whether `run` is the project's at `root`, by the project's id and where its folder is. */
    sameProject(run: R, root: string, id: string | null): boolean;
    /** The sessions running now, oldest first. */
    sessions(): R[];
    /** The activity list as it stands: one project's, or every project's (null). */
    activity(project: string | null): ActivityRow[];
    /** Say a run's context to its viewers when it changed — and to `viewer` regardless. */
    meter(run: R, viewer?: Viewer): Promise<void>;
    /** Why what is typed at the run's prompt cannot be pressed now, or null when it can: a change is metered. */
    readiness(run: R): string | null;
    /** Ask the program whether this session exists yet, and what it is called; record what it says. */
    settle(run: R): Promise<void>;
    /** Whether the person changed the project's other folders since the run started. */
    foldersChanged(run: R): boolean;
    /** Whether the run holds what it was started with (a task's brief, a first prompt), recorded or not yet: never ended untouched. */
    holds(run: R): boolean;
    /** Whether a run that is done and quiet is still not put away (beyond the background work its turn left running). */
    keeps(run: R): boolean;
    /** A person typed into the run at `at`, after `stirredAt` was set. */
    typed?(run: R, at: number): void;
    /** The person answered the run: after its decision went, before the record is told. */
    cleared?(run: R): void;
    /** Whether a notice held for a run whose state is not the notice's is still true. */
    stillTrue?(run: R, notice: N): boolean;
    /**
     * For a program whose untouched run is let go another way: where the program is, asked once the run is to be let
     * go, before it is looked at again; then `letGo` ends it instead of the kit's `kill`.
     */
    whereNow?(): {
        file: string | null;
    } | Promise<{
        file: string | null;
    }>;
    letGo?(run: R, file: string | null): void;
    /** Watch the background sessions of this project's places from now on. */
    know(projectPath: string): void;
    /** Ask now, if something is to be asked about and the clock runs, and then keep the clock. */
    kick(): void;
    /** Have the next asking due, if there is a view to ask about and none is due or under way. */
    keepWatching(): void;
    /** The Inbox lines of a project's record, read again; said where they changed. */
    recount(projectPath: string): void;
    /** The person has the conversation on screen: its "resumed after a restart" line has been seen, and goes. */
    toldResumed(run: R): void;
    /** The project at or above this folder, resolved. */
    root(projectPath: string): Read<string>;
    /** Record a conversation this module did not start as reported in a project, not yet assigned. */
    sight(projectPath: string, id: string, via: 'hook' | 'agents', now: number, label: string): Read<P>;
}
/** What the module's `Runs` shares with the viewers: read elsewhere in it, written here too. */
export interface ViewersShared<F extends ViewersFollower<N>, N extends HeldNotice, S extends ShownPlace> {
    /** Pages following along (see `subscribe`). */
    followers: Set<F>;
    /** The last activity list handed to each follower, as text, so that only a change is said. */
    activityIs: Map<F, string>;
    /** Notices no page was there to take, oldest first. */
    held: N[];
    /** The state each conversation was last seen in, and since when, by session id (see `entered`). */
    stated: Map<string, {
        state: State;
        since: number;
    }>;
    /** What each framed page has open, by the page's own id (see `show`). */
    showing: Map<string, S>;
    /** How many feeds each page has open: what it shows is kept only while one is (see `feeds`). */
    feeding: Map<string, number>;
    /** The projects (resolved) whose places' background sessions are watched. */
    projects: Set<string>;
    /** The background sessions of those projects' places that no run here is a view of, by session. */
    unviewed: Map<string, Unviewed>;
}
export declare class Viewers<R extends ViewedRun, P extends WatchRecord, F extends ViewersFollower<N>, N extends HeldNotice, S extends ShownPlace> {
    private readonly port;
    private readonly followers;
    private readonly activityIs;
    private readonly held;
    private readonly stated;
    private readonly showing;
    private readonly feeding;
    private readonly projects;
    private readonly unviewed;
    constructor(port: ViewersPort<R, P, N>, shared: ViewersShared<F, N, S>);
    /**
     * Whether `run` is the project's at `root` (`sameProject`), and if it is and the project's folder
     * has moved since, follow it there: what is recorded is written in the new folder from now on,
     * the lists find it there, and its viewers are told that the program is still in the old one.
     * The process is not touched: it is never ended or restarted here.
     */
    claim(run: R, root: string, id?: string | null): boolean;
    /**
     * A conversation this module did not start was reported in a project — by
     * the program's own hooks or its list of processes. Recorded as not yet
     * assigned (one this module runs, or one that belongs somewhere, is left as
     * it is), and every page following that project reads its list again.
     */
    sighted(projectPath: string, id: string, via: 'hook' | 'agents', label?: string): boolean;
    /**
     * What a framed page has open, as it says (`POST /api/showing`): its project, the place it
     * stands on, and whether this module's container is on the open kehikko. Kept until the page says
     * otherwise or its last feed closes (`feeds`); what `$kehikot-here` takes as "on screen".
     */
    show(page: string, showing: Omit<S, 'since'> | null): boolean;
    /**
     * A page's feed opened (`GET /api/feed?page=…`): what it says it shows is kept until the last of
     * its feeds closes. Counted, so that an old connection whose close arrives after the page opened
     * a new one does not forget what the new one said. Returns the close.
     */
    feeds(page: string): () => void;
    unshow(page: string): void;
    /** The places a page has on screen in this project (resolved), with this module's container there: the latest first, one per place. */
    showingIn(projectPath: string): S[];
    /**
     * Every page following this project reads its list again: the record changed under it. `assigned`
     * is `$kehikot-here` having connected a conversation to a place: the page on that place puts it on screen.
     */
    told(projectPath: string, assigned?: {
        key: string;
        session: string;
    }): void;
    /**
     * Put a viewer on a run: the screen as it stands, then everything after.
     *
     * The screen is asked for from inside the emulator's own write queue, so
     * what is sent is everything the pty said up to this moment. What the pty
     * says between this call and the screen being taken is not in it — it is
     * queued behind the marker — so it is kept for this viewer (`joining`) and
     * sent right behind the screen, and only then does the viewer follow along:
     * nothing twice and nothing missed. A viewer that leaves before its screen
     * is taken is sent nothing and is never added. Then the pty is
     * told this viewer's size, which is also what makes a full-screen program
     * redraw itself for the window it is now in.
     */
    attach(run: R, viewer: Viewer, cols: number, rows: number, how: string, watched?: boolean): void;
    /**
     * The page says whether this viewer has the run on screen. A view mounted
     * behind another keeps following, and is not somebody looking.
     */
    look(run: R, viewer: Viewer, looking: boolean): void;
    /**
     * A person opened the session: its subagents' finished research is in front of them, and those
     * items go — the rule every finished item of the session follows.
     */
    opened(run: R): void;
    /**
     * A person has it on screen: what it is waiting for is in front of them, and its Inbox line goes.
     * Kept in the record while it waits (`looked`), so that a restart does not bring the line back.
     * Written whether or not it was already seen in memory: this is the one path a look always takes.
     */
    saw(run: R): void;
    /**
     * Write that a person had this needs-you conversation on screen (`looked`), once per question.
     * Every place `seen` becomes true for one waiting calls it: a seen held only in memory is lost to
     * a restart, the view ending, or a state flap, and the line comes back (`needsYou`).
     */
    keepLooked(run: R): void;
    /** Whether the record says a person had this conversation on screen while it was waiting for them (`saw`). */
    lookedAt(projectPath: string, id: string | null): boolean;
    /** The last person looking at it looked away. */
    left(run: R): void;
    /**
     * Since when a conversation has been in `state`: when it was first seen there, kept for as long
     * as it stays there. Its Inbox item's `since` is this, so the same state said again is the same
     * item and never news again — whichever of a view (a run) or the background sweep (`Unviewed`)
     * says it, and after this module restarts (the record's `stated`). Only a move to another state
     * starts a new `since`.
     */
    entered(projectPath: string, id: string | null, state: State | null): number;
    /**
     * Follow along: told every change of state from now on, and — a moment
     * later (`heldWait`) — handed the notices nobody was there for: those
     * that are still true then, which is to say the session is still in that
     * state and still on nobody's screen. Returns the function that stops
     * following.
     */
    subscribe(follower: F): () => void;
    /**
     * Put away the sessions that are done and that nobody is looking at
     * (`quiet`). Called on a clock; returns the ones it ended.
     *
     * What decides is what the session's program has said it is doing:
     *
     *  - `working`, `needs-you`: never. Not after an hour and not after a day.
     *    One is an agent mid-task; the other holds a question whose answer
     *    exists nowhere but in that process.
     *  - `finished`: once it has been finished, and left alone, for the whole
     *    time. Counted from the turn ending, the last thing a person typed, or
     *    the last person looking away, whichever is latest. What it prints at
     *    its prompt does not start the clock again.
     *  - nothing known — a copy too old to report, or one whose reports do not
     *    arrive: the rule there was before, silence for the whole time.
     *
     * Never one somebody has on screen, and never the installer. Nothing is
     * recorded and nothing is said to a person: a viewer still following from
     * behind another view is told `rested` and lets go, and the place resumes
     * the session when it is next opened.
     *
     * This is also where a `working` that has outlived its evidence is taken
     * back (`stale`).
     */
    rest(): R[];
    detach(run: R, viewer: Viewer): void;
    resize(run: R, cols: number, rows: number): void;
    /**
     * Hand the program what the page's emulator sent. All of it reaches the
     * program — its questions have to be answered — and only what a person
     * typed marks the session as typed into (see `page/input`).
     */
    type(run: R, data: string): void;
    /** The person answered the session: the decision it was waiting on goes, here and in the record. */
    answered(run: R): void;
    /**
     * Keep a conversation's question in its record (`decision`), or take it away (null): from there it
     * is said when no run of it is (put away, after a restart). Nothing is started or typed for it.
     */
    keepDecision(projectPath: string, id: string, decision: ViewedRun['decision']): void;
}
export {};
