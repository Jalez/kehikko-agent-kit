/**
 * What the Runs core says to the host's activity list (the Inbox): a row's shape, its limits, and whether a
 * session's turn is news. The same in every agent module, moved here from each module's `live.ts`. Pure.
 */
import { type ActivityQuestion, type TurnEnd } from 'kehikot-module-protocol';
/**
 * One session as the host's activity list says it (protocol 1.5.0, `activity.set`): the
 * server knows every running session's state, label and place, so it is the one that
 * writes the list, and a page only passes it on. The shape is the protocol's `ActivityItem`.
 */
export interface ActivityRow {
    id: string;
    state: 'working' | 'attention' | 'done';
    label: string;
    place?: {
        epic?: string;
        parts?: string[];
        kehikko?: string;
        space?: string[];
    };
    since: number;
    detail: string;
    /** How pressing it is (protocol 1.7.0): absent is `normal`. */
    priority?: 'urgent' | 'normal' | 'low';
    /**
     * The Inbox event this item is (protocol 2.31.0, research.ts): `research-complete` for a finished
     * turn or subagent that was research. One of the manifest's `events`; absent for none.
     */
    event?: string;
    /** A question the agent asked (protocol 2.55.0): a decision. Answered in the session (2.120.0); the Inbox notifies. */
    question?: ActivityQuestion;
    /** The session the row is about (protocol 2.120.0): one row per conversation in the Inbox, and where Go to it lands. */
    session?: string;
    /** Rows that wait alike are one group (`WAITING`). */
    group?: string;
    /**
     * The folder of the project the session runs in (protocol 1.8.0). A session keeps running
     * when the person switches project, and the page framed now is the one that reports it; a
     * host that files by project puts it under its own, and the protocol's client sends a host
     * that does not only the open project's rows, without it.
     */
    project: string;
}
/** The protocol's limits (`LIMITS.ACTIVITY_*`), spelled here because the server does not import the client. */
export declare const ACTIVITY_ITEMS = 64;
export declare const ACTIVITY_LABEL = 120;
export declare const ACTIVITY_DETAIL = 200;
export declare const ACTIVITY_STATE: {
    readonly working: "working";
    readonly 'needs-you': "attention";
    readonly finished: "done";
};
export declare const ACTIVITY_ORDER: {
    readonly attention: 0;
    readonly working: 1;
    readonly done: 2;
};
export declare const clip: (text: string, most: number) => string;
/**
 * What a finished session's item is (protocol 2.55.0): how its turn ended (`turnEnd`), except that a
 * stall the person had on screen as it happened is no news — they saw it stop — and is the plain
 * finished item. A turn this module did not hear end (an interrupt, a session that does not report, a
 * turn cut short at the keyboard, a conversation read back after a restart) is the plain finished item too.
 */
export declare function endOf(run: {
    turnEnd: TurnEnd | null;
    seen: boolean;
    looking: {
        readonly size: number;
    };
    background: number;
}): TurnEnd;
/**
 * Whether a session that says it is waiting (`needs-you`) needs the person: it has had a turn — the
 * program asked something in a conversation, never at an empty prompt — and nobody has had it on
 * screen since it began to wait. A conversation with no turn yet never needs anyone, and a question
 * the person has seen is theirs to answer when they choose: the Inbox line goes, and does not come
 * back when they look away. Answering, ending the session and a new state all end it as well.
 */
export declare function needsYou(run: {
    state: string | null;
    turned: boolean;
    settled: string | null;
    unsaid?: boolean | undefined;
    seen: boolean;
    looking: {
        readonly size: number;
    };
}): boolean;
