/**
 * Which conversations met their agent's usage limit, and until when: the Inbox item the host reads to hand a space's
 * work to another agent meanwhile. Its event, its row and how long it stands are the same in every agent module.
 *
 * What counts as a limit is the module's: it calls `met` only on its program's own, named evidence of one, never on a
 * generic error, since a wrong word here gives the agent's work away. Which windows or accounts it merges first is its
 * own too; one that works out the span itself hands it to `set`.
 */
import { type ActivityRow } from './rows.js';
/** The event a module declares in its manifest's `events`, beside its turn events. The host knows it by this id. */
export declare const OUT_OF_USAGE = "out-of-usage";
export declare const OUT_OF_USAGE_EVENT: {
    id: string;
    says: string;
    state: "attention";
};
/** How long a limit with no known reset stands: then the agent may be tried again, and says so anew if it is still out. */
export declare const UNKNOWN_RESET_MS: number;
/** A limit that stands: when it was met, and when it is over (ms). `guessed`: the program named no reset. */
export interface UsageLimit {
    since: number;
    until: number;
    guessed?: boolean;
}
export interface UsageLimitsPort {
    now(): number;
    /** A conversation's limit began, moved or ended: say the activity list again. */
    changed(project: string): void;
    /** Where the conversation is filed, as its other rows say it. */
    place(project: string, session: string): ActivityRow['place'] | undefined;
    /** The row's words, which name the agent. `until` is null when the program named no reset. */
    says(until: number | null): {
        label: string;
        detail: string;
    };
    /** Kept with the conversation's record, for a module whose program does not say it again after a restart; null when over. */
    keep?(project: string, session: string, limit: UsageLimit | null): void;
}
export declare class UsageLimits {
    private readonly port;
    private readonly held;
    private timer;
    constructor(port: UsageLimitsPort);
    /**
     * The program said this conversation is out of usage. `at` is when it happened, not when it was read; `until` is when
     * it resets, null when that was not said. A limit already standing keeps its start, and its reset when none is named now.
     */
    met(project: string, session: string, at: number, until: number | null): void;
    /** The program showed at `at` that this conversation has usage again. */
    clear(project: string, session: string, at: number): void;
    /** The span as the module worked it out itself, or read it back from its record: replaces what stood. */
    set(project: string, session: string, limit: UsageLimit | null): void;
    /** The conversation's limit, while it stands. */
    of(project: string, session: string): UsageLimit | null;
    /** The Inbox rows of the limits that stand, of one project or all. */
    rows(project?: string): ActivityRow[];
    /**
     * The module's whole list as the host is told it: the limits that stand first, so a full list never cuts one (the host
     * closes what is left out, and would take the limit for over), then `rows`, without a limited conversation's own row
     * (its id is the session's). Its questions stay. Pass `rows` uncut: this is where the list is cut.
     */
    list(rows: readonly ActivityRow[], project?: string): ActivityRow[];
    /** The module stops: nothing is said, and what was kept stays kept. */
    end(): void;
    private put;
    /** One timer, for the first reset to come; none while nothing stands. */
    private arm;
    private over;
}
