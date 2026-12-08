/**
 * What a person answered about a conversation another process has open ("Open a copy anyway",
 * "Leave it"), by project and conversation, kept across reloads and restarts of the page, so a
 * place whose conversation is open in a terminal asks once, not on every visit. The same in every
 * agent module; only the words of the rows are a program's.
 *
 * Each answer names the other process (its pid and when it started, as the program said), so it
 * stands while that same process has the conversation and no longer: a new process, or none, and the
 * place goes its usual way again. Nothing about the other process is ever done with this; it is only
 * compared with what the program says. Kept in `localStorage` under a name the module gives; every
 * access is in a `try`, so a page without storage asks as before.
 */
/** Where another process has a conversation, as far as an answer needs: its kind, pid and start. */
export interface Holder {
    kind?: string | null;
    pid?: number | null;
    since?: number | null;
}
export interface Answered {
    answer: 'copy' | 'leave';
    pid: number;
    since: number | null;
}
/** A stored answer, or null for anything that is not one. */
export declare const readAnswered: (stored: unknown) => Answered | null;
/** The answer to keep for `there`, or null when there is no process to tie it to (a background one, or the program did not say which). */
export declare function answerFor(answer: Answered['answer'], there: Holder | null | undefined): Answered | null;
/** Whether `answered` was given about the very process that has the conversation now: the same pid, started at the same time. */
export declare function stillAnswered(answered: Answered | null, there: Holder | null | undefined): answered is Answered;
export interface Answers {
    read(scope: string, session: string): Answered | null;
    /** Keep it, or with null forget it. */
    keep(scope: string, session: string, value: Answered | null): void;
}
/** The answers kept under `name` (the module's own, e.g. `kehikot.<module>.elsewhere`), one entry per scope (a project). */
export declare function answers(name: string): Answers;
/**
 * What a place shows for a conversation another process has, given what was answered: `ask` the
 * question, `left` the quiet line after "Leave it", or `copy` (open a copy, as answered). An answer
 * about another process, or none, asks.
 */
export declare function elsewhereStep(answered: Answered | null, there: Holder | null | undefined): 'ask' | 'left' | 'copy';
