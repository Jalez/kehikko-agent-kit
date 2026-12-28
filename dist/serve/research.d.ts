export declare const RESEARCH_WORDS: RegExp;
/** What the session's agent said it finished, waiting for the turn or a subagent to end. */
export interface Told {
    /** What was declared (protocol 2.55.0, `TURN_KINDS`): `done`, `needs-decision` or `research-complete`. */
    event: string;
    label: string;
    /** A decision's choices; absent for none. */
    choices?: string[];
    at: number;
}
/** A subagent's finished research, as an item of its own until the person opens the session. */
export interface Found {
    agent: string;
    event: string;
    label: string;
    at: number;
}
/** How many subagent items one session keeps at most; the oldest go first. */
export declare const FOUND_MOST = 8;
