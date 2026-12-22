/** A session's questions in issue order. Only old records lack an id. */
export interface KeptDecision {
    at: number;
    text: string;
    choices: string[];
    id?: string;
}
export type Closure = {
    at: number;
} & ({
    kind: 'answered';
    answer: string;
} | {
    kind: 'cancelled';
} | {
    kind: 'superseded';
    by: string;
    confirmed: true;
});
export interface Decision extends KeptDecision {
    id: string;
    closed?: Closure;
}
export interface DecisionRecord {
    /** Latest pending question for readers of the old format. */
    decision?: KeptDecision;
    decisions?: Decision[];
}
export declare function pendingDecisions(entry: DecisionRecord): Decision[];
/** Mint a fresh id once per question, then pass that same id on every retry. */
export declare function keepDecision(entry: DecisionRecord, question: KeptDecision): boolean;
/** Apply inside the session record edit after delivery. The first closure is final. */
export declare function closeDecision(entry: DecisionRecord, id: string, closure: Closure): boolean;
export declare const decisionItem: (session: string, id: string) => string;
/** Read just the question fields of a session, rebuilding the compatibility mirror from history. */
export declare function readDecisions(value: unknown): DecisionRecord;
