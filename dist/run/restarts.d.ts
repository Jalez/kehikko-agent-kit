/**
 * The restarts of the Runs core: what tells a person a running session would be started differently now, and a
 * restart on their press — the same in every agent module, moved here from each module's `live.ts` (its `Runs`).
 * Whether the project's other folders changed since a run started (`foldersChanged`, `settingsSaved`), which doors
 * it would be given now (`doorsChanged`), ending one to be resumed (`restartIn`), and what the program says is
 * running beside it (`running`, `others`).
 *
 * Driven through the module's port (`RestartsPort`): the project's folders, the host's doors, the program's list of
 * processes. The process is ended with the kit's `kill`; the module resumes it as it resumes any.
 */
import type { Place } from '../page/place.js';
import type { CorePort } from './core.js';
import { type Pty, type Viewer } from './pty.js';
import type { Running, State, WatchActive } from './watch.js';
/** A run of the module's `Runs`, as much of it as the restarts read and write. */
export interface RestartedRun<L extends Place = Place> {
    what: string;
    id: string;
    settled: string | null;
    token: string | null;
    ended: boolean;
    projectPath: string;
    projectId: string | null;
    cwd: string;
    folder?: string | null;
    /** The background session this run is a view of, when it is one. */
    joined: WatchActive | null;
    /** A background session this module started itself, that the run is a view of. */
    owned?: boolean;
    /** The project's other folders it was started with. */
    folders?: readonly string[] | null;
    /** The doors it was started with. */
    doors: readonly {
        name: string;
    }[];
    /** The place a host filed it under since it opened. */
    at?: L | null;
    state: State | null;
    /** Ended by a person to be resumed. */
    restarting: boolean;
    viewers: Set<Viewer>;
    pty: Pty;
}
/** Why a session is restarted: its project's folder moved, its kehikko's doors, or the project's other folders. */
export type RestartWhy = 'moved' | 'doors' | 'folders';
/** The program's list of what is running: where the program is, whether it can list, and what it lists. */
export interface Listing<A extends WatchActive> {
    /** Where the program is (the watch's `located`). */
    located(): string | null;
    /** Whether the program there can list what is running. */
    supports(file: string): Promise<{
        lists: boolean;
    }>;
    /** What the program there says is running. */
    active(file: string): Promise<Running<A>>;
}
/** What the restarts need of the module: its runs (`CorePort`), the project's folders, the host's doors, the program's list. */
export interface RestartsPort<R extends RestartedRun, P, D extends {
    name: string;
}, A extends WatchActive> extends CorePort<R, P> {
    /** The project's other folders as a start gives them now. */
    folders(projectPath: string): readonly string[];
    /** The doors a session of this run's would be given now (the host's answer); null when the host does not answer. */
    doorsAt(run: R & {
        token: string;
    }, kehikko: string | null): Promise<D[] | null>;
    /** Those doors with this module's own, as a start gives them. */
    withOwn(doors: D[], token: string): D[];
    /** The program's list of what is running, for `running`; a module that asks it its own way leaves it out. */
    listing?: Listing<A>;
    /** For a program with more reasons not to restart one: the sentence, or null to go on. */
    refuses?(run: R, why: RestartWhy): string | null;
    /** For a program that stops one another way first: what stops it, or null; the process is ended after. */
    stops?(run: R): Promise<unknown> | null;
}
export declare class Restarts<R extends RestartedRun, P, D extends {
    name: string;
}, A extends WatchActive> {
    private readonly port;
    constructor(port: RestartsPort<R, P, D, A>);
    private get listing();
    /**
     * Whether the project's other folders are not the ones `run` was started with: a change the person made applies
     * when the session restarts. Compared as a start gives them (its project's, wherever it runs). Never for a view
     * of a session started elsewhere: it was given no folders of this module's.
     */
    foldersChanged(run: R): boolean;
    /**
     * The person saved the project's settings: each running session of that project whose other folders are now not
     * the ones it has is told so, for the line that offers a restart, and told again when they are the same once more.
     */
    settingsSaved(projectPath: string): void;
    /**
     * Which doors a running session would be given now that it was not, and which it has that its kehikko no longer
     * holds — by name, for the line that offers a restart. Null when it was given none, or the host does not answer.
     */
    doorsChanged(id: string): Promise<{
        added: string[];
        removed: string[];
    } | null>;
    /**
     * End a session whose project's folder was renamed under it, so that it is resumed in the new folder: only on a
     * person's press, and never while it is working. Its viewers are closed and open it again, which resumes the same
     * session with the new folder as its working directory. A sentence when it is not done.
     */
    restartIn(id: string, why?: RestartWhy): true | string;
    /** What the program says is running, asked now. Not asked of a copy that cannot answer, and that is said as what it is. */
    running(file?: string | null): Promise<Running<A>>;
    /**
     * Of what is running, the processes that hold this session and are not this module's own: the background one if
     * there is one — a view of it starts nothing, so it is always the one to take — and otherwise a process with a
     * terminal of its own.
     */
    others(running: Running<A>, session: string): {
        background: A | null;
        open: A | null;
    };
}
