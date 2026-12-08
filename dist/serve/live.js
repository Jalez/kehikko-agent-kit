/**
 * What a conversation is doing now, worked out — never stored. The same function in every agent module, from
 * what its program says now and what the person has done (agent-kit#3):
 *
 * - **The program's own words win.** A hook, a status report or an OSC event says `working`, `needs-you` or
 *   `finished`; what is read off its terminal is an input only when the program said nothing.
 * - **No question before a first turn.** A conversation at an empty prompt has asked nothing: `needs-you`
 *   from one that has never worked or finished is not taken, and the state stays what it was.
 * - **Working or finishing is a turn,** kept (`turned`, the kit's restart state) so that holds after a restart.
 * - **Seen is the person's act:** on screen now, or — for a question — looked at before and kept (`looked`).
 *   Moving on from a question clears what was looked at; that is the module's write.
 */
/**
 * The conversation's state from what it was and what is said now: null when nothing changes (no word at all,
 * or a question before a first turn, which is not taken).
 */
export function liveState(was, input) {
    const now = input.said ?? input.screen ?? null;
    if (now === null || now === was)
        return null;
    if (now === 'needs-you' && !input.turned)
        return null;
    const turned = input.turned || now === 'working' || now === 'finished';
    return { state: now, turned, seen: input.looking || (now === 'needs-you' && input.looked) };
}
