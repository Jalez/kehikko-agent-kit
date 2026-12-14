import type { PlaceKeys } from '../page/place.js'

/**
 * The older entries of a module's place record, found lazily under the space they are now
 * (protocol 2.133.0: a module's instance is the space's, at every depth).
 *
 * The record (`<project>/.kehikot/<module>/places.json`) files a place under its instance key
 * (`page/place`). Releases before filed it under the epic, the parts picked in it and the kehikko, in
 * three spellings (`kehikko=key:…`, `kehikko=<row>`, `kehikko=-`). Those entries are read here, as the
 * space each one maps to, and NOTHING in the file is rewritten or deleted on their account:
 *
 * - A space with no entry under its own key yet gets one made from every older entry that maps to
 *   it: every conversation they list, the most recently active entry's first, and that entry's last
 *   open (`current`) and own conversation. So a kehikko swap, or a release that files by space, opens
 *   the conversation the person last had there, and the others are in the space's list.
 * - A space whose own entry is there already keeps it as it is: the older entries are not folded in
 *   again (a conversation a person took off it does not come back).
 * - The older entries stay as the file had them (`filed`), never looked up, and are written back
 *   beside the space's entries (`written`), so an older release still reads them.
 * - A conversation's `home` written as an older key is read as its space's key.
 *
 * Pure: the module reads and writes its file; this only says what was read.
 */

/** What an entry needs for this: the conversations it lists, and which of them it last opened and owns. */
export interface FoldEntry {
  sessions: string[]
  current?: string
  own?: string
}

/** What a session needs for this: when it was last active or, failing that, added; and where it belongs. */
export interface FoldSession {
  added?: string
  lastActive?: string | null
  home?: string
}

export interface Folded<E extends FoldEntry, S extends FoldSession> {
  places: Record<string, E>
  sessions: Record<string, S>
  /** The entries filed under an older key, as the file had them. Written back, never looked up. */
  filed?: Record<string, E>
}

/**
 * The record as read, with every older entry found under its space. `make` builds the space's entry
 * from the most recent older entry (`lead`) and the joined conversation list, so a module keeps the
 * names beside the key it writes. Entries already under a key of this module are left as they are.
 */
export function foldPlaces<E extends FoldEntry, S extends FoldSession>(
  read: Folded<E, S>,
  keys: Pick<PlaceKeys, 'spaceKeyOf'>,
  make: (lead: E, sessions: string[], key: string) => E,
): Folded<E, S> {
  const filed: Record<string, E> = { ...(read.filed ?? {}) }
  const places: Record<string, E> = {}
  const groups = new Map<string, E[]>()
  for (const [key, entry] of Object.entries(read.places)) {
    const space = keys.spaceKeyOf(key)
    if (space === null) continue
    if (space === key) {
      places[key] = entry
      continue
    }
    filed[key] = entry
    groups.set(space, [...(groups.get(space) ?? []), entry])
  }
  if (!groups.size) return { ...read, places }
  const lastOf = (entry: E): string => entry.sessions.map((id) => read.sessions[id]?.lastActive ?? read.sessions[id]?.added ?? '').sort().at(-1) ?? ''
  for (const [space, entries] of groups) {
    if (Object.hasOwn(places, space)) continue
    const newest = [...entries].sort((a, b) => lastOf(b).localeCompare(lastOf(a)))
    places[space] = make(newest[0]!, [...new Set(newest.flatMap((entry) => entry.sessions))], space)
  }
  const sessions: Record<string, S> = {}
  for (const [id, session] of Object.entries(read.sessions)) {
    const home = session.home ? keys.spaceKeyOf(session.home) : null
    sessions[id] = home && home !== session.home ? { ...session, home } : session
  }
  return { places, sessions, filed }
}

/** What is written: the older entries back among the places, as the file had them, then the space's entries. */
export function writtenPlaces<T extends { places: Record<string, unknown>; filed?: Record<string, unknown> }>(record: T): Omit<T, 'filed'> {
  const { filed, ...rest } = record
  return filed && Object.keys(filed).length ? ({ ...rest, places: { ...filed, ...rest.places } } as Omit<T, 'filed'>) : rest
}

/**
 * A conversation re-filed from the place filed under `from` to another (`conversations.finder`'s `bring` with a `from`
 * and a `to`, Jalez/kehikko#817): the old place lets it go, so nothing that reads that entry keeps it there — its
 * Inbox line (the place it is open at comes first), the container that opens it, and the news its parent space gets.
 * It leaves the entry's list, and stops being its last open (`current`) and its own (`own`); the rest of the entry
 * stays as it was. Nothing happens when `from` is where it now lives (`home`) or has no entry. Mutates the record a
 * module is changing (its `change`); true when it changed it.
 */
export function letGoOf<E extends FoldEntry, S extends FoldSession>(record: { places: Record<string, E>; sessions: Record<string, S> }, id: string, from: string | null): boolean {
  if (from === null || !Object.hasOwn(record.places, from)) return false
  if (Object.hasOwn(record.sessions, id) && record.sessions[id]!.home === from) return false
  const entry = record.places[from]!
  const had = entry.sessions.includes(id) || entry.current === id || entry.own === id
  if (!had) return false
  entry.sessions = entry.sessions.filter((one) => one !== id)
  if (entry.current === id) delete entry.current
  if (entry.own === id) delete entry.own
  return true
}
