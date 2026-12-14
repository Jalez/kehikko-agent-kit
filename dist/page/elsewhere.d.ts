import { type KeyboardEvent } from 'react';
/**
 * The question, when the session a place would open is already open in another process of the
 * program that cannot be attached to. Nothing has been started and nothing will be until a person
 * says. It is drawn where the terminal would be — which is empty, since nothing was started — and it
 * is two rows:
 *
 *  - **Leave it.** First, and where the keyboard starts: Enter on a question somebody did not expect
 *    should start nothing.
 *  - **The other answer** (the module's words: a copy, or opening it anyway). With what that means said
 *    beside it, BEFORE it is chosen.
 *
 * Neither does anything to the other process. There is no third row that would: it may be in the
 * middle of something. It is asked ONCE per conversation while the same process (pid and start time)
 * has it: the answer is kept (`page/answers`), and coming back opens the copy again, or shows the quiet
 * line, without asking. The same question in every agent module; what it says is the module's.
 */
/** One answer: its word, and what it means, said beside it. */
export interface ElsewhereRow {
    word: string;
    means: string;
}
export declare function ElsewhereQuestion({ said, kind, leave, copy, onLeave, onCopy, }: {
    /** The question in the module's words: which conversation, where it is open, that nothing was started. */
    said: string;
    /** What kind of process has it, as the server said; absent when it only said that somebody does. */
    kind?: string;
    leave: ElsewhereRow;
    copy: ElsewhereRow;
    onLeave: () => void;
    onCopy: () => void;
}): import("react").DetailedReactHTMLElement<{
    ref: import("react").RefObject<HTMLDivElement | null>;
    tabIndex: number;
    role: "listbox";
    'aria-label': string;
    'data-elsewhere-question': string;
    onKeyDown: (event: KeyboardEvent) => void;
    className: string;
}, HTMLDivElement>;
