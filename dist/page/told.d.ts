import { type ComponentType, type ReactNode } from 'react';
/**
 * "What this conversation was told": the notes the conversation's hooks last gave it (its place, the
 * modules on its kehikko and the installed ones absent from it), and each change told at a prompt since,
 * exactly as the model got them. Plain text: every line is a text node in a <pre>, never markup or a
 * link, whatever a module's words say.
 *
 * The same panel in every agent module. The module passes its own `Button` (its design system's), so
 * the page is what it was, element for element.
 */
/** What the module's server kept of it: the notes at the start, then each change told at a prompt. */
export interface Told {
    start: {
        at: number;
        text: string;
    };
    changes: {
        at: number;
        text: string;
    }[];
}
/** What the panel and the bar give the module's button, and nothing else. */
export interface PageButtonProps {
    size: 'sm';
    variant: 'outline';
    className: string;
    title?: string;
    onClick(): void;
    children?: ReactNode;
}
/** The module's own button, for the panel and the bar to draw theirs with. */
export type PageButton = ComponentType<PageButtonProps>;
/** The whole of it as one text: the full notes, then each change under the time it was told. */
export declare function toldText(told: Told): string;
export declare const TOLD_NOTHING = "Nothing was kept of what this conversation was told: it was started outside this kehikko, or before this module kept it. It is told again at its next start.";
/** The panel over the terminal: the text, and a way to close it. `told` undefined: still being read. */
export declare function ToldPanel({ told, error, onClose, Button }: {
    told: Told | null | undefined;
    error?: string | null;
    onClose(): void;
    Button: PageButton;
}): import("react").DetailedReactHTMLElement<{
    className: string;
    role: "dialog";
    'aria-label': string;
    'data-told': boolean;
}, HTMLElement>;
