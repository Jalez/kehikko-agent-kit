import type { RowControls } from './conversation-actions.js';
import type { Landed } from './land-on.js';
import { LAND_WITHIN_MS, NOT_OPENED } from './session-view.js';
/**
 * The conversations connected to the kehikko on screen, said in two places:
 * a bar on the page when there are none, and a View menu in the container's
 * header when there are.
 *
 * ## Connected
 *
 * A conversation is connected to a kehikko (strictly: to its place — the
 * epic, the picked parts and the kehikko) when the record lists it there
 * (`places.json`). Exactly two things put it there, and neither is a guess:
 *
 *  - the module's command (`HERE_COMMAND`), typed by the person in that conversation;
 *  - it is the conversation this container itself started (or moved on to,
 *    by the program's own commands in it) — written once the program has a record
 *    of it, which is when the person first says something in it.
 *
 * Nothing else connects one: no conversation of the project is offered or
 * picked here, and none started elsewhere is filed under a kehikko because
 * it happens to be running in the same folder.
 *
 * ## The bar
 *
 * With none connected the container still shows the program — a fresh
 * conversation in the project's folder, started by this module, at any size
 * (behind the tile too) — and one slim line above it. While that new one is
 * on screen the line says it becomes this kehikko's own once spoken to, and
 * that the command is for one started elsewhere (`STARTED_HERE`): nobody types
 * it for a conversation this module started. With nothing of this module's on
 * screen it says nothing is connected and how to connect one
 * (`NONE_CONNECTED`). Both carry the command to copy. It is not an Inbox item:
 * it is about this container, and is gone the moment the record lists one.
 *
 * ## The conversation chooser
 *
 * One `switch` in the header's View menu (the protocol’s header, 1.1.0), labelled with the
 * conversation on screen — "Conversation: Fix login bug" — because choosing which conversation the
 * container shows is a choice of what the module shows, not a jump. Its options (protocol 2.68.0,
 * an option's `group` and `detail`):
 *
 *  - under "This kehikko’s conversation", the place's own;
 *  - under "Other conversations here", every other conversation connected to this place, the most
 *    recently active first;
 *  - each with its title as the label and, as its second line, what it is doing in words (working,
 *    needs you, finished, idle), when it was last active, and "(running elsewhere)" when another
 *    process has it;
 *  - inline Edit and Delete on real rows, then New conversation when available.
 *
 * Nothing from another place is ever listed, and nothing that belongs to no place: a conversation
 * started elsewhere is connected by typing the command in it. A host before 2.68.0 draws the label
 * alone: the titles, without headings or second lines. Beside the chooser, in Run: "Make this the
 * kehikko’s own" (when the one on screen is connected and not the own) and "What this conversation
 * was told". There is no Go menu: nothing here is a jump. No agent may press any of these. The host
 * draws them and lays them out at every width.
 *
 * The same in every agent module: the module passes its words (`hereWords`, the program's name and its
 * command) and its own rows. Pure: what is passed in is all it reads.
 */
/** What a conversation is doing, as it said: working, waiting for its person, or done with its turn. */
export type ConversationState = 'working' | 'needs-you' | 'finished';
/** One conversation of the place, as far as this reads the module's row. */
export interface ConversationRow {
    id: string;
    customName?: string;
    label: string;
    lastActive: number | null;
    /** Whether this module is running it now. */
    running: boolean;
    state?: ConversationState;
    /** The program has no record of it on this computer. */
    missing?: true;
    /** Another process has it (the module's own description of which); only whether it is there is read. */
    elsewhere?: unknown;
    /** For one this module runs: a view of a background session, or a copy beside another process. */
    as?: 'background' | 'copy';
}
/** The place's list: its conversations, and its own (null for none, undefined when the server does not say). */
export interface ConversationListing {
    sessions: readonly ConversationRow[];
    own?: string | null;
}
/** A header item this file declares, in the protocol's header shape: a switch, a run or a toggle. */
export type HeaderItem = {
    kind: 'switch';
    id: string;
    label: string;
    icon: 'list';
    options: (RowControls & {
        id: string;
        label: string;
        group?: string;
        detail?: string;
    })[];
    value: string;
} | {
    kind: 'run';
    id: string;
    label: string;
    icon: 'check' | 'scroll-text';
} | {
    kind: 'toggle';
    id: string;
    label: string;
    icon: 'refresh';
    checked: boolean;
};
/** The module's words: what the program is called, and the command a person types in it to connect it here. */
export interface HereWords {
    HERE_COMMAND: string;
    /** The bar, word for word. */
    NONE_CONNECTED: string;
    /** The bar while the new conversation this module started for the place is on screen, word for word. */
    STARTED_HERE: string;
    /**
     * What the strip above the terminal says after a disconnect, in full: the protocol keeps a menu label
     * to 48 characters, so the sentence is here and the labels are short.
     */
    disconnectedLine(title: string): string;
}
/** The words for a program called `program` whose command is `command`, as a person reads them. */
export declare function hereWords(program: string, command: string): HereWords;
/** The chooser: the View menu's switch. Its id is the one the View switch always had. */
export declare const VIEW = "conversation";
/** A chooser option: start a new conversation here. */
export declare const NEW = "new-conversation";
/** A chooser option: take the conversation on screen off this kehikko's list. Not confirmed: it is kept, and can be connected again. */
export declare const DISCONNECT = "disconnect-conversation";
/** A Run: the conversation on screen becomes this kehikko's own. */
export declare const MAKE_OWN = "make-own";
/** The switch's value while what is on screen is a new conversation that is not connected yet. */
export declare const NOT_CONNECTED = "not-connected";
/** A Run for the one on screen: show what its hooks last told it (its place, the modules around it). */
export declare const TOLD = "told";
export declare const TOLD_LABEL = "What this conversation was told";
/**
 * The project's setting: wake a conversation a restart cut off mid-turn, and tell it so (the module's
 * `recover`). A toggle that says nothing about agents, so only a person can press it.
 */
export declare const RESUME = "resume-cut-off";
export declare const RESUME_LABEL = "Resume conversations cut off by a restart";
/** The setting's toggle, for the View menu; nothing while the setting is not known. */
export declare function resumeToggle(checked: boolean | null): HeaderItem[];
export declare const OWN_GROUP = "This kehikko\u2019s conversation";
export declare const OTHERS_GROUP = "Other conversations here";
export declare const NEW_LABEL = "New conversation";
export declare const DISCONNECT_LABEL = "Disconnect this conversation";
export declare const MAKE_OWN_LABEL = "Make this the kehikko\u2019s own";
/** What a conversation with no title yet is called. */
export declare const UNTITLED = "No prompt yet";
/** The conversations connected here that this computer can open: the own one first, then the most recently active. */
export declare function connected<R extends ConversationRow>(listing: {
    sessions: readonly R[];
    own?: string | null;
} | null): R[];
/** What a conversation is doing, in words: working, needs you, finished — or idle when it has not said. */
export declare function stateWord(state: ConversationState | null | undefined): string;
/** The chooser's label: the conversation on screen, by its title, cut to the protocol's 48 characters. */
export declare function chooserLabel(title: string): string;
/**
 * One conversation's second line: what it is doing, when it was last active, and "(running
 * elsewhere)" when another process has it.
 */
export declare function optionDetail(row: Pick<ConversationRow, 'state' | 'lastActive' | 'running' | 'elsewhere' | 'as'>, now: number): string;
/**
 * The header: the chooser over this place's conversations and, for the one on screen, the runs beside
 * it. Nothing at all while nothing is connected and a new conversation is on screen: the footer (or
 * the bar) says so.
 */
export declare function viewHeader(o: {
    optionAction?: (row: ConversationRow) => RowControls;
    rows: readonly ConversationRow[];
    /** The kehikko's own, null for none; undefined from a server that does not say, which then claims nothing. */
    own: string | null | undefined;
    /** The conversation on screen: its id, or null for a new one nobody has spoken to yet. */
    viewing: string | null;
    /** No terminal is open. Offer New separately from the empty selection. */
    choosing?: boolean;
    /** What the one on screen is called, when it is not one of `rows`. */
    viewingLabel?: string;
    /** The one on screen is a view of a process that runs elsewhere (a background session, a copy), as its view said. */
    viewingElsewhere?: boolean;
    now: number;
}): HeaderItem[];
/**
 * What to do with `context.show` (protocol 2.28.0): another module asked for one agent session to be
 * shown on this kehikko, and the host told this module because it says `shows: ['agent-session']`.
 *
 * - `wait`: this place's list is not read yet; decide when it is.
 * - `switch`: the session is one of this place's connected conversations: put it on screen.
 * - `not-here`: it is not this place's (another place's, another module's, or gone): nothing is
 *   switched. Not an error to draw: another agent module may hold it, and a container that does not is not asked.
 * - `none`: nothing new to act on.
 */
export type ShowStep = {
    do: 'none';
} | {
    do: 'wait';
} | {
    do: 'switch';
    session: string;
} | {
    do: 'not-here';
};
export declare function showStep(show: {
    subject: string;
    id: string;
    at?: string;
} | null | undefined, actedOn: {
    subject?: string | null;
    id?: string | null;
    at?: string | null;
} | null, listing: ConversationListing | null, isNews: (show: {
    subject: string;
    id: string;
    at?: string;
}, actedOn: {
    subject?: string | null;
    id?: string | null;
    at?: string | null;
} | null) => boolean): ShowStep;
/**
 * The conversation an Inbox item of this module is about, from the item's id as `activityRows` and
 * `recordRows` in the module's live.ts write it: the session itself, `cut-off:<session>`, `resumed:<session>`,
 * `<session>:decision[:id]`, `<session>:refused` or `<session>:agent:<agent>`. What the host’s opened message (protocol 2.35.0) is turned into: that
 * conversation put on screen, which is the person looking at it (`saw` in the module's live.ts).
 */
export declare function itemSession(item: string): string | null;
/**
 * Whether an item's question is drawn by the program NOW, at the foot of its screen (protocol 2.120.0,
 * Go to it): the session's own item while it waits for the person (a permission dialog). A decision or
 * a refused action (`:decision`, `:refused`) was asked in the agent's reply, further up: it is searched for.
 */
export declare const asksLive: (item: string) => boolean;
/** How long Go to it waits for its conversation to be on screen, in ms, and what it says when it did not come: the agent kit's (`page/session-view`). */
export { LAND_WITHIN_MS, NOT_OPENED };
/** What Go to it says back to the host (`land` of the opened message, protocol 2.120.0). */
export type Landing = {
    landed: 'question';
} | {
    landed: 'conversation' | 'none';
    why: string;
};
/**
 * One look while Go to it waits for its conversation (protocol 2.120.0): `landed` is what the view on
 * screen did (`landOn`), null while the conversation is not on screen yet. Null back is "look again";
 * past `LAND_WITHIN_MS` with nothing landed it is `none`, said, and never cleared by the host.
 */
export declare function landingStep(landed: Landed | null, waited: number): Landing | null;
/** How a conversation's state is marked, in words and a glyph. */
export declare const MARKS: Record<ConversationState, {
    glyph: string;
    word: string;
    colour: string;
}>;
/** The mark's `title`: the word, and since when. */
export declare function since(state: ConversationState, at: number | null | undefined, now: number): string;
/** When something last happened, in the fewest words that are still true. */
export declare function ago(at: number | null, now: number): string;
/** Bind an option to its project and space without sending the path to the host. */
export declare function conversationScope(projectPath: string, key: string): Promise<string>;
