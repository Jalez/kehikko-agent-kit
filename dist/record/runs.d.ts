/**
 * Runs Kehikot started for a space (`agent.tasks`'s `start`, the record's `task: true`) do not stay in the space's list
 * of conversations. The rule, agreed with Root (2026-12-18):
 *
 *  - a run is filed at its space (`home`, listed there) so it can be found and opened, but it is never the space's own
 *    conversation and never its last open (`current`): opening the space opens the space's own (`page/open-step`);
 *  - once it has ended done and is idle — its last state `finished`, no `working` mark, no decision waiting on the
 *    person — it leaves every place's list by itself, and is marked `cleared`. Its transcript, its entry and its
 *    home are kept: messages still reach it, and it can still be opened by its id;
 *  - a run that is woken again and works is listed at its home again while it works (`relist`), and leaves again when
 *    it is done.
 *
 * `sweepRuns` is applied on every write of a module's record (its `change`), so the extras a project gathered before
 * this rule — the runs that finished long ago — leave at the first write after the module takes this release.
 *
 * Pure: mutates the record the module is changing; true when it changed it.
 */
/** A place's entry, as far as this needs it. */
export interface RunsEntry {
    sessions: string[];
    current?: string;
    own?: string;
}
/** A session's entry, as far as this needs it. */
export interface RunsSession {
    home?: string;
    task?: true;
    working?: string;
    stated?: {
        state: string;
        since: number;
    };
    decision?: unknown;
    /** A person made this run a place's own ("Make this the kehikko's own"): it is theirs, and stays. */
    kept?: true;
    /** When it left its place's list as a run that ended done and idle. Cleared when it is listed again. */
    cleared?: string;
}
export interface RunsRecord {
    places: Record<string, RunsEntry>;
    sessions: Record<string, RunsSession>;
}
/** A run Kehikot started for a space, that no person made a place's own. */
export declare const isRun: (record: RunsRecord, id: string) => boolean;
/** A run that ended done and is idle: nothing is going on in it and nothing waits on the person. */
export declare function runEnded(session: RunsSession | undefined): boolean;
/** Whether a run left its place's list because it ended done (`cleared`), and has not been listed again since. */
export declare const isCleared: (record: RunsRecord, id: string) => boolean;
/**
 * Every run in the record: listed again at its home while it works after it was cleared (`relist`), never any
 * place's own or last open, and gone from every list once it ended done and idle.
 */
export declare function sweepRuns(record: RunsRecord, now?: number): boolean;
/**
 * A cleared run that is working again (woken by a message, resumed by a person): listed at its home again, never as its
 * own or last open. Nothing happens for one that is not cleared, has no home, or whose home has no entry.
 */
export declare function relist(record: RunsRecord, id: string): boolean;
