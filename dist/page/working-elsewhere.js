/**
 * Working elsewhere: the header's signal that ANOTHER conversation of this place is working while the person
 * looks at this one (Jalez/kehikko#1083). An idle conversation is restored when a person comes back to a space,
 * and one an orchestrator started there may be working behind the View menu, unseen; work was nearly handed
 * out twice that way.
 *
 * So the header says it, in text, at every width: a run with the protocol's `signal` (2.197.0) — "1 other
 * working", "2 others working" where the header has room, the count where it is narrow — which a host draws
 * in the container's header row however narrow, ahead of the name. One press puts the working conversation on screen; nothing changes on screen until then. With
 * more than one working, the press takes the most recently active, and the View menu lists them all. It is
 * declared from the same list and live states the header already uses, so it comes on entering the space,
 * follows each state as it changes, and goes when none is working but the one on screen.
 *
 * The run is also `pinned`: a host before 2.197.0 strips `signal` and draws it as a pinned button where it has
 * the room, and in the Run menu where it has not. No agent presses it: it is the person's look.
 *
 * The same in every agent module. Pure: what is passed in is all it reads.
 */
/** The run's id. */
export const WORKING_ELSEWHERE = 'working-elsewhere';
/** The protocol's limits (`HEADER_LABEL`, `HEADER_SIGNAL`, `HEADER_SIGNAL_SHORT`). */
const LABEL = 48;
const SIGNAL = 24;
const SHORT = 4;
const cut = (text, most) => (text.length > most ? `${text.slice(0, Math.max(1, most - 1)).trimEnd()}…` : text);
/**
 * The place's conversations that are working now, other than the one on screen: the most recently active
 * first. A state the feed said wins over the one the list was read with.
 */
export function workingElsewhere(rows, viewing, live = {}) {
    const now = (row) => (Object.hasOwn(live, row.id) ? (live[row.id]?.state ?? null) : (row.state ?? null));
    const when = (row) => Math.max(row.lastActive ?? 0, (Object.hasOwn(live, row.id) ? live[row.id]?.since : 0) ?? 0);
    return rows.filter((row) => row.id !== viewing && now(row) === 'working').sort((a, b) => when(b) - when(a));
}
/** What the row says: how many others are working, in words where it has room and as the count where it is narrow. */
export function workingSignal(count) {
    return { words: cut(count === 1 ? '1 other working' : `${count} others working`, SIGNAL), short: count > 999 ? '999+' : String(count).slice(0, SHORT) };
}
/**
 * What a press does, as the tooltip and the accessible name say it: which conversation it puts on screen. How
 * many are working is the signal's to say, and the View menu lists them all.
 */
export function workingLabel(first, untitled) {
    const room = LABEL - 'Switch to “”, working'.length;
    return `Switch to “${cut(first.label || untitled, room)}”, working`;
}
export function workingItem(rows, viewing, live, untitled) {
    const working = workingElsewhere(rows, viewing, live);
    const first = working[0];
    if (!first)
        return [];
    return [{ kind: 'run', id: WORKING_ELSEWHERE, label: workingLabel(first, untitled), icon: 'activity', signal: workingSignal(working.length), pinned: true }];
}
/**
 * A press on it: the conversation to put on screen, worked out again at the press (the list may have moved
 * since it was declared), or the sentence that says why there is none.
 */
export function workingPress(rows, viewing, live = {}) {
    const first = workingElsewhere(rows, viewing, live)[0];
    return first ? { open: first.id } : { why: 'No other conversation here is working now.' };
}
