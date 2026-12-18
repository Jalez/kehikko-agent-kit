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
