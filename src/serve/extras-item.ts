import { activityPlace } from './needs-you.js'
import type { Place, Kehikko } from '../page/place.js'

/**
 * The Inbox item that says a place holds more than its one conversation (the module's own report, `activity.set`;
 * never host state). The same in every agent module.
 *
 * A place opens its own conversation and nothing else (`page/open-step`). Every other conversation listed there —
 * one a person typed `/kehikot-here` in, one moved in, one left from before — is said here, in plain words, with what
 * each one is: its title, whether it is working, waiting for the person or idle, and when it was last active. The
 * item goes to the place, where the module's page lists the same conversations with a Delete beside each
 * (`page/others-here`).
 *
 * It is said, never asked: `done`, low (Jalez/kehikko#1113). Keeping several conversations is no decision, and a
 * leftover one waits on nobody, so it never counts in Needs you. A finished item the person does not go to leaves
 * for Earlier after a day; the module's page keeps the list with its Delete buttons for as long as they are there.
 *
 * Runs Kehikot started for the space leave by themselves once they end done and idle (`record/runs`), so a place
 * whose only extras are runs still going says nothing: the item is for what will not go away on its own. When it is
 * said, a run still going is named in it too, so the count is the count the page shows.
 */

export interface Extra {
  id: string
  title: string
  lastActive: number | null
  doing: 'working' | 'needs-you' | null
  /** A run Kehikot started for the space, still listed because it is not done. */
  run: boolean
}

/** The item's id for a place: never a session id, so a host's Go to it opens the place, not one conversation. */
export const extrasItemId = (key: string): string => `others-here:${key}`

/** How long ago, in a few words. */
export function agoWords(at: number, now: number): string {
  const minutes = Math.max(0, Math.round((now - at) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} h ago`
  return `${Math.round(hours / 24)} days ago`
}

const DETAIL = 200
const LABEL = 120
const clip = (text: string, most: number) => (text.length <= most ? text : `${text.slice(0, most - 1).trimEnd()}…`)

/** One extra in words: “title” · working · 2 h ago. */
export function extraWords(one: Extra, now: number): string {
  const doing = one.doing === 'working' ? 'working' : one.doing === 'needs-you' ? 'waiting for you' : 'idle'
  const when = one.lastActive ? ` · ${agoWords(one.lastActive, now)}` : ''
  return `“${clip(one.title || 'No prompt yet', 48)}” · ${one.run ? 'a run for this space, ' : ''}${doing}${when}`
}

/**
 * The item, or null when there is nothing to say: no extras, or only runs still going.
 * `since` is when the oldest extra that will not leave by itself was listed here: the same extras said again are the
 * same item, never news.
 */
export function extrasItem(o: {
  key: string
  place: (Partial<Place> & { kehikko?: Kehikko | null }) | null
  /** What a person calls the place ("UI improvements", "Root"). */
  name: string
  extras: readonly Extra[]
  since: number
  project: string
  now: number
}): { id: string; state: 'done'; label: string; detail: string; since: number; priority: 'low'; place?: NonNullable<ReturnType<typeof activityPlace>>; project: string } | null {
  if (!o.extras.some((one) => !one.run)) return null
  const n = o.extras.length
  const place = activityPlace(o.place)
  return {
    id: extrasItemId(o.key),
    state: 'done',
    label: clip(`${o.name} has ${n} other conversation${n === 1 ? '' : 's'} besides its own — its page lists ${n === 1 ? 'it' : 'them'} to delete`, LABEL),
    detail: clip(o.extras.map((one) => extraWords(one, o.now)).join('; '), DETAIL),
    since: o.since,
    priority: 'low',
    ...(place ? { place } : {}),
    project: o.project,
  }
}
