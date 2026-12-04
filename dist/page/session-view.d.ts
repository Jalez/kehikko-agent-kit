/**
 * The `agent.tasks` view (protocol 2.121.0, docs/services.md "The view"): one conversation alone, at the
 * module's `view` with the conversation's own id where `{session}` is. The host frames it in its Map's side
 * panel and in a task's dialog, greets it, and after Go to it sends its `opened` message with `go`.
 *
 * What is the same in every agent module, here once:
 *
 *  - `sessionOf(search)`: which conversation an address asks to show. ANY conversation the module keeps,
 *    by its own id — not only one a task started — so nothing about what an id looks like is assumed here;
 *    a module that knows its program's spelling passes it in (`valid`).
 *  - `onOpenedLand(host, landOn)`: when the host asked (`go`), wait until the conversation is on screen,
 *    land on it (the kit's `landOn`, through the module's view) and say where, once. Not on screen in
 *    time is `none`, said in words. Nothing is ever typed; the key that pressed Go is held back
 *    (`releaseGate`, passed in as `gate`).
 *
 * Page code, no program in it: what differs between programs is passed in.
 */
import type { HostEvents } from 'kehikot-module-protocol/client';
import type { Landed } from './land-on.js';
/** The most characters of a conversation id read from an address; a longer one is no conversation. */
export declare const SESSION_MOST = 256;
/**
 * The conversation an address asks to show alone (`?session=<id>`, decoded), or null for the module's
 * usual page. Null too for an empty or over-long id, one with a control character in it, or one the
 * module's own `valid` refuses. The id is otherwise taken as written: the module looks it up among the
 * conversations it keeps, and says so when it keeps none by that id.
 */
export declare function sessionOf(search: string | URLSearchParams, valid?: (id: string) => boolean): string | null;
/** What the host hands a page's `onOpened` (protocol 2.120.0): the item, whether it asked (`go`), and `land`. */
export type OpenedByHost = Parameters<NonNullable<HostEvents['onOpened']>>[0];
/** How long landing waits for the conversation to be on screen before it says it could not open it, in ms. */
export declare const LAND_WITHIN_MS = 4000;
/** How often it looks while it waits, in ms. */
export declare const LAND_EVERY_MS = 250;
/** What is said when the conversation did not come on screen in time. */
export declare const NOT_OPENED = "The conversation could not be opened here: it may be another place\u2019s, or no longer this module\u2019s.";
/** The clock landing waits by: the page's own timers, unless a test passes its own. */
export interface LandClock {
    now(): number;
    every(run: () => void, ms: number): () => void;
}
export interface LandOptions {
    /** Armed the moment the host asked, so a held key's repeats are not typed (`releaseGate` of `page/land-on`). */
    gate?: {
        arm(): void;
    };
    /** What to say when the conversation did not come on screen in time; `NOT_OPENED` when not given. */
    notOpened?: string;
    within?: number;
    every?: number;
    clock?: LandClock;
}
/**
 * Answer the host’s `opened` message: when it asked (`go`), look at once and then every `every` ms with
 * `landOn` — the module's view landing on the question (the kit's `landOn` over its terminal), or null
 * while the conversation is not on screen yet — and say the first landing with `host.land`, once. Past
 * `within` with nothing landed it is `none`, with `notOpened`. A `landOn` that throws is "not yet".
 *
 * Without `go` nothing is answered and nothing is armed. Returns a stop: call it when the page leaves, or
 * before answering a newer `opened`; a stopped landing says nothing.
 */
export declare function onOpenedLand(host: OpenedByHost, landOn: () => Landed | null, options?: LandOptions): () => void;
