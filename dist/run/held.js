/**
 * What a restart of the module would end now (protocol 2.195.0, `GET HELD_PATH`): the module's own runs, as the
 * protocol's one rule (`heldOf`) counts them. The host puts a waiting update in once none is busy, so what is said
 * here must never call a run idle that a restart would take something from.
 */
import { heldOf } from 'kehikot-module-protocol';
/** How long one whose state is not known is left alone after it last moved: it may be on its way into a turn. */
export const UNUSED_AFTER_MS = 60_000;
/** One run, as the rule reads it. A state it does not know is left not known, which is busy. */
export function heldRun(run, port) {
    if (run.joined)
        return { outlives: true };
    if (run.what !== 'session')
        return {};
    const { state } = port.standing(run);
    const typed = state === 'typing' || run.prompt.chars > 0;
    /* Opened or resumed, and nothing typed or sent in it since: its program said nothing of itself yet, and there is nothing to lose. */
    const unused = state === 'unknown' && !run.touched && !run.prompt.sentAt && !port.holds(run) && port.now() - run.stirredAt >= UNUSED_AFTER_MS;
    if (state === 'asks')
        return { working: false, waits: true };
    if (state === 'idle' || typed || unused)
        return { working: false, typed, waking: run.background || 0 };
    return state === 'busy' ? { working: true } : {};
}
/** What a restart of the module would end now. */
export function heldNow(port) {
    return heldOf([...port.runs()].filter((run) => !run.ended).map((run) => heldRun(run, port)));
}
