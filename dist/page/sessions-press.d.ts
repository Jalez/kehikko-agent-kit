import type { PressAnswer } from 'kehikot-module-protocol/client';
import { type FooterContext, type FooterState } from './footer.js';
/**
 * What an agent module's Sessions page answers a press on its header and its footer: whether it is taken,
 * and what is done. The same in every agent module; what the page holds and can do is handed in, and the
 * answer is the page's (`true`, or the sentence a refusal says). Moved as it is from every module's
 * `Sessions` (`src/app.tsx`), so that what is answered is what is tested.
 */
/** What a press on the footer reaches: what the footer declared, and what the page does. */
export interface FooterPress<C extends FooterContext = FooterContext> {
    /** The footer as declared, which a press is judged against. */
    state: FooterState<C>;
    /** A view is on screen. */
    view: boolean;
    /** Why Compact and Clear wait, or null when they may be pressed. */
    ready: string | null;
    /** The session on screen is working: a restart waits. */
    working: boolean;
    /** The session on screen can be restarted (it has a session, and the server restarts). */
    canRestart: boolean;
    /** The host wrote the clipboard (`yes`), or could not. */
    copied(how: 'yes' | 'failed'): void;
    dismissDisconnected(): void;
    /** Type Compact or Clear into the session on screen: false when its connection is not open. */
    command(which: 'compact' | 'clear'): boolean;
    /** Say what the last press came to, in the footer, for a while. */
    said(text: string): void;
    /** What a Compact sent says: the program is compacting it. */
    compactSent: string;
    restartMoved(): void;
    /** Dismiss the line about the renamed folder: false when there is none. */
    dismissMoved(): boolean;
    restartFolders(): void;
    restartDoors(): void;
    resume(): void;
    startNew(): void;
    tryAgain(): void;
    showLog(on: boolean): void;
}
/** The page's answer to a press on its footer (protocol 2.38.0). */
export declare function footerPress<C extends FooterContext>(item: string, value: string | boolean | undefined, carried: string | undefined, at: FooterPress<C>): PressAnswer;
/** The ids of the header's items a press is answered for (the module's, from its `conversations.ts`). */
export interface HeaderIds {
    /** The View menu, and its values for a new conversation, disconnecting, and none connected. */
    view: string;
    fresh: string;
    disconnect: string;
    notConnected: string;
    /** "What this conversation was told". */
    told: string;
    /** Make the conversation on screen this place's own. */
    makeOwn: string;
}
/** A switch of the project's settings in the header (Resume conversations cut off by a restart, …). */
export interface HeaderToggle {
    id: string;
    /** What a press without a yes or no is told. */
    ask: string;
}
/** What a press on the header reaches: the conversation on screen, this kehikko's, and what the page does. */
export interface HeaderPress {
    ids: HeaderIds;
    /** The conversation on screen, or null for a new one or none. */
    session: string | null;
    closed?: boolean;
    /** This kehikko's conversations, as the View menu lists them. */
    rows: readonly {
        id: string;
    }[];
    /** A place is open, with a view on screen: what disconnecting needs. */
    placed: boolean;
    /** The page has a place (`at`), for telling and making its own. */
    at: boolean;
    /** The project's switches, and whether the server takes a change to them. */
    toggles: readonly HeaderToggle[];
    canSet: boolean;
    canTell: boolean;
    canAssign: boolean;
    open(session: string): void;
    openNew(): void;
    /** Take the conversation on screen off this kehikko's record, then off the screen. */
    disconnect(): void;
    set(id: string, on: boolean): void;
    tell(session: string): void;
    makeOwn(session: string): void;
}
/** The page's answer to a press on its header. */
export declare function headerPress(item: string, value: string | boolean | undefined, at: HeaderPress): PressAnswer;
