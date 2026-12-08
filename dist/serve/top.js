/**
 * A sub-agent's conversation is never one of its own: it belongs to the conversation that spawned it.
 * The same rule in every agent module, applied where an id comes in (a hook, a lock, a list, the
 * record) AND where a conversation is settled or resumed, so a sub-agent's id is never resumed as
 * itself and never filed as a place's conversation.
 *
 * What differs is how a program says whose a conversation is: the module fills `Lineage` from its
 * program's session metadata (a parent thread id, a root id, a parent session id). A program whose
 * sub-agents share the parent's id says every recorded id is top-level.
 */
/** How many parents up a sub-agent's conversation is looked for. */
export const MOST_DEPTH = 8;
/**
 * The top-level conversation `id` belongs to: `id` itself when it is one, the conversation that
 * spawned it when it is a sub-agent's (its root when that has a record, else up its parents), or
 * `orphan` when it is a sub-agent's whose parent has no record here. Null when `id` itself has none.
 */
export async function topOf(id, lineageOf, most = MOST_DEPTH) {
    let now = id;
    const seen = new Set();
    for (let depth = 0; depth <= most; depth += 1) {
        const sub = await lineageOf(now).catch(() => undefined);
        if (sub === undefined)
            return now === id ? null : { orphan: id };
        if (sub === null)
            return { id: now };
        seen.add(now);
        const root = sub.root && !seen.has(sub.root) && (await lineageOf(sub.root).catch(() => undefined)) !== undefined ? sub.root : null;
        const next = root ?? (sub.parent && !seen.has(sub.parent) ? sub.parent : null);
        if (!next)
            return { orphan: id };
        now = next;
    }
    return { orphan: id };
}
/** The conversation an id settles as: its top-level conversation, or null for none here (no record, or an orphan). */
export async function settledTop(id, lineageOf) {
    const top = await topOf(id, lineageOf);
    return top && 'id' in top ? top.id : null;
}
/** The close code a view is ended with when what a place recorded is a sub-agent's whose parent is not here. */
export const CLOSED_ORPHANED = 4410;
/** Said then: what it was, and what to do. A close reason: at most 123 bytes. */
export const ORPHANED = 'This was a helper agent inside a conversation that is not on this computer. Start a new conversation.';
