/** Which way something did not finish: `turn` is a turn a restart cut off. The others are kept for the record's format. */
export type CutKind = 'turn' | 'ended' | 'stopped' | 'failed';
export interface CutOff {
    /** When it was found, in milliseconds. */
    at: number;
    kind: CutKind;
    /** One line, for the person. */
    summary: string;
    tasks: number;
}
export declare const SUMMARY_CHARS = 90;
/** What the person's own words start with in what Kehikot types into a conversation (`typedMessages`): an answer from the Inbox is theirs, a module's report or another session's note (under `⟦…⟧` too) is not. */
export declare const PERSON_FRAME = "\u27E6Your person via ";
/** Background work a conversation's end cut off. For records without task notifications. */
export declare function cutOffs(_text: string): CutOff[];
/** Whether the person said something after `after`. There is no transcript to read it from: no. */
export declare function movedOn(_text: string, _after: number, _except?: readonly string[]): boolean;
/** When the person last said something: not read (see above), so never. Typing in this module's terminal and the conversation going to work say it instead (`engagedAfter` in live.ts). */
export declare function lastPrompt(_text: string, _except?: readonly string[]): number;
/** Whether the last turn was still under way. There is no transcript to read it from: no (the `working` mark says it). */
export declare function midTurn(_text: string): boolean;
/** The words for what was cut off: the label's tail, and the detail. */
export declare function cutOffWords(open: readonly CutOff[]): {
    said: string;
    detail: string;
};
/** A transcript tail can begin or end inside a row. */
export declare function rows<Row>(text: string): Generator<Row>;
export declare const timeOf: (row: {
    timestamp?: unknown;
}) => number;
type Prompt = {
    at: number;
    words: string;
};
/** The latest finite timestamp wins. Equal times keep the first prompt. */
export declare function promptHistory<Row extends {
    timestamp?: unknown;
}>(wordsOf: (row: Row) => string | null): {
    lastPromptSaid: (text: string, except?: readonly string[]) => Prompt | null;
    lastPrompt: (text: string, except?: readonly string[]) => number;
    movedOn: (text: string, after: number, except?: readonly string[]) => boolean;
};
export {};
