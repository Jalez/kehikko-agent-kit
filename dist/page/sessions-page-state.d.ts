import type { PressAnswer } from 'kehikot-module-protocol/client';
import { type FooterState } from './footer.js';
import type { PageTypes, SessionsPageProps } from './sessions-page-parts.js';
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
/** The page's state, and what it declares, for the props the module's `App` hands its page. */
export declare function useSessionsPage<M extends PageTypes, I = unknown>(props: SessionsPageProps<M, I>): {
    drawsFooter: boolean;
    extra: import("./sessions-page-parts.js").PageExtra<M>;
    size: {
        width: number;
        height: number;
    } & {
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
    typer: import("react").RefObject<((text: string, current?: (() => boolean) | undefined, finish?: ((sent: boolean) => void) | undefined) => boolean) | null>;
    doings: I[];
    trying: boolean;
    count: import("react").RefObject<number>;
    id: string | null;
    here: M["listing"] | null;
    view: import("./sessions-core.js").CoreView<M["place"]> | null;
    tryAgain: () => void;
    open: (session: string | null, copy?: boolean, chosen?: boolean, exact?: boolean) => void;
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
    choosingTask: boolean;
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
    menu: {
        item: {
            readonly kind: "run";
            readonly id: "manage-conversations";
            readonly label: "Close conversation controls" | "Manage conversations";
        };
        open: boolean;
        toggle: () => void;
        close: () => void;
    };
    manageable: boolean;
    others: {
        id: string;
        title: string;
        detail: string;
        busy: string | null;
    }[];
    askDelete: import("./others-here.js").AskDelete;
    detach: (session: string, proof?: import("./conversation-actions.js").RowProof) => Promise<void>;
    recovery: {
        live: string | null;
        stale: {
            id: string;
            clear: () => void;
        } | null;
    };
    makeOwn: (session: string) => void;
    requestDetach: (session: string) => void;
    prompt: import("react").DetailedReactHTMLElement<{
        role: "group";
        'aria-label': string;
        className: string;
        onKeyDown: (event: React.KeyboardEvent) => void;
    }, HTMLElement> | null;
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
