/*
 * What a conversation is called, the same in every agent module: in the program's own lists
 * (`sessionName`, `placeName`), and on an Inbox line (`saidName`): its own name, else what tells it from
 * every other one — its folder and branch, a piece of its id, when it started. Never only a word for
 * what kind of thing it is: several of those are rows nobody can tell apart.
 */

/** A folder's last name, whatever separator it is written with. */
const basename = (path: string): string => path.replace(/[\\/]+$/, '').split(/[\\/]/).at(-1) ?? ''

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** A moment, short: `30 Nov 10:43`. */
const moment = (at: number): string => {
  const then = new Date(at)
  return `${then.getDate()} ${MONTHS[then.getMonth()]} ${String(then.getHours()).padStart(2, '0')}:${String(then.getMinutes()).padStart(2, '0')}`
}

/** The group of the rows that only wait, each for its own conversation, for a host to show as one with a count. */
export const WAITING = 'waiting'

/** Words joined as a conversation's name: control characters out, spaces folded, ` · ` between, at most 120 characters. */
export function sessionName(words: readonly (string | null | undefined)[]): string {
  const said = words.map((one) => (one ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' · ')
  return said.replace(/^-+\s*/, '').slice(0, 120)
}

/**
 * The name of a conversation started at a place, from where it belongs: the project's folder, then
 * each step of its space by name (`hippos-portal · Kiosk › Reel`), then the kehikko it was started on.
 * A program that names its conversations is given this; one that does not, never shows it.
 */
export function placeName(projectPath: string, place: { space?: readonly { id: string; name?: string }[]; kehikkoName?: string } | null): string {
  if (!place) return sessionName([basename(projectPath)])
  const space = (place.space ?? []).map((step) => step.name || step.id).join(' › ')
  return sessionName([basename(projectPath), space, place.kehikkoName])
}

/**
 * Whether a label is the name this module gave (`placeName`): the project's folder, alone or before
 * the rest of a place. By its start, not by the place as it is now: a space renamed or a conversation
 * moved since keeps the name it was started under.
 */
export function isPlaceName(label: string, projectPath: string): boolean {
  const folder = sessionName([basename(projectPath || '')])
  return folder !== '' && (label === folder || label.startsWith(`${folder} · `))
}

/**
 * What the Inbox calls a conversation. Kehikot says the project and the place beside every line, so a
 * name that is only those says nothing: its own title instead, or none.
 */
export function inboxLabel(label: string, projectPath: string, title = ''): string {
  return isPlaceName(label, projectPath) ? title : label
}

/**
 * Which end of an id tells conversations apart: `head` for random ids, `tail` for ids made from the
 * time (their heads are the same for every conversation started in one minute). The program's.
 */
export type IdEnd = 'head' | 'tail'

/**
 * What an Inbox line calls a conversation: its own name (`inboxLabel`, with `words` its own title),
 * else its folder and branch (`branch`, else what `branchAt` reads for the folder: the module's, it
 * reads the folder's `.git`), eight characters of its id from `idEnd`, and when it started.
 */
export function saidName(
  one: { label: string; projectPath: string; id: string; words?: string | undefined; branch?: string | undefined; started?: number | null | undefined },
  idEnd: IdEnd,
  branchAt: (folder: string) => string = () => '',
): string {
  const own = inboxLabel(one.label, one.projectPath, one.words).replace(/\s+/g, ' ').trim()
  if (own) return own
  const folder = one.projectPath || ''
  const branch = one.branch ?? (folder ? branchAt(folder) : '')
  const started = one.started
  return [
    [basename(folder), branch ? `(${branch})` : ''].filter(Boolean).join(' '),
    idEnd === 'head' ? one.id.slice(0, 8) : one.id.slice(-8),
    typeof started === 'number' && Number.isFinite(started) && started > 0 ? `started ${moment(started)}` : '',
  ].filter(Boolean).join(' · ')
}
