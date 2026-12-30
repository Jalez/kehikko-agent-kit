import type { RowProof } from './conversation-actions.js';
export { useConversationActions } from './conversation-actions.js';
import type { PageButton } from './told.js';
/**
 * The strip above the terminal while the place holds conversations besides its own: how many, and — opened — each
 * one by its title, what it is doing and when it was last active, with a Delete beside it. The same strip in every
 * agent module; the button is the module's. The Inbox item (`serve/extras-item`) says the same and comes here.
 *
 * Delete asks once: the first press asks the module's server what would be lost (`serve/delete-extra`, no change
 * made) and shows those words with Delete and Keep; the second press deletes. A conversation that is working or
 * waiting for the person has no Delete, and says why. Every string is text, never markup.
 */
export interface OtherHere {
    id: string;
    title: string;
    /** Its second line, as the chooser words it ("idle · 2 h ago"). */
    detail: string;
    /** Working or waiting for the person: Delete is refused, and this says why. */
    busy: string | null;
}
export type AskDelete = (session: string, confirm: boolean, reviewed?: string) => Promise<{
    outcome: 'ask';
    lost: string;
    reviewed?: string;
} | {
    outcome: 'deleted';
    said: string;
} | {
    outcome: 'refused';
    why: string;
}>;
/** A refusal at confirmation can mean the server now has a different question. */
export declare function deletionFor(at: {
    projectPath: string;
    key: string;
} | null, remove: ((project: string, key: string, ...args: Parameters<AskDelete>) => ReturnType<AskDelete>) | undefined, refresh: () => void): AskDelete;
/** The strip's line, word for word. */
export declare function othersLine(n: number): string;
export declare function OthersHere({ others, Button, ask, onOpen }: {
    others: readonly OtherHere[];
    Button: PageButton;
    ask: AskDelete;
    onOpen?: (session: string) => void;
}): import("react").DetailedReactHTMLElement<{
    className: string;
    role: "region";
    'aria-label': string;
    'data-others-here': boolean;
}, HTMLElement> | null;
/** Only a successful detach may change the remembered session or the view. */
export declare function detachmentFor(at: {
    projectPath: string;
    key: string;
} | null, detach: (project: string, key: string, session: string, proof?: RowProof) => Promise<unknown>, detached: (session: string) => void): (session: string, proof?: RowProof) => Promise<void>;
interface DetachListing {
    attached?: readonly string[];
    own?: string | null;
    sessions: readonly {
        id: string;
        label: string;
        missing?: boolean;
        task?: boolean;
    }[];
}
/** Even an attachment with no local row must be removable without opening a terminal. */
export declare function DetachRows({ listing, Button, detach, recovery, requestDetach, requestKeep, resume, place }: {
    requestKeep?: (id: string) => void;
    resume?: (id: string) => void;
    listing: DetachListing;
    requestDetach?: (id: string) => void;
    place?: string;
    recovery?: {
        live: string | null;
        stale: {
            id: string;
            clear(): void;
        } | null;
    };
    Button: PageButton;
    detach: (session: string) => Promise<void>;
}): import("react").DetailedReactHTMLElement<{
    role: "group";
    'aria-label': string;
    className: string;
}, HTMLElement> | null;
export declare function AttachmentChoices({ listing, keep, place, requestKeep }: {
    listing: DetachListing & {
        current?: string | null;
    };
    place?: string;
    requestKeep?: (id: string) => void;
    keep: (session: string) => void;
}): import("react").DetailedReactHTMLElement<{
    role: "group";
    'aria-label': string;
    className: string;
}, HTMLElement> | null;
/** A management view belongs only to the selection that opened it. */
export declare function useConversationMenu(scope: string, enabled: boolean): {
    item: {
        readonly kind: "run";
        readonly id: "manage-conversations";
        readonly label: "Close conversation controls" | "Manage conversations";
    };
    open: boolean;
    toggle: () => void;
    close: () => void;
};
