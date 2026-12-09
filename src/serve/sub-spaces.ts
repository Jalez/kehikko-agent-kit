import { PARENT_TOOL_NAMES, ROOT_SPACE_NAME, nodeOf, oneLine, spaceSaid, type SpaceNode } from 'kehikot-module-protocol'

/*
 * Sub-space-driven work (Jalez/kehikko#579), said in a conversation's first context the same in every agent
 * module and at every depth, Root included: a space hands work to its sub-spaces whenever the work belongs to
 * one, and its own conversation plans, splits, hands out, reviews and integrates. The protocol's notes say how
 * a conversation works through the tree (`spacesWorkLine`); this says WHICH sub-spaces this conversation has,
 * by their paths, so it can hand work out without asking first, and what to do when the work needs a part that
 * has none.
 *
 * Pure: the module asks the host for the project's tree (`spaces.tree`, `spaces:read`) and passes it in with
 * the conversation's space (`spaceOf` of its place). Nothing here asks a host.
 */

/** How many sub-spaces are named, at most; more are counted, and my_place lists them all. */
export const SUB_SPACES_MOST = 12

/** What a space's own conversation does while its sub-spaces do the work: the same words at every depth. */
export const OWN_WORK = 'this conversation plans, splits, hands out, reviews and integrates'

/** The skill that says how to structure sub-spaces (Kehikot's own, given to every agent module); the rule's details are there, not here. */
export const STRUCTURE_SKILL = 'kehikko-spaces'

const [START] = PARENT_TOOL_NAMES

/** A space in words, by its names and its path of ids; Root as itself. */
function where(node: { ids: readonly string[]; path: readonly { id: string; name?: string }[] }): string {
  return node.ids.length ? `${oneLine(spaceSaid(node.path), 200)} (${node.ids.join('/')})` : `${ROOT_SPACE_NAME} (the whole project)`
}

/**
 * The line a conversation in `space` (ids, root first; `[]` is Root) is told at its start: its sub-spaces with
 * their paths and where work that belongs to one goes, or, with none, that a part the work needs gets a
 * sub-space proposed with `edit_space` rather than being done here. Null when it cannot be said: no tree (an
 * older host, or none answered) or a space the tree no longer has; my_place says it then.
 */
export function subSpacesNote(tree: readonly SpaceNode[] | null | undefined, space: readonly string[], hostDoor: string | null = null): string | null {
  if (!tree) return null
  const node = nodeOf(tree, [...space])
  if (!node) return null
  const door = `the ${hostDoor || 'kehikko'} MCP server`
  const how = `How to shape sub-spaces into an ordered chain to done, link them and hand them out: the ${STRUCTURE_SKILL} skill.`
  if (!node.children.length) {
    return (
      `Sub-space-driven work: ${where(node)} has no sub-spaces yet. When work needs parts of its own, propose them as sub-spaces with edit_space on ${door} `
      + `(an ordered chain, each following the one before) and hand each out with ${START}, rather than doing them here; a small fix can stay here. ${how}`
    )
  }
  const named = node.children.slice(0, SUB_SPACES_MOST).map((child) => `“${oneLine(child.name, 80) || child.id}” (${child.ids.join('/')})`)
  const more = node.children.length > SUB_SPACES_MOST ? `, and ${node.children.length - SUB_SPACES_MOST} more (my_place lists them all)` : ''
  return (
    `Sub-space-driven work: ${where(node)} has ${node.children.length === 1 ? 'one sub-space' : `${node.children.length} sub-spaces`}: ${named.join(', ')}${more}. `
    + `Work that belongs to one of them goes there: ${START} with its path on ${door}, or send_message to its live conversation; ${OWN_WORK}. ${how}`
  )
}
