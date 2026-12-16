import type { PageTypes, SessionsPageProps } from './sessions-page-parts.js';
/**
 * An agent module's Sessions page, drawn from its state (`page/sessions-page-state`) for the parts the module hands in (`page/sessions-page-parts`): the cover and the refused
 * list, the panel of what a conversation was told, the bar while nothing is connected, the install asked for
 * and the installer, the question about a conversation open elsewhere and the line after "Leave it", the tile
 * in a small box, the views kept mounted, and the context line and the rows along the bottom where the host
 * draws no footer. The same in every agent module.
 */
export declare function SessionsPage<M extends PageTypes, I = unknown>(props: SessionsPageProps<M, I>): import("react").DetailedReactHTMLElement<{
    'data-kehikot-page': boolean;
    className: string;
}, HTMLElement>;
