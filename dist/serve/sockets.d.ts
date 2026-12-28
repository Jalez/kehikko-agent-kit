import type { Viewer } from '../run/pty.js';
/**
 * A module's session socket on its own HTTP server: one path answered on the server's upgrade event, every
 * other upgrade (the dev server's own reload socket) left alone. `noServer`, because the port is the dev
 * server's and a module is one origin: a second listener would make the module's own socket cross-origin to
 * its own page. What is the module's is passed in: its name in the log, the path, the gate an upgrade passes
 * (origin and host), and what holds a socket once it is open.
 */
/** A request as far as an upgrade reads it. */
export interface UpgradeRequest {
    url?: string;
    headers: {
        origin?: string;
        host?: string;
    };
}
/** The connection an upgrade arrives on, as far as a refusal writes to it. */
export interface UpgradeSocket {
    write(data: string): unknown;
    destroy(): unknown;
}
/** The least a server has to be for this to attach to it (a dev server's may be HTTP/2, which is not `http.Server`). */
export interface Upgradable {
    on(event: 'upgrade', listener: (request: UpgradeRequest, socket: UpgradeSocket, head: Uint8Array) => void): unknown;
}
/** An open socket, as what holds it uses it. */
export interface HeldSocket {
    open(): boolean;
    sendBytes(data: Uint8Array): void;
    sendText(text: string): void;
    close(code?: number, reason?: string): void;
    terminate(): void;
}
/** What holds an open socket: told each text frame, and when it is gone. */
export interface Holder {
    heard(text: string): void;
    gone(): void;
}
export interface SocketOptions {
    /** The module's name, at the start of its log lines. */
    name: string;
    /** The path the socket answers on. */
    path: string;
    /** Whether an upgrade may open the socket; why not, for the log only. */
    gate(request: {
        origin?: string;
        host?: string;
    }, port: number): {
        ok: true;
    } | {
        ok: false;
        why: string;
    };
    /** Hold a socket once it is open. */
    hold(socket: HeldSocket): Holder;
}
/** Attach the socket to a server's upgrade event, on the port it really bound. */
export declare function serveSockets(server: Upgradable, port: number, log: (line: string) => void, options: SocketOptions): void;
export interface SocketRuns<R extends object, O extends object> {
    name: string;
    opening(text: string): O | string;
    open(said: O, viewer: Viewer): Promise<R | {
        code: number;
        why: string;
    }>;
    detach(run: R, viewer: Viewer): void;
    type(run: R, data: string): void;
    look(run: R, viewer: Viewer, visible: boolean): void;
    command(run: R, command: 'compact' | 'clear'): true | string;
    resize(run: R, cols: number, rows: number): void;
}
/** The adapter checks tickets and chooses installation or launch. */
export declare function hold<R extends object, O extends object>(ws: HeldSocket, runs: SocketRuns<R, O>, log: (line: string) => void): Holder;
import type { RunSockets } from 'kehikot-module-protocol/run';
type SocketLog = (line: string) => void;
/** Both servers resolve the process's runs at startup. Each connection keeps its
 * own admission state and uses the module's opening callback. */
export declare function sessionServers<R extends object, O extends object, T extends Pick<SocketRuns<R, O>, 'detach' | 'type' | 'look' | 'command' | 'resize'> & {
    port: () => number | null;
}>(name: string, path: string, gate: SocketOptions['gate'], runsFor: (log: SocketLog) => T, opening: SocketRuns<R, O>['opening'], open: (runs: T, said: O, viewer: Viewer) => ReturnType<SocketRuns<R, O>['open']>): {
    serveSessions(server: Upgradable, port: number, log: SocketLog): void;
    sessionSockets(port: () => number, log: SocketLog): {
        sockets: RunSockets<{
            held: Holder | null;
        }>;
        listening: (port: number) => void;
    };
};
export {};
