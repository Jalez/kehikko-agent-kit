/**
 * A conversation's turns in its step's record (protocol 2.124.0, `record.add`): what the person said as a
 * `said` row, what the agent did as a `did` row, one line each, for a conversation started for a step.
 *
 * The same way in every agent module. What differs is passed in:
 *
 *  - when a turn ends: the module hears it by its own means (its program's `Stop`, its own event), and
 *    hands over the `TurnEnd` it already made for the Inbox (`turnEnd`). The `did` row is said from
 *    that alone: what the agent declared with `tell_finished` (its own few words), or how the turn ended.
 *    Never a transcript, never a tool's output.
 *  - the person's words: the latest prompt as the program's own record says it, when the module reads
 *    one; `null` when its program keeps none the module can read. Then there is no `said` row, and the
 *    record still has the agent's line for every turn.
 *  - the step: what the HOST's place answer says the conversation was started for (`placeOf`, from the
 *    host's own record of the start), never the module's record alone. No step, no row.
 *  - `record.add` itself (`add`): the module's server asks the host, with the conversation's place token,
 *    so the host stamps the conversation and adds the row only to that token's own step.
 *
 * Summaries, never transcripts: one line of at most `RECORD_LINE` characters, with nothing hidden in it;
 * `more` holds at most a few further lines. An address is left out (a row never carries one), and so is a
 * folder outside the project (one inside it is said relative to it), and anything that looks like a key,
 * a token or a password.
 *
 * Throttled: rows are added when a turn ends, one `said` and one `did` per turn. Turns that end within
 * `gapMs` of the last ones added are held and added together when the gap has passed: the latest end is
 * the line, the earlier ones go under it. So a burst — a turn sent back, background work waking the
 * conversation again and again — is one row, never a row per event.
 *
 * An older host, one that does not answer `record.add`: nothing is said and nothing fails; it is not
 * asked again for `OLDER_HOST_MS`. A step the host no longer knows, or a token it will not take for the
 * step, ends that conversation's rows. A host that does not answer drops that turn's rows: nothing is
 * retried.
 *
 * Pure apart from the clock and a timer, both of which may be passed in. No program in it.
 */
import { type TurnEnd } from 'kehikot-module-protocol';
import type { askHost, hostPlace } from 'kehikot-module-protocol/serve';
/** The longest `text` of a row: the protocol's `LIMITS.RECORD_TEXT` (2.124.0), spelled here because this package's floor is older. */
export declare const RECORD_LINE = 200;
/** How many further lines `more` holds at most. */
export declare const MORE_LINES = 3;
/** Turns ending closer together than this are added as one (`TurnRecorder`). */
export declare const TURN_GAP_MS = 10000;
/** How long an older host is left unasked once it said it does not answer `record.add`. */
export declare const OLDER_HOST_MS: number;
/** A step as the protocol keys one (`taskStepSchema`). */
export interface RecordStep {
    module: string;
    epic: string;
    id: string;
}
/** What a row says: the protocol's `recordEntrySchema`, as far as a turn fills it. */
export interface TurnEntry {
    kind: 'said' | 'did';
    text: string;
    more?: string;
    person?: true;
}
/** What `record.add` came to, in the shape `askHost` answers it. */
export type RecordAsked = {
    ok: true;
    data: {
        outcome: 'added' | 'unknown' | 'declined';
        id?: string | null;
        why?: string;
    };
} | {
    ok: false;
    why: string;
    reason?: string;
    declined?: string;
};
/**
 * Text made fit to be told: no address, no folder outside `project` (one inside it is said relative to
 * it), nothing that looks like a secret. Line breaks are kept; `summaryLine` makes it one line.
 */
export declare function redact(text: string, project?: string | null): string;
/** A summary line of what somebody said or did: its first line with words, made fit (`redact`), at most `RECORD_LINE`. Empty for none. */
export declare function summaryLine(text: string, project?: string | null): string;
/** The person's words as a `said` row: the first line, and at most `MORE_LINES` more under it. Null when there are none. */
export declare function saidEntry(words: string | null | undefined, project?: string | null): TurnEntry | null;
/** What the agent's turn came to, in one line: what it declared it finished, the question it asked, or how it ended. */
export declare function didLine(end: Pick<TurnEnd, 'event' | 'label' | 'detail'>, project?: string | null): string;
/** The agent's turn as a `did` row. */
export declare function didEntry(end: Pick<TurnEnd, 'event' | 'label' | 'detail'>, project?: string | null): TurnEntry;
/** A place as the host answers it for a token, as far as the record needs: its project folder and its step. */
export interface TurnPlace {
    project: string;
    step: RecordStep | null;
}
export interface TurnRecorderOptions {
    /**
     * The place the HOST says the token's conversation is at (`hostPlace` of `/serve`): `step` is from its
     * own record of the start. Null when no host answered.
     */
    placeOf(token: string): Promise<TurnPlace | null>;
    /** `record.add` with these params, about this project, as the module's server asks it (`askHost`). Never throws. */
    add(project: string, params: Record<string, unknown>): Promise<RecordAsked>;
    now?: () => number;
    gapMs?: number;
    /** Timers, for a test. */
    later?: (run: () => void, ms: number) => unknown;
    cancel?: (timer: unknown) => void;
}
/** A turn that ended, as the module heard it. */
export interface TurnHeard {
    /** The conversation's place token: the authority the host adds the row by. */
    token: string;
    /** How the turn ended, as `turnEnd` said it for the Inbox. */
    end: Pick<TurnEnd, 'event' | 'label' | 'detail'>;
    /**
     * The person's latest words in the conversation, as the program's own record says them; null when the
     * module cannot read them. A function is read only when the rows are added, and only for a conversation
     * that has a step: a conversation started for none costs no read.
     */
    words?: string | null | (() => Promise<string | null>);
}
/**
 * Adds each turn of a conversation started for a step to that step's record. One per module process;
 * `turn` when a turn ends, `forget` when the conversation's run ends. Never throws, never waits on the
 * caller.
 */
export declare class TurnRecorder {
    private readonly options;
    private readonly conversations;
    private readonly places;
    private olderUntil;
    private readonly now;
    private readonly gap;
    private readonly later;
    private readonly cancel;
    constructor(options: TurnRecorderOptions);
    /** A turn of `conversation` ended. Its rows are added now, or with the next ones after the gap. */
    turn(conversation: string, heard: TurnHeard): void;
    /** The conversation's run ended: what is held is added now, and it is forgotten. */
    forget(conversation: string): Promise<void>;
    /** Everything held is added now (a test, or the process stopping). */
    settle(): Promise<void>;
    /** Words heard, unless they are the ones said last or already held. */
    private hear;
    private drop;
    private schedule;
    private flush;
    private add;
    /** The host's place for a token. A step is the start's, never added later, so one answer is kept. */
    private placeOf;
}
/** What `stepRecorder` asks of the module: its id, and the protocol's two host calls, from the module's own import. */
export interface StepHost {
    module: string;
    hostPlace: typeof hostPlace;
    askHost: typeof askHost;
}
/**
 * A conversation started for a step adds each of its turns to that step's record (protocol 2.124.0,
 * `record.add`), the same way in every agent module: the person's words as a `said` row where the module
 * can read them from its program's own record, and what the agent's turn came to as a `did` row, from the
 * turn's end the module already says in the Inbox. One summary line each, never a transcript or a tool's
 * output; throttled, so a burst is one row per turn.
 *
 * The step is what the HOST's place answer says for the conversation's token (`hostPlace`, from its own
 * record of the start); the row goes with that token, so the host adds it only to that step. An older
 * host that does not answer `record.add` is not told anything and nothing fails. `env` and `fetch` are
 * for a test; the host's address is otherwise the module's environment, read by the protocol.
 */
export declare function stepRecorder(host: StepHost, options?: {
    env?: Record<string, string | undefined>;
    fetch?: typeof globalThis.fetch;
} & Partial<Pick<TurnRecorderOptions, 'now' | 'gapMs' | 'later' | 'cancel'>>): TurnRecorder;
