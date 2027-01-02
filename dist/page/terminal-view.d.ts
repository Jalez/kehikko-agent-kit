import { type MutableRefObject } from 'react';
import { type Covered, type FindCount } from 'kehikot-module-protocol/client';
export { findSlot } from 'kehikot-module-protocol/client/find';
import { type FindSlot } from 'kehikot-module-protocol/client/find';
import { type Landed } from './land-on.js';
import type { Kehikko } from './place.js';
/**
 * The page's one gate for keys after Go to it (protocol 2.120.0, `releaseGate`): armed the moment the
 * Inbox's item is opened — before any view takes the keyboard — so a held Enter that pressed Go repeats
 * into no session, whichever view comes on screen. Let go of a key and it opens again.
 */
export declare const keyGate: {
    arm(): void;
    pass(event: import("./land-on.js").KeyLike): boolean;
    armed(): boolean;
};
/**
 * How long a view waits before it opens its socket again after the connection was lost — closed with no
 * reason of the server's (a code under 4000: the front dropped it, the module or the host restarted, the
 * machine slept). Doubled on each attempt that fails, up to `RECONNECT_MAX_MS`.
 */
export declare const RECONNECT_FIRST_MS = 250;
export declare const RECONNECT_MAX_MS = 5000;
/** What the view says over its screen while it attaches again: never a live-looking screen that takes keys and says nothing. */
export declare const RECONNECTING = "Connection lost \u2014 reconnecting\u2026 what you type is sent when it is back.";
/** How long after an answer is pasted its Enter is sent: as long as the server waits after Compact (`ENTER_AFTER`). */
export declare const ENTER_AFTER_MS = 250;
export type Standing = {
    at: 'opening';
} | {
    at: 'live';
}
/** `code` is the server's reason as a number (see `CLOSED` in live.ts); 0 when the socket simply went. */
 | {
    at: 'closed';
    code: number;
    why: string;
};
/**
 * The page's own word in what the view hands on: `typed` is said here, the first time a PERSON types into
 * this view. What the emulator answers the program by itself comes out of the same event and is not that
 * (see `input.ts`): it is sent on, and says nothing about the view. Everything else in a module's `Said`
 * is its server's word, handed on as it came.
 */
export interface SaidTyped {
    typed?: boolean;
}
/**
 * What this view asks the server to put it on. The session and the place are fixed for the life of
 * the view; the project's folder is the one it is in when the view connects, which after a rename is
 * the new one (the same `projectId`).
 */
export type Target = {
    what: 'install';
} | {
    what: 'session';
    projectPath: string;
    /** The project's permanent id, when the host sent one. */
    projectId?: string;
    place: {
        epic: string | null;
        parts: string[];
        kehikko: Kehikko | null;
        kehikkoName: string;
        kehikkoId?: number;
        partNames?: Record<string, string>;
        space?: {
            id: string;
            name?: string;
        }[];
    };
    /** Null is a new session. */
    session: string | null;
    /** The person chose to open a copy of a session another process has open. Said in the opening frame, as a word. */
    copy?: boolean;
    exact?: true;
}
/**
 * One conversation the server already runs, by its id alone: attached to, never started, and filed nowhere
 * (`agent.tasks`' view, where a server answers `watch` in its opening frame). A module whose task view opens
 * the conversation at its place instead never asks for this.
 */
 | {
    what: 'watch';
    session: string;
};
export interface TerminalViewProps<S extends SaidTyped = SaidTyped, C extends string = string> {
    /**
     * Where the view puts what lands on a question after Go to it in Kehikot's Inbox (protocol 2.120.0,
     * `kehikot-agent-kit/page/land-on`): the screen left on the question, or said why not, and a held key
     * kept out of the session. Given only to the view on screen. Null when nothing is attached yet. Never types.
     */
    lander?: MutableRefObject<((question: string | null, live: boolean) => Landed | null) | null>;
    /**
     * Said once, when the first of the program's bytes are drawn in the emulator or the socket ends
     * (protocol 2.70.0): the page's `ready()`, so the host's cover comes off over a drawn screen.
     */
    onDrawn?: () => void;
    /**
     * Where the view puts its search of the screen and the scrollback, for the host's find bar
     * (protocol 2.69.0, `xtermFind`). Given only to the view on screen.
     */
    finder?: FindSlot;
    /** The count again, when new output changed it under an open search. */
    onFound?: (count: FindCount) => void;
    theme: 'light' | 'dark';
    target: Target;
    /**
     * Open the session even while this view is hidden, at the emulator's own size, and fit it when it
     * is shown. Said for the view under the tile (protocol 2.58.0): a box too small for a terminal still
     * holds the place's session, so the tile has a real one to show — a new conversation is started,
     * and filed under the place by itself once its person speaks to it — instead of nothing until the
     * container is made larger.
     */
    background?: boolean;
    /**
     * Where the view puts what sends Compact or Clear over its socket — the one the person's keys go
     * through — for the line under it. Given only to the view on screen. False when the socket is not open.
     */
    commands?: MutableRefObject<((which: C) => boolean) | null>;
    /**
     * Where the view puts what types a person's answer into the session (the tile's Answer, protocol
     * 2.58.0): pasted as the emulator pastes, then Enter a moment later, on the socket the person's keys
     * go through. Given only to the view on screen. False when the socket is not open.
     */
    typer?: MutableRefObject<((text: string, current?: () => boolean, finish?: (sent: boolean) => void) => boolean) | null>;
    /**
     * Whether this is the view on screen. The others are hidden by the parent and keep following — their
     * socket stays open, and what the program prints is held, not drawn (`kehikot-agent-kit/page/held-output`),
     * until they are shown.
     */
    shown: boolean;
    /**
     * Whether the host has this page on screen (`useHost().visible`, protocol 2.45.0). The host hides a page
     * on a kehikko the person left, or in a folded container, with opacity, which nothing inside the frame can
     * see. Off, the view holds what the program prints and paints nothing, and catches up when it is on
     * again. A view's `watched` says it too; this is for a view that is not filed as watched (a task's view).
     * Default true: an older host never says.
     */
    onScreen?: boolean;
    /**
     * Whether this is the view of the place the canvas is on — which it still
     * is while a list is drawn over it. The server is told, because a view
     * mounted behind another keeps its socket and is not somebody looking: a
     * session nobody is looking at, waiting at its prompt, is put away after a
     * long while and resumed when its place is opened (`QUIET_REST` in live.ts).
     */
    watched?: boolean;
    onStanding?: (standing: Standing) => void;
    /**
     * How much of this page the host's revealed header and footer cover now (`useHost().covered`,
     * protocol 2.42.0; the module says `reveal: 'over'`). The emulator is MOVED so its last line stays
     * above them, never refitted: a refit is a SIGWINCH and a full redraw, twice per hover. See
     * `kehikot-agent-kit/page/keep-last`. Nothing covered (an older host, focus mode off) moves nothing.
     */
    covered?: Covered;
    /** The server's own word: which session this turned out to be, and what it is called. */
    onSaid?: (said: S) => void;
}
export declare function TerminalView<S extends SaidTyped = SaidTyped, C extends string = string>({ theme, target, shown, watched, onScreen, onStanding, covered, onSaid, commands, typer, lander, finder, onFound, background, onDrawn, }: TerminalViewProps<S, C>): import("react").DetailedReactHTMLElement<{
    className: string;
}, HTMLElement>;
export interface SessionMessage<State, Elsewhere, Command, Context, Limits = never> {
    session?: string | null;
    label?: string;
    opened?: string;
    /** Whether the program has a record of the session yet. */
    exists?: boolean;
    typed?: boolean;
    /** What the session's program says it is doing, when it has said; null takes back what was said. */
    state?: State | null;
    since?: number;
    /**
     * The session is open in another process that cannot be attached to, and
     * nothing was started: who has it. Said just before the socket is closed.
     */
    elsewhere?: Elsewhere;
    /** This is a view of a session the program runs in the background: the process that holds it. */
    background?: Elsewhere;
    /** This is a copy, opened on purpose beside another process that has the conversation: that process. */
    copyOf?: Elsewhere;
    /** The session was resumed without the program having been asked whether it runs elsewhere, and why. */
    unchecked?: 'too-old' | 'failed';
    /** Why folders on the project's list were not given to the session when it was started, a sentence each. */
    leftOut?: string[];
    /**
     * The project's folder was renamed while the session ran: where it is now, or null when the
     * program runs in its project's folder. Said on opening and when the server follows a rename.
     */
    moved?: string | null;
    /** The folder the program was started in, and still has as its project root. */
    cwd?: string;
    /**
     * The project's "Other folders sessions may work in" are not the ones the session was started
     * with (`changed`), or are again (`same`): they apply when it restarts. Said on opening and on a save.
     */
    folders?: 'changed' | 'same';
    /** The session's context (meter.ts), and why Compact and Clear cannot be pressed now — null when they can. */
    meter?: {
        session: string;
        context: Context | null;
        ready: string | null;
        limits?: Limits | null;
    };
    /** The server's answer to Compact or Clear: typed, or why not. */
    commanded?: {
        which: Command;
        ok: boolean;
        why?: string;
    };
}
/** A task lookup can lack the optional project identity and kehikko name. */
export declare function taskTarget(at: {
    projectPath: string;
    projectId?: string | null;
    place: {
        epic: string | null;
        parts: string[];
        kehikko: Kehikko | null;
        kehikkoName?: string | null;
    };
}, session: string): Target;
