import { type DoorsAsked, type HostPlace, type SessionDoor } from '../serve/host-place.js';
import { type BelongRecord } from '../record/belong.js';
import type { Pty, Screen, Spawn, Viewer } from './pty.js';
import { type FolderCheck, type RunFolder } from '../serve/folder.js';
import { elsewhereOf, type Refusal } from './project.js';
interface TerminalRun {
    id: string;
    what: 'session' | 'install';
    pty: Pty;
    screen: Screen;
    settled: string | null;
    label: string;
    asked: number;
    stirredAt: number;
    printedAt: number;
    trackedAt: number;
    ended: boolean;
    restarting: boolean;
    rested: boolean;
    placeless?: boolean;
    joined: unknown;
    idle: (() => void) | null;
    state: unknown;
    viewers: Set<Viewer>;
    joining: Map<Viewer, string[]>;
    looking: Set<Viewer>;
}
interface Port<R extends TerminalRun> {
    now(): number;
    log(message: string): void;
    runs: Map<string, R>;
    closed: Record<'installed' | 'notInstalled' | 'failed' | 'moved' | 'rested' | 'ended', number>;
    program(): {
        find(): {
            file: string | null;
        } | Promise<{
            file: string | null;
        }>;
        supports(file: string): Promise<{
            ok: boolean;
        }>;
        install(): {
            line: string;
        };
        explain(output: string, code: number, line: string): string;
    };
    home(): string;
    environment(): NodeJS.ProcessEnv;
    screen(cols: number, rows: number): Screen | Promise<Screen>;
    spawn: Spawn;
    create(initial: ReturnType<typeof installer>): R;
    attach(run: R, viewer: Viewer, cols: number, rows: number, how: 'install'): void;
    settle(run: R): Promise<void>;
    track(run: R): Promise<void>;
    cleanup(run: R): void;
    forget(id: string): void;
    tell(run: R): void;
    release(run: R): void;
    stir?(): void;
    retryQuiet?: boolean;
    discard?(run: R): boolean;
    isolated?(run: R): boolean;
    background?(run: R): Promise<boolean>;
}
declare function installer(pty: Pty, screen: Screen, now: () => number, notices: number): {
    what: "install";
    id: string;
    settled: null;
    projectPath: string;
    cwd: string;
    projectId: null;
    place: null;
    at: null;
    key: null;
    secret: null;
    joined: null;
    copyOf: null;
    unchecked: null;
    token: null;
    doors: never[];
    config: null;
    plugin: null;
    owned: boolean;
    kept: null;
    status: null;
    statusAt: number;
    idleAt: number;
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
/** One lifecycle per module. Each PTY has its own decoder and settlement clock. */
export declare class RunLifecycle<R extends TerminalRun> {
    private readonly port;
    private readonly notices;
    private installs;
    constructor(port: Port<R>, notices: number);
    session(pty: Pty, screen: Screen): {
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
    /** Build the environment only after screen setup. The provider owns any
     * launch reservation and must unwind it together with its temporary files. */
    spawnSession(file: string, args: string[], size: {
        cols: number;
        rows: number;
    }, options: {
        cwd: string;
        projectPath: string;
        name: string;
        environment(): NodeJS.ProcessEnv;
        beforeSpawn?(): Refusal | null;
        rollback(): void;
    }): Promise<{
        pty: Pty;
        screen: Screen;
    } | Refusal>;
    install(asked: {
        cols: number;
        rows: number;
    }, viewer: Viewer): Promise<R | Refusal>;
    follow(run: R, before?: (chunk: string) => void, after?: (chunk: string) => void): void;
    private finish;
}
type Active = Parameters<typeof elsewhereOf>[0];
type Running = {
    known: true;
} | {
    known: false;
    why: 'too-old' | 'failed';
};
/** An interactive resume needs fresh consent for a second process. Check the
 * recorded folder only after consent, never substitute a newly requested one. */
export declare function launchFolder<A extends Active, T extends Running>(project: string, settled: string | null, file: string, asked: {
    copy?: boolean;
    exact?: boolean;
    folder?: unknown;
}, port: {
    name: string;
    running(file: string): Promise<T>;
    others(running: T, id: string): {
        open: A | null;
    };
    folderFor(project: string, id: string): string | null;
    checkFolder(project: string): FolderCheck;
    log(line: string): void;
    closed: {
        elsewhere: number;
        refused: number;
    };
}): Promise<Refusal | {
    where: Extract<RunFolder, {
        ok: true;
    }>;
    copyOf: A | null;
    unchecked: "too-old" | "failed" | null;
}>;
/** Serialize starts per place. A failed launch gives its reservation back,
 * including when the provider throws before a terminal exists. */
export declare class SessionLaunches<R extends Pick<TerminalRun, 'ended' | 'what' | 'settled' | 'placeless'> & {
    projectPath: string;
    key: string | null;
}> {
    private readonly launches;
    start(projectPath: string, key: string, id: string, session: string | null, task: boolean, launch: (token?: string) => Promise<R | Refusal>, port: {
        runs: Map<string, R>;
        refused: number;
        exact?: true;
        freshToken(): string;
        read(project: string): {
            ok: true;
            value: BelongRecord;
        } | {
            ok: false;
            error: string;
        };
        change(project: string, edit: (record: BelongRecord) => void | boolean, durable: true): {
            ok: true;
        } | {
            ok: false;
            error: string;
        };
    }): Promise<R | Refusal>;
}
type AskPlace = (asked: DoorsAsked) => Promise<HostPlace | null>;
type AskDoors = (asked: DoorsAsked) => Promise<SessionDoor[] | null>;
/** Prefer a single host answer. Explicit door sources bypass the place
 * lookup, except for providers that request separate skills. */
export declare function launchDoors(door: DoorsAsked, port: {
    host(): string | null;
    hostPlace: AskPlace;
    hostDoors: AskDoors;
    withOwnDoor(doors: SessionDoor[] | null, host: string | null, token: string): SessionDoor[] | null;
    options: {
        place?: AskPlace;
        doors?: AskDoors;
    };
    separateSkills?: boolean;
    log(line: string): void;
}): Promise<{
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
}>;
export { processRuns, type SessionRun, type ForegroundRun, openedTurn, foregroundSession, announceSession } from './session.js';
/** Resumes use their recorded identity. Only a fresh launch may claim its reservation. */
export declare function sessionDoors(enabled: boolean | undefined, projectPath: string, projectId: string | null, settled: string | null, reserved: string | undefined, port: Parameters<typeof launchDoors>[1] & {
    tokenFor(root: string, id: string, fresh: () => string): string | null;
    freshToken(): string;
    issue(token: string): void;
    kehikko(): string | null;
}): Promise<{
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
/** One foreground launch gate, inside the caller's reservation. Recovery and
 * provider lineage repair must finish before checking for another process. */
export declare function foregroundLaunch<A extends Active, T extends Running, B extends {
    reads?: boolean;
}>(project: string, id: string, asked: {
    session?: string | null;
    copy?: boolean;
    exact?: boolean;
    folder?: unknown;
}, port: {
    program: {
        name: string;
        find(): {
            file: string | null;
        };
        settled(root: string, id: string, since: number): Promise<string | null>;
        supports(file: string): Promise<B>;
        readOnly?(): string[];
    };
    runs: {
        recovered(root: string): Promise<void>;
        running(file: string): Promise<T>;
        others(running: T, id: string): {
            open: A | null;
        };
        folderFor(root: string, id: string): string | null;
    };
    closed: Record<'missing' | 'refused' | 'elsewhere' | 'failed', number>;
    checkFolder(project: string): FolderCheck;
    log(line: string): void;
    repair?(session: string): Refusal | undefined;
    prepare?: boolean;
    readsOnly(root: string, id: string | null): boolean;
    readOnlyIds: ReadonlySet<string>;
    missingMode: string;
}): Promise<Refusal | {
    file: string;
    settled: string | null;
    able: B;
    prepare: boolean;
    where: Extract<RunFolder, {
        ok: true;
    }>;
    copyOf: A | null;
    unchecked: "too-old" | "failed" | null;
}>;
