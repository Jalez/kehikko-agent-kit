import { type ToolReporter } from 'kehikot-module-protocol/serve';
import type { DoorsAsked, HostPlace, SessionDoor } from '../serve/host-place.js';
import type { FindProviders } from '../serve/work-queue.js';
import type { TurnRecorder } from '../record/turns.js';
import type { Screen, Spawn } from './pty.js';
import type { ActivityRow } from './rows.js';
import type { Notice } from './live.js';
import type { Stated } from './watch.js';
import { type NamedPlace } from './place.js';
export declare const CLOSED: {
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
export type Opening<Task = {}> = {
    what: 'install';
    cols: number;
    rows: number;
} | ({
    what: 'session';
    projectPath: string;
    projectId?: string | null;
    place: NamedPlace;
    session: string | null;
    copy?: true;
    exact?: true;
    unwatched?: true;
    folder?: string;
    cols: number;
    rows: number;
} & Task);
/** Trusted fields supplied by task launchers only, never taken from an opening frame. */
export type TaskFields<Key extends string> = Partial<Record<Key, string>> & {
    prepare?: true;
    task?: true;
    placeless?: true;
};
export interface TaskWatch {
    watch: string;
    watchSession: string | null;
}
export type WatchOpening = {
    what: 'watch';
    handle: string;
    unwatched?: true;
    cols: number;
    rows: number;
};
interface Identity {
    isId(id: string): boolean;
}
export declare function opening(raw: unknown, ticket: string, program: Identity): Opening | string;
export declare function opening(raw: unknown, ticket: string, program: Identity, watch: true): Opening | WatchOpening | string;
export interface Showing {
    projectPath: string;
    key: string;
    place: NamedPlace;
    onScreen: boolean;
    since: number;
}
export interface Follower<Context> {
    notices: boolean;
    project?: string | null;
    state(stated: Stated): void;
    notice(notice: Notice): void;
    activity?(rows: ActivityRow[]): void;
    sessions?(project: string, assigned?: {
        key: string;
        session: string;
    }): void;
    context?(said: Metered<Context>): void;
}
export interface Metered<Context> {
    session: string;
    context: Context | null;
}
export interface SessionsChanged {
    project: string;
    key?: string;
    session?: string;
}
export interface RunsOptions<Program, Posting> {
    spawn: Spawn;
    screen: (cols: number, rows: number) => Screen | Promise<Screen>;
    program?: Program;
    grace?: number;
    quiet?: number;
    stale?: number;
    heldWait?: number;
    port?: () => number | null;
    every?: number | null;
    watchEvery?: number | null;
    meterEvery?: number | null;
    now?: () => number;
    log?: (line: string) => void;
    doors?: (asked: DoorsAsked) => Promise<SessionDoor[] | null>;
    posting?: Posting;
    place?: (asked: DoorsAsked) => Promise<HostPlace | null>;
    fetch?: typeof fetch;
    configBase?: string;
    host?: string | null;
    tools?: ToolReporter;
    services?: FindProviders;
    recorder?: TurnRecorder | null;
}
/** One token cache per module. Refreshing a token also moves it to the back. */
export declare function placementCache(): {
    placedKeys: Map<string, string>;
    rememberPlaced: (token: string, projectPath: string) => void;
};
export declare function onlyEntry<P extends {
    places: Record<string, unknown>;
}>(places: P, id: string, homeOf: (places: P, id: string) => string | null | undefined, attachedIds: (places: P, key: string) => readonly string[]): P['places'][string] | null;
export declare function uncheckedLine(name: string, why: 'too-old' | 'failed', method?: string): string;
export declare function singlePlace<P extends {
    places: Record<string, unknown>;
}>(home: Parameters<typeof onlyEntry<P>>[2], attached: Parameters<typeof onlyEntry<P>>[3]): (places: P, id: string) => P["places"][string] | null;
/** Give each activity reader its own bounded placement history. */
export declare function placedActivity<P extends object, A>(activity: (port: P & {
    placedKeys: Map<string, string>;
}) => A, port: P): {
    placedKeys: Map<string, string>;
    rememberPlaced: (token: string, projectPath: string) => void;
} & A;
export {};
