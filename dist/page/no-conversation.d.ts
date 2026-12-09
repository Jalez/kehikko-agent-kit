import type { PageButton } from './told.js';
/**
 * The one line above the terminal while no conversation is connected to this kehikko: what is true,
 * what to type and where, and the command to copy. The same bar in every agent module; the words are
 * the module's (its program's name, its command), and so is the button it is drawn with.
 */
/** Put text on the clipboard: the async API where the frame may use it, else a selection copied the old way. */
export declare function copyText(text: string): Promise<boolean>;
/** The module's words: the command to type, the bar with none connected, and the bar while its own new conversation is on screen. Each sentence holds `command` once. */
export interface NoConversationWords {
    command: string;
    none: string;
    started: string;
}
/**
 * The bar. With `started`, what is on screen is the new conversation the module started here, which
 * becomes the kehikko's own by itself (`words.started`): the command is only for one started elsewhere.
 * One row at any width it fits in, wrapping under that; never an Inbox item.
 */
export declare function NoConversationBar({ words, Button, copy, started }: {
    words: NoConversationWords;
    Button: PageButton;
    copy?: (text: string) => Promise<boolean>;
    started?: boolean;
}): import("react").DetailedReactHTMLElement<{
    className: string;
    role: "status";
    'data-no-conversation': boolean;
}, HTMLElement>;
