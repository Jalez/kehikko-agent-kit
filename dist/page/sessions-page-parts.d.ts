import type { RowProof, RowPress, RowControls } from './conversation-actions.js';
import type { ConversationRow } from './conversations.js';
import type { AskDelete } from './others-here.js';
import type { MutableRefObject, ReactNode } from 'react';
import type { Covered, FindCount, PressAnswer } from 'kehikot-module-protocol/client';
import type { Holder } from './answers.js';
import type { FooterContext, FooterItemInput, FooterWords } from './footer.js';
import type { Landed } from './land-on.js';
import type { NoConversationWords } from './no-conversation.js';
import type { RowButtonProps, Wanted } from './sessions-rows.js';
import type { CoreHosted, CorePlace, SessionsApi, SessionsParts, SessionsTypes, Shown } from './sessions-core.js';
import type { HeaderIds, HeaderToggle } from './sessions-press.js';
import type { TerminalViewProps } from './terminal-view.js';
import type { Told } from './told.js';
/**
 * What an agent module hands its Sessions page (`page/sessions-page-state`, `page/sessions-page`): the page is
 * the same in every agent module, and what is the module's is here — its types, its rules for a place, its
 * words, its header, its components (its `Button`, the protocol's `Cover` and `AgentTile`, its terminal view
 * and its context line), its server (`PageApi`) and what its `App` hands the page (`SessionsPageProps`).
 */
type BoxSize = {
    width: number;
    height: number;
};
type CoverState = 'waiting' | 'unhosted' | 'no-project' | 'no-epic' | 'loading' | 'down' | 'stale' | 'refused' | 'empty';
/** A press on the module's header items — or, with `place: 'footer'`, its footer's — as the page takes it. */
export type Press = (press: RowPress & {
    carried?: string;
}) => PressAnswer | Promise<PressAnswer>;
/** What the page asks of a host beyond the core's: the header, the footer, the presses, and showing it large. */
export interface PageHosted extends CoreHosted {
    header(items: readonly unknown[]): void;
    /** Whether the host draws this module's declared footer (protocol 2.38.0). */
    drawsFooter?: boolean | null;
    /** The acts the host carries out inside the person's click (protocol 2.40.0): `copy` makes Copy a footer run. */
    carries?: readonly string[] | null;
    footer?: (items: FooterItemInput[]) => void;
    presses: MutableRefObject<Press | null>;
    /** Show this container large over the canvas (protocol 2.58.0), where the host answers it. */
    expand?: () => Promise<unknown>;
}
/** Go to it (protocol 2.120.0): what the page that hears an opened item reads of the view that lands. */
export interface GoTo<I = unknown> {
    lander: MutableRefObject<((question: string | null, live: boolean) => Landed | null) | null>;
    view: MutableRefObject<string | null>;
    doings: MutableRefObject<readonly I[]>;
}
/** A place as the page draws it: the core's, with its space for the view's target. */
export interface PagePlace extends CorePlace {
    epic: string | null;
    space?: {
        id: string;
        name?: string;
    }[];
}
/** One of the place's conversations, as far as the page reads it. */
export interface PageRow extends ConversationRow {
    task?: boolean;
    origin?: string;
    context?: unknown;
}
/** The module's types, as the page reads them. */
export interface PageTypes extends SessionsTypes {
    state: string;
    place: PagePlace;
    listing: {
        attached?: readonly string[];
        sessions: readonly PageRow[];
        others?: readonly PageRow[];
        own?: string | null;
        program: Wanted & {
            found: string | null;
        };
    };
    context: FooterContext;
    said: SessionsTypes['said'] & {
        typed?: boolean;
    };
}
/** The module's server, as far as the page asks it beyond the core. */
export interface PageApi<M extends PageTypes> extends SessionsApi<M> {
    rename?(projectPath: string, key: string, session: string, label: string, proof: RowProof): Promise<unknown>;
    detach(projectPath: string, key: string, session: string, proof?: RowProof): Promise<unknown>;
    assign?(projectPath: string, key: string, session: string, own: boolean, kehikkoName?: string, replace?: readonly string[]): Promise<unknown>;
    deleteOther?(projectPath: string, key: string, session: string, confirm: boolean, snapshot?: string): Promise<Awaited<ReturnType<AskDelete>> & {
        reviewed?: string;
    }>;
    doors?(session: string): Promise<{
        added: string[];
        removed: string[];
        moved?: string[];
    } | null>;
    restart?(session: string, why?: 'doors' | 'folders'): Promise<unknown>;
    told?(projectPath: string, session: string): Promise<Told | null>;
    /** The project's switches, by their key. */
    settings?(projectPath: string): Promise<Record<string, boolean | undefined>>;
    setSetting?(projectPath: string, change: Record<string, boolean>): Promise<Record<string, boolean | undefined>>;
}
/** A project switch in the header: its press (`HeaderToggle`), its key in the settings, and its item. */
export interface PageToggle extends HeaderToggle {
    key: string;
    items(checked: boolean | null): readonly unknown[];
}
/** What a module adds to the page for itself (a subscription allowance): read from what a view said, drawn in the line. */
export interface PageExtra<M extends PageTypes> {
    onSaid?(heard: M['said']): void;
    /** Its footer items, after the model. */
    footer?: FooterItemInput[];
    /** More props for its context line. */
    line?: Record<string, unknown>;
}
/** What a standing word says of the view on screen: a background one, a copy, unchecked, left out. */
export interface HowWords {
    word: string;
    means: string;
}
/**
 * A component of the module's, drawn with these props. Its props are read the way React reads a component's
 * (a method's parameter): a module's component whose props are narrower than these (its own `Said`, its own
 * cover states) is taken, as it is by React.
 */
export type Drawn<P> = {
    draw(props: P): ReactNode;
}['draw'];
/** Everything the page takes from the module. */
export interface SessionsPageParts<M extends PageTypes, I = unknown, N = never> extends SessionsParts<M, N> {
    /** What the shared sentences call the module, and its tile's mark. */
    name: string;
    icon: string;
    /** Its server's close codes beyond the core's: found after an install; and, where it has one, a conversation that cannot be resumed. */
    closed: {
        installed: number;
        orphaned?: number;
    };
    words: {
        footer: FooterWords<M['context']>;
        bar: NoConversationWords;
        /** What a Compact sent says: the program is compacting the conversation. */
        compactSent: string;
        /** Said while it is not known whether the program waits at its prompt. */
        notReady: string;
        /** What the program is called in the program's absence from the list. */
        program: string;
        leave: HowWords;
        copy: HowWords;
        /** After "Leave it": a copy here, and a new conversation. */
        copyHere: string;
        newHere: string;
        /** The word a view left out of its kehikko's doors is called by (no line in the header about it). */
        leftOut: string;
        disconnected(title: string): string;
        standing(how: unknown, program: string, now: number): HowWords | null;
        elsewhere(program: string, label: string, there: Holder | null, now: number): string;
        left(program: string, label: string, there: Holder | null): string;
        brief(label: string, most?: number): string;
    };
    header: {
        untitled?: string;
        /** Allow opening other histories and let the server review even busy ones. */
        reviewOthers?: boolean;
        ids: HeaderIds;
        toggles: readonly PageToggle[];
        items(at: {
            choosing?: boolean;
            optionAction?: (row: ConversationRow) => RowControls;
            rows: readonly PageRow[];
            own: string | null | undefined;
            viewing: string | null;
            viewingLabel: string;
            viewingElsewhere: boolean;
            now: number;
        }): readonly unknown[];
    };
    /** Which session an activity item is about. */
    itemSession(id: string): string | null;
    /** The tile's item from the activity of the session on screen (the protocol's `tileItemOf`). */
    tileItem(items: readonly I[]): I | null;
    components: {
        Button: Drawn<RowButtonProps>;
        Cover: Drawn<{
            state: CoverState;
            name: string;
            detail?: string | null;
            strip?: boolean;
            onRetry?: () => void;
            children?: string;
        }>;
        AgentTile: Drawn<{
            name: string;
            icon: string;
            title: string;
            item: I | null;
            size: BoxSize;
            onExpand(): void;
            expandWord?: string;
            onAnswer(text: string): boolean;
            onCompact?(): void;
            onClear?(): void;
        }>;
        TerminalView: Drawn<TerminalViewProps<M['said'], M['command']> & {
            key?: number;
        }>;
        ContextLine: Drawn<{
            context: M['context'] | null;
            ready: string | null;
            answer: {
                which: M['command'];
                ok: boolean;
                why?: string;
                at: number;
            } | null;
            onCommand(which: M['command']): boolean;
            key?: string;
        } & Record<string, unknown>>;
        useTileSize(given: BoxSize | null): BoxSize & {
            tile: boolean;
        };
    };
    /** Ask again whether the module's own server is there (the protocol's `probeServer`). */
    knock(): void;
    /** What a refused list says while Try again asks again. */
    trying: string;
    /** The module's own addition to the page, a hook called once per draw. */
    useExtra?(drawsFooter: boolean): PageExtra<M>;
}
/** What the page is given by the module's `App`, as each agent module's `Sessions` was. */
export interface SessionsPageProps<M extends PageTypes, I = unknown> {
    parts: SessionsPageParts<M, I, never>;
    openedItem?: string | null;
    theme: 'light' | 'dark';
    at: M['place'] | null;
    cover?: CoverState | null;
    api: PageApi<M>;
    settleMs: number;
    hosted?: PageHosted | null;
    canvasEpic?: string | null;
    containers?: string;
    show?: Shown | null;
    covered?: Covered;
    visible?: boolean;
    tileSize?: BoxSize | null;
    finder?: TerminalViewProps['finder'];
    onFound?: (count: FindCount) => void;
    onDrawn?: () => void;
    goTo?: GoTo<I>;
}
export {};
