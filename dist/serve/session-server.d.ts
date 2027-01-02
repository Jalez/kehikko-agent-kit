import { type MessageReadResult, type TurnEnd } from 'kehikot-module-protocol';
import { type DeliveryRuns } from './delivery.js';
import { type SocketRuns } from './sockets.js';
import { type Opening, type WatchOpening } from '../run/opening.js';
import { type Viewer, type Screen, type Spawn } from '../run/pty.js';
import type { Refusal } from '../run/project.js';
import { askHost, type KnownProjectsOptions, type KnownProjects } from 'kehikot-module-protocol/serve';
import { stepRecorder } from '../record/turns.js';
import { processRuns } from '../run/session.js';
import type { FindProviders } from './work-queue.js';
export declare function noticeAsks(end: TurnEnd): string;
export declare const SOCKET = "/session";
export declare const TERM = "xterm-256color";
export declare const SCROLLBACK = 5000;
export declare const REMIND_EVERY = 5000;
export declare const ASLEEP_FOR: number;
export declare const CUTOFF_TAIL: number;
export declare const RESUME_SETTING = "Resume conversations cut off by a restart";
interface Emulator {
    loadAddon(addon: {
        activate(terminal: never): void;
        dispose(): void;
    }): void;
    write(data: string, done?: () => void): void;
    resize(cols: number, rows: number): void;
    dispose(): void;
}
interface Serializer {
    serialize(): string;
    activate(terminal: never): void;
    dispose(): void;
}
type Library<T> = T & {
    default?: T;
};
/** Libraries are loaded by the module, so server startup never needs a terminal. */
export declare function screenOf(cols: number, rows: number, libraries: Promise<[
    Library<{
        Terminal: new (options: {
            cols: number;
            rows: number;
            scrollback: number;
            allowProposedApi: boolean;
        }) => Emulator;
    }>,
    Library<{
        SerializeAddon: new () => Serializer;
    }>
]>): Promise<Screen>;
type Log = (line: string) => void;
type ProjectRoot = (path: string) => {
    ok: true;
    value: string;
} | {
    ok: false;
};
export declare function projectWatcher(module: string, projectRoot: ProjectRoot): (runs: {
    know(path: string): void;
}, options?: Partial<Omit<KnownProjectsOptions, "know">>) => KnownProjects;
interface Server {
    endAll(): void;
    remindStalls(): number;
    delivery: unknown;
}
type Wiring<R extends Server> = Parameters<typeof processRuns<R>>[1];
export declare function sessionProcess<R extends Server>(key: symbol, module: string, log: Log, port: {
    Runs: new (options: {
        log: Log;
        spawn: Spawn;
        screen: (cols: number, rows: number) => Promise<Screen>;
        services: FindProviders;
        recorder: ReturnType<typeof stepRecorder>;
    }) => R;
    load: Wiring<R>['load'];
    headless(cols: number, rows: number): Promise<Screen>;
    askedProviders(module: string): FindProviders;
    deliveryOf(runs: R, log: Log): ReturnType<Wiring<R>['delivery']>;
    keptProjects(runs: R, options: {
        log: Log;
    }): {
        start(): void;
    };
    sweepKits(): number;
    afterProjects?(): void;
}): R;
export declare function serverFor<R extends Server>(module: string, port: Omit<Parameters<typeof sessionProcess<R>>[3], 'headless'> & {
    libraries: () => Parameters<typeof screenOf>[2];
}): {
    theRuns: (log?: Log) => R;
    headless: (cols: number, rows: number) => Promise<Screen>;
};
export declare const TELL_ENV: {
    readonly port: "KEHIKOT_TELL_PORT";
    readonly secret: "KEHIKOT_TELL_SECRET";
    readonly session: "KEHIKOT_TELL_SESSION";
};
export declare const quoted: (text: string) => string;
export declare function tellCommand(defaultScript: string): (event: string, script?: string) => string;
export interface UpgradeServer<Request, Socket, Head> {
    on(event: 'upgrade', listener: (request: Request, socket: Socket, head: Head) => void): unknown;
}
export declare function localServer<R extends object, O extends Opening | WatchOpening, T extends Server & Pick<SocketRuns<R, O>, 'detach' | 'type' | 'look' | 'command' | 'resize'> & {
    port: () => number | null;
    install(request: Extract<Opening, {
        what: 'install';
    }>, viewer: Viewer): Promise<R | Refusal>;
    open(request: Extract<Opening, {
        what: 'session';
    }>, viewer: Viewer): Promise<R | Refusal>;
    watchOne?(request: WatchOpening, viewer: Viewer): R | Refusal;
}>(module: string, opening: (raw: string) => O | string, port: Parameters<typeof serverFor<T>>[1]): {
    serveSessions(server: import("./sockets.js").Upgradable, port: number, log: (line: string) => void): void;
    sessionSockets(port: () => number, log: (line: string) => void): {
        sockets: import("kehikot-module-protocol/run").RunSockets<{
            held: import("./sockets.js").Holder | null;
        }>;
        listening: (port: number) => void;
    };
    theRuns: (log?: Log) => T;
    headless: (cols: number, rows: number) => Promise<Screen>;
};
export declare function localDelivery<R extends DeliveryRuns>(module: string): (runs: R, log?: Log, sessions?: () => import("kehikot-module-protocol/serve").DeliverySession[], ask?: typeof askHost) => import("kehikot-module-protocol/serve").MessageDelivery;
export declare function terminalLibraries(load: () => Promise<Awaited<Parameters<typeof screenOf>[2]>[0]>, serialize: () => Promise<Awaited<Parameters<typeof screenOf>[2]>[1]>): () => Promise<[{
    Terminal: new (options: {
        cols: number;
        rows: number;
        scrollback: number;
        allowProposedApi: boolean;
    }) => Emulator;
} & {
    default?: {
        Terminal: new (options: {
            cols: number;
            rows: number;
            scrollback: number;
            allowProposedApi: boolean;
        }) => Emulator;
    } | undefined;
}, {
    SerializeAddon: new () => Serializer;
} & {
    default?: {
        SerializeAddon: new () => Serializer;
    } | undefined;
}]>;
export declare function terminalServer<R extends object, O extends Opening | WatchOpening, T extends Server & DeliveryRuns & Pick<SocketRuns<R, O>, 'detach' | 'type' | 'look' | 'command' | 'resize'> & {
    know(path: string): void;
    port: () => number | null;
    install(request: Extract<Opening, {
        what: 'install';
    }>, viewer: Viewer): Promise<R | Refusal>;
    open(request: Extract<Opening, {
        what: 'session';
    }>, viewer: Viewer): Promise<R | Refusal>;
    watchOne?(request: WatchOpening, viewer: Viewer): R | Refusal;
    delivery: {
        tick(sessions?: readonly string[]): Promise<number>;
    } | null;
}>(module: string, opening: (raw: string) => O | string, root: ProjectRoot, port: Omit<Parameters<typeof localServer<R, O, T>>[2], 'deliveryOf' | 'keptProjects'>): {
    keptProjects: (runs: {
        know(path: string): void;
    }, options?: Partial<Omit<KnownProjectsOptions, "know">>) => KnownProjects;
    deliveryOf: (runs: T, log?: Log, sessions?: () => import("kehikot-module-protocol/serve").DeliverySession[], ask?: typeof askHost) => import("kehikot-module-protocol/serve").MessageDelivery;
    serveSessions(server: import("./sockets.js").Upgradable, port: number, log: (line: string) => void): void;
    sessionSockets(port: () => number, log: (line: string) => void): {
        sockets: import("kehikot-module-protocol/run").RunSockets<{
            held: import("./sockets.js").Holder | null;
        }>;
        listening: (port: number) => void;
    };
    theRuns: (log?: Log) => T;
    headless: (cols: number, rows: number) => Promise<Screen>;
};
/** Limit a question-only wake to a direct answer. Each module still owns its writer and acknowledgement policy. */
export declare function questionFilter(runs: Pick<DeliveryRuns, 'answersOnly' | 'wakes'>): (token: string, data: MessageReadResult) => MessageReadResult;
export {};
