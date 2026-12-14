/**
 * A place as the Runs core reads it off the wire and names it: the same in every agent module, moved here from
 * each module's `live.ts` (and `NamedPlace` from its `record.ts`). Pure.
 */

import { placeName as kitPlaceName } from '../serve/names.js'
import { isKehikkoKey, kehikkoOf, sortedParts, spaceOf, readSpace, type Kehikko, type Place, type SpaceStep } from '../page/place.js'

/** A place with the names a person knows it by. */
export interface NamedPlace extends Place {
  /** What the kehikko is called now. Stored for reading, never compared. */
  kehikkoName?: string
  /** The host's row number for it today. Stored beside a key as a note, never compared. */
  kehikkoId?: number
  /**
   * What a person calls each of `parts`, in the same order. Never stored and
   * never compared: it is carried so that a notice can name the place in
   * words (see `Notice` in live.ts).
   */
  partNames?: string[]
  /** The space the host said the place is (`context.space`, root first): what it is filed under, by its ids, and named by. */
  space?: SpaceStep[]
}

/**
 * What a session is called in its program's own lists, from where it belongs: the agent kit's (`placeName`), the
 * same in every agent module — the project's folder, each step of its space by name, the kehikko.
 */
export function placeName(projectPath: string, place: NamedPlace | null): string {
  if (!place) return kitPlaceName(projectPath, null)
  /* Each step by the name the host said; a host before spaces said only its one part's heading. */
  const space = (place.space ?? spaceOf(place).map((id): { id: string; name?: string } => ({ id }))).map((step, at) => (step.name || at !== 1 || place.parts.length !== 1 || !place.partNames?.[0] ? step : { ...step, name: place.partNames[0] }))
  return kitPlaceName(projectPath, { space, ...(place.kehikkoName ? { kehikkoName: place.kehikkoName } : {}) })
}

/** A number off the wire, kept between `least` and `most`; `otherwise` for anything that is not a positive number. */
export const size = (raw: unknown, least: number, most: number, otherwise: number) => {
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? Math.min(most, Math.max(least, Math.trunc(n))) : otherwise
}

const SLUG = /^[a-z0-9-]{1,80}$/

/**
 * Which kehikko, off the wire: `{ key }`, `{ id }`, or — as pages older than
 * the key sent it — a bare number, which is an id. `undefined` for anything
 * else. Told apart by the field it came in and never by how it looks: a key
 * may be all digits, and a string is never read as a number here.
 */
function readKehikko(raw: unknown): Kehikko | null | undefined {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number') return Number.isSafeInteger(raw) ? { id: raw } : undefined
  if (typeof raw !== 'object') return undefined
  const said = raw as { key?: unknown; id?: unknown }
  if (said.key !== undefined) return isKehikkoKey(said.key) && said.id === undefined ? { key: said.key } : undefined
  return typeof said.id === 'number' && Number.isSafeInteger(said.id) ? { id: said.id } : undefined
}

/** A place off the wire, or null. Ids and the kehikko's key are checked; the names — the kehikko's, the parts' — are labels and only bounded. */
export function readPlace(raw: unknown): NamedPlace | null {
  if (typeof raw !== 'object' || raw === null) return null
  const said = raw as { epic?: unknown; parts?: unknown; kehikko?: unknown; kehikkoName?: unknown; kehikkoId?: unknown; partNames?: unknown; space?: unknown }
  const epic = said.epic ?? null
  if (epic !== null && (typeof epic !== 'string' || !SLUG.test(epic))) return null
  const parts = said.parts ?? []
  if (!Array.isArray(parts) || parts.length > 200 || parts.some((one) => typeof one !== 'string' || !SLUG.test(one))) return null
  const kehikko = readKehikko(said.kehikko)
  if (kehikko === undefined) return null
  const ids = sortedParts(parts as string[])
  /* Names for the parts, by id: labels like the kehikko's, bounded and never compared. Given in
     any order and for any subset; what comes out is in the order of `parts`. */
  const names = typeof said.partNames === 'object' && said.partNames !== null && !Array.isArray(said.partNames) ? (said.partNames as Record<string, unknown>) : null
  const partNames = names ? ids.map((id) => (Object.hasOwn(names, id) && typeof names[id] === 'string' ? (names[id] as string).slice(0, 120) : '')) : undefined
  return {
    epic,
    parts: ids,
    kehikko,
    kehikkoName: typeof said.kehikkoName === 'string' ? said.kehikkoName.slice(0, 120) : undefined,
    ...(partNames?.some(Boolean) ? { partNames } : {}),
    ...(readSpace(said.space) ? { space: readSpace(said.space) } : {}),
    /* The host's row number, carried only to be written beside a key as a note. */
    ...(kehikko && 'key' in kehikko && typeof said.kehikkoId === 'number' && Number.isSafeInteger(said.kehikkoId) ? { kehikkoId: said.kehikkoId } : {}),
  }
}

/** A place as `places.json` holds it, as the rest of the Runs core names one. */
export function placeOf(entry: { epic: string | null; parts: readonly string[]; kehikko: { key?: string; id?: number; name?: string } | null }): NamedPlace {
  const kehikko = kehikkoOf(entry.kehikko)
  return {
    epic: entry.epic,
    parts: [...entry.parts],
    kehikko,
    ...(entry.kehikko?.name ? { kehikkoName: entry.kehikko.name } : {}),
  }
}
