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
/** A conversation an id leads to: itself when top-level, its parent's conversation for a sub-agent's, or `orphan` when that cannot be found here. */
export type Top = {
    id: string;
} | {
    orphan: string;
};
/** Whose a sub-agent's conversation is: the conversation that spawned it, and its root, when the program says them. */
export interface Lineage {
    parent: string | null;
    root: string | null;
}
/**
 * What the module's program says of a recorded id: `undefined` when it holds no record of it, `null`
 * when it is a top-level conversation, its `Lineage` when it is a sub-agent's (both null: one whose
 * parent is not said).
 */
export type LineageOf = (id: string) => Promise<Lineage | null | undefined>;
/** How many parents up a sub-agent's conversation is looked for. */
export declare const MOST_DEPTH = 8;
/**
 * The top-level conversation `id` belongs to: `id` itself when it is one, the conversation that
 * spawned it when it is a sub-agent's (its root when that has a record, else up its parents), or
 * `orphan` when it is a sub-agent's whose parent has no record here. Null when `id` itself has none.
 */
export declare function topOf(id: string, lineageOf: LineageOf, most?: number): Promise<Top | null>;
/** The conversation an id settles as: its top-level conversation, or null for none here (no record, or an orphan). */
export declare function settledTop(id: string, lineageOf: LineageOf): Promise<string | null>;
/** The close code a view is ended with when what a place recorded is a sub-agent's whose parent is not here. */
export declare const CLOSED_ORPHANED = 4410;
/** Said then: what it was, and what to do. A close reason: at most 123 bytes. */
export declare const ORPHANED = "This was a helper agent inside a conversation that is not on this computer. Start a new conversation.";
