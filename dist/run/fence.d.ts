/**
 * The fence in front of a module's session socket, as pure functions: who may open a session, and a close
 * reason short enough to be said. The same in every agent module; moved here from each module's `live.ts`.
 */
export interface Fenced {
    ok: boolean;
    why: string;
}
/** Is this handshake from this module's own page? `Origin` and `Host`, both, against the port actually bound. */
export declare function fenced(headers: {
    origin?: string;
    host?: string;
}, port: number): Fenced;
/** A close reason short enough that closing does not throw: the protocol caps one at 123 BYTES. */
export declare function sayable(reason: string, limit?: number): string;
