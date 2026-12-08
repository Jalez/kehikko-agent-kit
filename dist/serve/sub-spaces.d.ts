import { type SpaceNode } from 'kehikot-module-protocol';
/** How many sub-spaces are named, at most; more are counted, and my_place lists them all. */
export declare const SUB_SPACES_MOST = 12;
/** What a space's own conversation does while its sub-spaces do the work: the same words at every depth. */
export declare const OWN_WORK = "this conversation plans, splits, hands out, reviews and integrates";
/** The skill that says how to structure sub-spaces (Kehikot's own, given to every agent module); the rule's details are there, not here. */
export declare const STRUCTURE_SKILL = "kehikko-structure-spaces";
/**
 * The line a conversation in `space` (ids, root first; `[]` is Root) is told at its start: its sub-spaces with
 * their paths and where work that belongs to one goes, or, with none, that a part the work needs gets a
 * sub-space proposed with `edit_space` rather than being done here. Null when it cannot be said: no tree (an
 * older host, or none answered) or a space the tree no longer has; my_place says it then.
 */
export declare function subSpacesNote(tree: readonly SpaceNode[] | null | undefined, space: readonly string[], hostDoor?: string | null): string | null;
