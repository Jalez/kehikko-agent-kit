import { type MutableRefObject, type ReactNode } from 'react';
import type { Covered, FindCount, PressAnswer } from 'kehikot-module-protocol/client';
import type { FindSlot } from 'kehikot-module-protocol/client/find';
import type { Holder } from './answers.js';
import { type FooterContext, type FooterItemInput, type FooterState, type FooterWords } from './footer.js';
import type { Landed } from './land-on.js';
import type { NoConversationWords } from './no-conversation.js';
import type { RowButtonProps, Wanted } from './sessions-rows.js';
import { type CoreHosted, type CorePlace, type SessionsApi, type SessionsParts, type SessionsTypes, type Shown } from './sessions-core.js';
import { type HeaderIds, type HeaderToggle } from './sessions-press.js';
import type { TerminalViewProps } from './terminal-view.js';
import type { Told } from './told.js';
/**
 * The state of an agent module's Sessions page beyond its core, and what it declares: the core
 * (`page/sessions-core`) with what the page keeps itself — the doors and folders lines, the project's
 * switches, the farewell, what a press of Compact or Copy came to, the panel of what it was told — and the
 * header and the footer declared from it, each press answered (`page/sessions-press`). `page/sessions-page`
 * draws it. The same in every agent module; what is the module's is handed in
 * (`SessionsPageParts`): its types, its rules for a place, its words, its components (its `Button`, the
 * protocol's `Cover` and `AgentTile`, its terminal view and its context line), and its server.
 */
/** A press on the module's header items — or, with `place: 'footer'`, its footer's — as the page takes it. */
export type Press = (press: {
    item: string;
    value?: string | boolean;
    place?: 'header' | 'footer';
    carried?: string;
}) => PressAnswer;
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
export interface PageRow {
    id: string;
    label: string;
    context?: unknown;
}
/** The module's types, as the page reads them. */
export interface PageTypes extends SessionsTypes {
    place: PagePlace;
    listing: {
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
    detach(projectPath: string, key: string, session: string): Promise<unknown>;
    assign?(projectPath: string, key: string, session: string, own: boolean, kehikkoName?: string): Promise<unknown>;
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
        ids: HeaderIds;
        toggles: readonly PageToggle[];
        items(at: {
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
    tileItem(items: readonly I[]): unknown;
    components: {
        Button: Drawn<RowButtonProps>;
        Cover: Drawn<{
            state: string;
            name: string;
            detail?: string | null;
            strip?: boolean;
            onRetry?: () => void;
            children?: ReactNode;
        }>;
        AgentTile: Drawn<{
            name: string;
            icon: string;
            title: string;
            item: unknown;
            size: unknown;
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
            answer: unknown;
            onCommand(which: M['command']): boolean;
            key?: string;
        } & Record<string, unknown>>;
        useTileSize(given: unknown): {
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
    theme: 'light' | 'dark';
    at: M['place'] | null;
    cover?: string | null;
    api: PageApi<M>;
    settleMs: number;
    hosted?: PageHosted | null;
    canvasEpic?: string | null;
    containers?: string;
    show?: Shown | null;
    covered?: Covered;
    visible?: boolean;
    tileSize?: unknown;
    finder?: FindSlot;
    onFound?: (count: FindCount) => void;
    onDrawn?: () => void;
    goTo?: GoTo<I>;
}
/** The page's state, and what it declares, for the props the module's `App` hands its page. */
export declare function useSessionsPage<M extends PageTypes, I = unknown>(props: SessionsPageProps<M, I>): {
    drawsFooter: boolean;
    extra: PageExtra<M>;
    size: {
        tile: boolean;
    };
    inPlace: boolean;
    setInPlace: import("react").Dispatch<import("react").SetStateAction<boolean>>;
    views: import("./sessions-core.js").CoreView<M["place"]>[];
    standings: Record<number, import("./terminal-view.js").Standing>;
    labels: Record<string, string>;
    refusal: string | null;
    setBlocked: import("react").Dispatch<import("react").SetStateAction<{
        place: string;
        session: string;
        there: M["elsewhere"] | null;
        left: boolean;
        copy?: true;
    } | null>>;
    log: boolean;
    setLog: import("react").Dispatch<import("react").SetStateAction<boolean>>;
    installing: {
        n: number;
        failed: string | null;
    } | null;
    setInstalling: import("react").Dispatch<import("react").SetStateAction<{
        n: number;
        failed: string | null;
    } | null>>;
    setAgain: import("react").Dispatch<import("react").SetStateAction<number>>;
    readies: Record<number, string | null>;
    commanded: Record<number, {
        which: M["command"];
        ok: boolean;
        why?: string;
        at: number;
    }>;
    commands: import("react").RefObject<((which: M["command"]) => boolean) | null>;
    typer: import("react").RefObject<((text: string) => boolean) | null>;
    doings: I[];
    trying: boolean;
    count: import("react").RefObject<number>;
    id: string | null;
    here: M["listing"] | null;
    view: import("./sessions-core.js").CoreView<M["place"]> | null;
    tryAgain: () => void;
    open: (session: string | null, copy?: boolean, chosen?: boolean) => void;
    copyHere: (stuck: {
        session: string;
        there: M["elsewhere"] | null;
    }) => void;
    stood: (one: import("./sessions-core.js").CoreView<M["place"]>, next: import("./terminal-view.js").Standing) => void;
    said: (one: import("./sessions-core.js").CoreView<M["place"]>, heard: M["said"]) => void;
    ended: {
        at: "closed";
        code: number;
        why: string;
    } | null;
    standingNow: import("./terminal-view.js").Standing | undefined;
    stuck: {
        place: string;
        session: string;
        there: M["elsewhere"] | null;
        left: boolean;
        copy?: true;
    } | null;
    questioning: boolean;
    leftAlone: boolean;
    stuckLabel: string;
    wanting: boolean;
    terminal: boolean;
    label: string;
    working: boolean;
    movedTo: string | null;
    tiled: boolean;
    doorsLine: {
        session: string;
        added: string[];
        removed: string[];
        moved: string[];
    } | null;
    restartForDoors: () => void;
    foldersLine: boolean;
    restartForFolders: () => void;
    restartHere: () => void;
    notMoved: string | null;
    farewell: {
        place: string;
        title: string;
    } | null;
    setFarewell: import("react").Dispatch<import("react").SetStateAction<{
        place: string;
        title: string;
    } | null>>;
    farewellHere: boolean;
    unconnected: boolean;
    hostCopies: boolean;
    startedHere: boolean;
    contextOf: (session: string) => M["context"] | null;
    fresh: boolean;
    footState: FooterState<M["context"]>;
    startNew: () => void;
    again: () => void;
    dismissMoved: () => boolean;
    pressFooter: (item: string, value?: string | boolean, carried?: string) => PressAnswer;
    toldOpen: {
        session: string;
        told: Told | null | undefined;
        error: string | null;
    } | null;
    setToldOpen: import("react").Dispatch<import("react").SetStateAction<{
        session: string;
        told: Told | null | undefined;
        error: string | null;
    } | null>>;
};
