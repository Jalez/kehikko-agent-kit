import { type ComponentType, type ReactNode } from 'react';
import type { PageButtonProps } from './told.js';
/**
 * The rows an agent module's Sessions page draws itself when the host does not draw its footer: the folder
 * renamed, the kehikko's modules changed, the folders changed, the session ended and the install that
 * failed along the bottom; the disconnect above; and, where the terminal would be, the install asked for
 * and the quiet line after "Leave it". The same in every agent module, said as the footer says them
 * (`page/footer`); the module's `Button` and `Cover` draw them, and the program's name is its words.
 */
/** What a row gives the module's button: the panel's, and a quiet `ghost`, and a disabled one. */
export type RowButtonProps = Omit<PageButtonProps, 'variant'> & {
    variant: 'outline' | 'ghost';
    disabled?: boolean;
    [data: `data-${string}`]: unknown;
};
/** The module's own button. */
export type RowButton = ComponentType<RowButtonProps>;
/** The protocol's `Cover` (`kehikot-module-protocol/client/react`), handed in: page code imports only the protocol's client. */
export type RowCover = ComponentType<{
    state: 'empty';
    name: string;
    children?: ReactNode;
}>;
/** A conversation was just disconnected from this kehikko: the sentence, and Dismiss. Above the terminal. */
export declare function DisconnectedRow({ Button, said, onDismiss }: {
    Button: RowButton;
    said: string;
    onDismiss(): void;
}): import("react").DetailedReactHTMLElement<{
    className: string;
    role: "status";
    'data-disconnected': boolean;
}, HTMLElement>;
/** The program, as far as the install asked for reads it (the module's `program` in a place's list). */
export interface Wanted {
    name: string;
    found: string | null;
    foundAt?: string | null;
    lacks: string | null;
    looked: readonly string[];
    where: string;
    install: {
        line: string;
    };
}
/** The program is not installed, or too old: what is true, and the one press that installs or updates it. */
export declare function InstallAsk({ Button, Cover, name, program, onInstall }: {
    Button: RowButton;
    Cover: RowCover;
    name: string;
    program: Wanted;
    onInstall(): void;
}): import("react").DetailedReactHTMLElement<{
    className: string;
    'data-install': string;
}, HTMLElement>;
/**
 * "Leave it": nothing was started and nothing is on screen. One quiet line says where the conversation is,
 * with two plain actions: a copy here (`copy`, its sentence `means`) and a new conversation.
 */
export declare function LeftAloneLine({ said, copy, onCopy, onNew }: {
    said: string;
    copy: {
        word: string;
        means: string;
        fresh: string;
    };
    onCopy(): void;
    onNew(): void;
}): import("react").DetailedReactHTMLElement<{
    className: string;
    'data-left-alone': boolean;
}, HTMLElement>;
/**
 * The project's folder was renamed while this session ran. It goes on working there, under the old name;
 * restarting it in the new folder is the person's to press, never done by itself.
 */
export declare function MovedRow(props: {
    Button: RowButton;
    runs: string;
    to: string;
    notMoved: string | null;
    working: boolean;
    canRestart: boolean;
    onRestart(): void;
    onDismiss(): void;
}): import("react").DetailedReactHTMLElement<{
    className: string;
    role: "status";
    'data-moved': string;
}, HTMLElement>;
/** The kehikko's modules changed while this session ran (or its doors are at an old address): its tools are the old ones until it restarts. */
export declare function DoorsRow({ Button, added, removed, moved, working, onRestart }: {
    Button: RowButton;
    added: readonly string[];
    removed: readonly string[];
    moved?: readonly string[];
    working: boolean;
    onRestart(): void;
}): import("react").DetailedReactHTMLElement<{
    className: string;
    role: "status";
    'data-doors': boolean;
}, HTMLElement>;
/** The person changed the project's other folders while this session ran: it has the old ones until it restarts. */
export declare function FoldersRow({ Button, working, onRestart }: {
    Button: RowButton;
    working: boolean;
    onRestart(): void;
}): import("react").DetailedReactHTMLElement<{
    className: string;
    role: "status";
    'data-folders': boolean;
}, HTMLElement>;
/** The session on screen ended: why, and Resume — or, `fresh`, a new conversation where it cannot be resumed. */
export declare function EndedRow({ Button, why, fresh, onResume, onNew }: {
    Button: RowButton;
    why: string;
    fresh?: boolean;
    onResume(): void;
    onNew(): void;
}): import("react").DetailedReactHTMLElement<{
    className: string;
    'data-ended': boolean;
}, HTMLElement>;
/** The install did not finish: why, its log shown or hidden, and Try again. */
export declare function InstallFailedRow({ Button, failed, log, onLog, onTryAgain }: {
    Button: RowButton;
    failed: string;
    log: boolean;
    onLog(): void;
    onTryAgain(): void;
}): import("react").DetailedReactHTMLElement<{
    className: string;
    'data-install-failed': boolean;
}, HTMLElement>;
