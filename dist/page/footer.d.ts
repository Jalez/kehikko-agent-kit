/**
 * The footer the host draws for an agent module (its declared footer, protocol 2.38.0): the same things the
 * module's own bottom rows say — the context meter, the model, Compact and Clear, and the one-line
 * notes along the bottom (folder renamed, the kehikko's modules changed, the session ended, the install
 * did not finish) — as items, from the same state.
 *
 * Declared only when the host says it draws a footer (`drawsFooter === true`); with any other host
 * the page draws its own rows exactly as before. The module owns every bit of state: the host draws the
 * latest list and reports a press, and the page declares the footer again after it. Pure, so that what
 * is declared is what is tested.
 *
 * The same in every agent module; what differs is handed in as `FooterWords`: the program's name in its
 * sentences, what its Compact and Clear do, the command that connects a conversation, its marks, and how
 * it says a context.
 */
/**
 * The protocol's limits the footer is cut to (`LIMITS`): page code imports only the protocol's client, which
 * does not carry them, so they are said here, and a test holds them equal to the protocol's.
 */
export declare const FOOTER_LIMITS: {
    readonly FOOTER_TEXT: 120;
    readonly FOOTER_METER_TEXT: 24;
    readonly FOOTER_TOOLTIP: 240;
    readonly REASON: 400;
};
/** How much a text or a meter asks to be noticed (the protocol's `FooterLevel`). */
export type FooterLevel = 'normal' | 'warn' | 'critical';
/**
 * The footer items this footer declares, as the protocol's `FooterItemInput` reads them: each is one of
 * those, and a test holds it so. Said here for the reason `FOOTER_LIMITS` is.
 */
export type FooterItemInput = {
    kind: 'text';
    id: string;
    text: string;
    level?: FooterLevel;
    align?: 'start' | 'end';
    optional?: boolean;
    tooltip?: string;
} | {
    kind: 'meter';
    id: string;
    label: string;
    value: number;
    level?: FooterLevel;
    text?: string;
    align?: 'start' | 'end';
    optional?: boolean;
    tooltip?: string;
} | {
    kind: 'run';
    id: string;
    label: string;
    icon?: 'refresh' | 'x' | 'play';
    align?: 'start' | 'end';
    optional?: boolean;
    tooltip?: string;
    confirm?: boolean;
    disabled?: string | null;
    copy?: {
        plain: string;
    };
} | {
    kind: 'toggle';
    id: string;
    label: string;
    checked: boolean;
    actsOn?: string;
    align?: 'start' | 'end';
    optional?: boolean;
    tooltip?: string;
};
/** The ids of what can be pressed in the footer. */
export declare const FOOT: {
    readonly COMPACT: "compact";
    readonly CLEAR: "clear";
    readonly RESTART_MOVED: "restart-moved";
    readonly DISMISS_MOVED: "dismiss-moved";
    readonly RESTART_DOORS: "restart-doors";
    readonly RESTART_FOLDERS: "restart-folders";
    readonly RESUME: "resume";
    readonly START_NEW: "start-new";
    readonly TRY_AGAIN: "try-again";
    readonly COPY_HERE: "copy-here";
    readonly DISMISS_DISCONNECTED: "dismiss-disconnected";
    readonly INSTALL_LOG: "install-log";
};
/** How long a sentence about the last press stays in the footer. */
export declare const SAID_MS = 6000;
/** Why a restart waits, said on the button. */
export declare const WORKING = "It is working. Restart it when it is idle.";
/** What a conversation is doing, as every agent module says it (the module's `State`). */
export type SessionState = 'working' | 'needs-you' | 'finished';
/** A session's context, as far as the footer reads it (the module's `Context`). */
export interface FooterContext {
    /** The tokens in the window now, or null when nothing has been sent yet. */
    tokens: number | null;
    /** The window; 0 when it is not known. */
    window: number;
    percent: number | null;
    compactAt: number;
    soon: boolean;
    model?: {
        name: string;
    } | null;
    cost?: {
        usd: number;
        live: boolean;
    } | null;
    compacted?: {
        times: number;
    } | null;
    /** A compaction is the last thing read: the figure is the one counted for what it compacted to. */
    afterCompact?: boolean;
}
/** What the module's footer says in its own words. */
export interface FooterWords<C extends FooterContext = FooterContext> {
    /** The program, in "… counts the window from its first request". */
    program: string;
    /** The program, in "… still uses the old path". */
    runs: string;
    /** Compact's tooltip: what the program's own /compact does. */
    compactMeans: string;
    /** Clear's tooltip: what the program's own /clear does. */
    clearMeans: string;
    /** What is typed into a conversation to connect it (`/kehikot-here`). */
    hereCommand: string;
    /** The bar while nothing is connected, word for word. */
    noneConnected: string;
    /** The bar while the new conversation the module started here is on screen, word for word. */
    startedHere: string;
    /** The mark each state is drawn with (the module's `MARKS`). */
    marks: Record<SessionState, {
        glyph: string;
    }>;
    /** How the module says a context: its tooltip (`title`), its share (`percent`), and its warning, if any. */
    contextWords(context: C): {
        title: string;
        percent: string;
        warning: string | null;
    };
    /** The meter's words when it warns; absent, the context's own `warning`. */
    meterWarning?: (context: C) => string | null;
    tokensSaid(tokens: number): string;
    costSaid(usd: number): string;
}
/** What the footer is drawn from: the state the page's own rows are drawn from. */
export interface FooterState<C extends FooterContext = FooterContext> {
    /** The conversation on screen: what it is doing, what it is called, and what it is besides this module's own (a background one, a copy). */
    session?: {
        state: SessionState | null;
        label: string;
        how: {
            word: string;
            means: string;
        } | null;
    } | null;
    /**
     * No conversation is connected to this kehikko. `copy`: the host writes the clipboard inside the
     * person's click (protocol 2.40.0), so Copy is a footer run; `copied`: what the last one came to;
     * `started` when what is on screen is the new conversation this module started here.
     */
    unconnected?: {
        copy: boolean;
        copied: 'yes' | 'failed' | null;
        started?: boolean;
    } | null;
    /** A conversation was just disconnected from this kehikko: the sentence saying so, until dismissed. */
    disconnected?: string | null;
    /** The session on screen is live, and its line is shown: the meters and Compact and Clear. */
    line: {
        context: C | null;
        /** Null when Compact and Clear can be pressed, else why not. */
        ready: string | null;
        /** What the last press came to, or the server's answer when it did not type it. */
        said: string | null;
        /** The module's own items after the model, before Compact (a subscription allowance). */
        extra?: FooterItemInput[];
    } | null;
    /** The project's folder was renamed while the session ran. */
    moved: {
        to: string;
        notMoved: string | null;
        working: boolean;
        canRestart: boolean;
    } | null;
    /** The kehikko's modules changed while the session ran; `moved`, doors at an old address (protocol 2.95.0). */
    doors: {
        added: string[];
        removed: string[];
        moved?: string[];
        working: boolean;
    } | null;
    /** The project's other folders changed while the session ran: they apply when it restarts. */
    folders?: {
        working: boolean;
    } | null;
    /** The session on screen has ended, and why; `fresh` when it cannot be resumed and a new conversation is what is offered. */
    ended: {
        why: string;
        fresh?: boolean;
    } | null;
    /** The install did not finish: why, and whether its log is on screen. */
    installFailed: {
        failed: string;
        log: boolean;
    } | null;
}
/** One line of text, cut to fit with an ellipsis. */
export declare function clip(text: string, most: number): string;
/** How worried the context meter is: amber from where the module says "soon", red from where it compacts. */
export declare function contextLevel(context: FooterContext): FooterLevel;
/** What the conversation on screen is doing, as the footer says it: the menu's mark and a word. */
export declare const STATE_WORDS: Record<SessionState, string>;
/**
 * The line offering a restart for a session's doors: modules added to or gone from the kehikko, and
 * doors whose connection moved (protocol 2.95.0) — its process holds an address that is not where
 * the host's door is now, and a program reconnects only to what it read when it started.
 */
export declare function doorsWords(added: readonly string[], removed: readonly string[], moved?: readonly string[]): string;
/**
 * The conversation on screen, as one text: what it is doing, what it is called, and what it is
 * besides this module's own. The first thing a person glances at, so it leads the row.
 */
export declare function sessionItem(session: NonNullable<FooterState['session']>, marks: FooterWords['marks']): FooterItemInput;
/** The footer's items for a state, in the module's words; `[]` when there is nothing to show. */
export declare function footerItems<C extends FooterContext>(state: FooterState<C>, words: FooterWords<C>): FooterItemInput[];
export declare function sessionFooter<C extends FooterContext>(words: FooterWords<C>): {
    footerWords: FooterWords<C>;
    sessionItem: (session: NonNullable<FooterState<C>["session"]>) => FooterItemInput;
    footerItems: (state: FooterState<C>) => FooterItemInput[];
};
/** The common command descriptions for programs using /compact and /clear. */
export declare function commandWords(program: string): {
    COMPACT_MEANS: string;
    CLEAR_MEANS: string;
};
/** Keep exceptional recovery notices and transient feedback below the chat. */
export declare function chatControls(items: FooterItemInput[]): {
    header: {
        kind: "run";
        id: "compact" | "clear" | "copy-here";
        label: string;
        disabled: string | null | undefined;
        confirm: boolean | undefined;
        copy: {
            plain: string;
        } | undefined;
    }[];
    footer: FooterItemInput[];
};
export declare function isChatCommand(id: string): id is "compact" | "clear" | "copy-here";
