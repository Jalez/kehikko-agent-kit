import { LIMITS, oneLine, type ActivityItem, type ActivityQuestion } from 'kehikot-module-protocol'

import { isKehikkoKey, spaceOf, type Kehikko, type Place } from '../page/place.js'

/*
 * What a session that needs the person says in the Inbox (Jalez/kehikko#561), the same in every agent
 * module:
 *
 *  - its PLACE, always: the space it belongs to by its whole path (`space`, at any depth) with the epic and
 *    the depth-2 space an older host reads, and the kehikko it was opened on. Root, the whole project, is a space
 *    like any other: `space: []` (protocol 2.142.0). The host goes there, and opens that session there, on
 *    Go to it; it never guesses. Only a session with no place at all sends none and says so in words: "not
 *    placed in a space".
 *  - what it is WAITING FOR, in words: the permission it asks for (the tool, and the command when there is
 *    one), or its question. A module that truly cannot tell says "can't tell what it's waiting for", never a
 *    generic pair of guesses.
 *
 * The words come from what the session reported; the host draws them as text. Pure: the module passes in
 * what its program said.
 */

/** Said of a session that has no place at all: the Inbox has nowhere to take the person for it. */
export const NOT_PLACED = 'not placed in a space'

/** Said when the module cannot tell what its session waits for. Never a guess at which. */
export const CANT_TELL = 'can’t tell what it’s waiting for'

/** The protocol's place of an activity item (`placeSchema`), as this file builds it. */
export type ActivityPlace = NonNullable<ActivityItem['place']>

/** How many parts a place may name (`LIMITS.PLACE_PARTS`). */
const PLACE_PARTS = 16

/**
 * The place a session's item carries: the space by its whole path, root first (`space`; its first id is the
 * `epic`), the depth-2 space as `parts` for a host that reads epics and parts, and the kehikko's key when it
 * was opened on one. A session in Root, the whole project, says Root as every space reference does: `space: []`
 * with no epic or parts (protocol 2.142.0; the protocol's client leaves it out for a host that does not take
 * it). Null only for no place: the item then says `NOT_PLACED`.
 *
 * `parts` the place picked in its epic (an older place) are kept when there is no deeper space, up to the
 * protocol's limit.
 */
export function activityPlace(place: (Partial<Place> & { kehikko?: Kehikko | null }) | null | undefined): ActivityPlace | null {
  if (!place) return null
  const space = spaceOf(place)
  const epic = space[0]
  const kehikko = place.kehikko && 'key' in place.kehikko && isKehikkoKey(place.kehikko.key) ? place.kehikko.key : null
  if (epic === undefined) return { space: [], ...(kehikko ? { kehikko } : {}) }
  const picked = space.length === 1 ? (place.parts ?? []).filter((id) => id !== epic) : space.slice(1, 2)
  return {
    epic,
    ...(picked.length > 0 && picked.length <= PLACE_PARTS ? { parts: [...picked] } : {}),
    space: [...space],
    ...(kehikko ? { kehikko } : {}),
  }
}

/** What a session waits for, as its program reported it. Absent fields are not known. */
export interface Waiting {
  /** A permission it asks for: the tool, in the program's own words, and the command or path it would run on. */
  permission?: { tool: string; command?: string | null }
  /** A question it asked the person. */
  question?: string | null
}

const clip = (text: string, most: number): string => (text.length <= most ? text : `${text.slice(0, most - 1).trimEnd()}…`)

/** What it waits for, in words: the permission's tool and command, else the question, else `CANT_TELL`. */
export function waitingWords(waiting: Waiting | null | undefined): string {
  const tool = oneLine(waiting?.permission?.tool ?? '')
  if (tool) {
    const command = oneLine(waiting?.permission?.command ?? '')
    return `waiting for your permission to use ${tool}${command ? `: ${command}` : ''}`
  }
  const question = oneLine(waiting?.question ?? '')
  if (question) return `asks: ${question}`
  return CANT_TELL
}

/**
 * The item's `detail` for a session that needs the person: what it waits for, and `NOT_PLACED` when it
 * has no place at all (Root is a place). Clipped to the protocol's limit, never refused for its length.
 */
export function needsYouDetail(waiting: Waiting | null | undefined, place: ActivityPlace | null): string {
  return clip([waitingWords(waiting), place ? '' : NOT_PLACED].filter(Boolean).join(' · '), LIMITS.ACTIVITY_DETAIL)
}

/**
 * The item's question (protocol 2.55.0, 2.120.0): what it waits for, to be answered in the session itself,
 * so the Inbox offers Go to it to that session. Null when it cannot tell (the detail says so), or the session
 * has no id yet.
 */
export function needsYouQuestion(waiting: Waiting | null | undefined, to: { module: string; session: string | null | undefined }): ActivityQuestion | null {
  const said = waitingWords(waiting)
  if (said === CANT_TELL || !to.session) return null
  return { text: clip(said, LIMITS.ACTIVITY_QUESTION), to: { module: to.module, session: to.session } }
}
