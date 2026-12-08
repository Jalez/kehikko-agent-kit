/**
 * What a person answered about a conversation another process has open ("Open a copy anyway",
 * "Leave it"), by project and conversation, kept across reloads and restarts of the page, so a
 * place whose conversation is open in a terminal asks once, not on every visit. The same in every
 * agent module; only the words of the rows are a program's.
 *
 * Each answer names the other process (its pid and when it started, as the program said), so it
 * stands while that same process has the conversation and no longer: a new process, or none, and the
 * place goes its usual way again. Nothing about the other process is ever done with this; it is only
 * compared with what the program says. Kept in `localStorage` under a name the module gives; every
 * access is in a `try`, so a page without storage asks as before.
 */
/** A stored answer, or null for anything that is not one. */
export const readAnswered = (stored) => {
    const one = stored;
    if (!one || typeof one !== 'object' || (one.answer !== 'copy' && one.answer !== 'leave'))
        return null;
    if (typeof one.pid !== 'number' || !Number.isInteger(one.pid) || one.pid <= 0)
        return null;
    if (one.since !== null && one.since !== undefined && typeof one.since !== 'number')
        return null;
    return { answer: one.answer, pid: one.pid, since: one.since ?? null };
};
/** The answer to keep for `there`, or null when there is no process to tie it to (a background one, or the program did not say which). */
export function answerFor(answer, there) {
    if (!there || there.kind === 'background' || !there.pid)
        return null;
    return { answer, pid: there.pid, since: there.since ?? null };
}
/** Whether `answered` was given about the very process that has the conversation now: the same pid, started at the same time. */
export function stillAnswered(answered, there) {
    return Boolean(answered && there && there.kind !== 'background' && there.pid === answered.pid && (there.since ?? null) === answered.since);
}
function storage() {
    try {
        return typeof localStorage === 'undefined' ? null : localStorage;
    }
    catch {
        return null;
    }
}
/** The answers kept under `name` (the module's own, e.g. `kehikot.<module>.elsewhere`), one entry per scope (a project). */
export function answers(name) {
    const load = (scope) => {
        const found = {};
        try {
            const raw = storage()?.getItem(`${name}:${scope}`);
            const parsed = raw ? JSON.parse(raw) : null;
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
                return found;
            for (const [session, stored] of Object.entries(parsed)) {
                const one = readAnswered(stored);
                if (one)
                    found[session] = one;
            }
        }
        catch {
            /* Nothing kept. */
        }
        return found;
    };
    return {
        read: (scope, session) => load(scope)[session] ?? null,
        keep(scope, session, value) {
            const all = load(scope);
            if (value)
                all[session] = value;
            else if (!(session in all))
                return;
            else
                delete all[session];
            try {
                if (Object.keys(all).length)
                    storage()?.setItem(`${name}:${scope}`, JSON.stringify(all));
                else
                    storage()?.removeItem(`${name}:${scope}`);
            }
            catch {
                /* No room: it is asked again next time, as before. */
            }
        },
    };
}
/**
 * What a place shows for a conversation another process has, given what was answered: `ask` the
 * question, `left` the quiet line after "Leave it", or `copy` (open a copy, as answered). An answer
 * about another process, or none, asks.
 */
export function elsewhereStep(answered, there) {
    if (!stillAnswered(answered, there))
        return 'ask';
    return answered.answer === 'leave' ? 'left' : 'copy';
}
