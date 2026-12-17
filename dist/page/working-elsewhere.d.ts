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
export declare const WORKING_ELSEWHERE = "working-elsewhere";
/** One of the place's conversations, as far as this reads it. */
export interface WorkingRow {
    id: string;
    label: string;
    /** What it is doing, as the list said: `working` is the one this is about. */
    state?: string | null;
    lastActive?: number | null;
}
/** What the feed said since the list was read, by session: its state and when it took it. */
export type LiveStates = Readonly<Record<string, {
    state: string | null;
    since?: number;
} | undefined>>;
/**
 * The place's conversations that are working now, other than the one on screen: the most recently active
 * first. A state the feed said wins over the one the list was read with.
 */
export declare function workingElsewhere(rows: readonly WorkingRow[], viewing: string | null, live?: LiveStates): WorkingRow[];
/** What the row says: how many others are working, in words where it has room and as the count where it is narrow. */
export declare function workingSignal(count: number): {
    words: string;
    short: string;
};
/**
 * What a press does, as the tooltip and the accessible name say it: which conversation it puts on screen. How
 * many are working is the signal's to say, and the View menu lists them all.
 */
export declare function workingLabel(first: WorkingRow, untitled: string): string;
/** The header item, as a module declares it: a run with a signal, or nothing while no other is working. */
export interface WorkingItem {
    kind: 'run';
    id: typeof WORKING_ELSEWHERE;
    label: string;
    icon: 'activity';
    signal: {
        words: string;
        short: string;
    };
    pinned: true;
}
export declare function workingItem(rows: readonly WorkingRow[], viewing: string | null, live: LiveStates, untitled: string): WorkingItem[];
/**
 * A press on it: the conversation to put on screen, worked out again at the press (the list may have moved
 * since it was declared), or the sentence that says why there is none.
 */
export declare function workingPress(rows: readonly WorkingRow[], viewing: string | null, live?: LiveStates): {
    open: string;
} | {
    why: string;
};
