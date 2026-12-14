/**
 * What the Runs core says to the host's activity list (the Inbox): a row's shape, its limits, and whether a
 * session's turn is news. The same in every agent module, moved here from each module's `live.ts`. Pure.
 */
import { STALLED_EVENT } from 'kehikot-module-protocol';
import { hadTurn } from '../record/restart.js';
/** The protocol's limits (`LIMITS.ACTIVITY_*`), spelled here because the server does not import the client. */
export const ACTIVITY_ITEMS = 64;
export const ACTIVITY_LABEL = 120;
export const ACTIVITY_DETAIL = 200;
export const ACTIVITY_STATE = { working: 'working', 'needs-you': 'attention', finished: 'done' };
export const ACTIVITY_ORDER = { attention: 0, working: 1, done: 2 };
export const clip = (text, most) => (text.length <= most ? text : `${text.slice(0, most - 1).trimEnd()}…`);
/**
 * What a finished session's item is (protocol 2.55.0): how its turn ended (`turnEnd`), except that a
 * stall the person had on screen as it happened is no news — they saw it stop — and is the plain
 * finished item. A turn this module did not hear end (an interrupt, a session that does not report, a
 * turn cut short at the keyboard, a conversation read back after a restart) is the plain finished item too.
 */
export function endOf(run) {
    const end = run.turnEnd;
    const waking = run.background || 0;
    const plain = { state: 'done', event: null, label: null, detail: waking > 0 ? `turn ended; ${waking} background task${waking === 1 ? '' : 's'} still running` : 'turn ended', asks: null };
    if (!end)
        return plain;
    if (end.event === STALLED_EVENT && (run.seen || run.looking.size > 0))
        return plain;
    return end;
}
/**
 * Whether a session that says it is waiting (`needs-you`) needs the person: it has had a turn — the
 * program asked something in a conversation, never at an empty prompt — and nobody has had it on
 * screen since it began to wait. A conversation with no turn yet never needs anyone, and a question
 * the person has seen is theirs to answer when they choose: the Inbox line goes, and does not come
 * back when they look away. Answering, ending the session and a new state all end it as well.
 */
export function needsYou(run) {
    return run.state === 'needs-you' && hadTurn(run) && !run.seen && run.looking.size === 0;
}
