/**
 * A module's place record read once per event and parsed once per version of its text, and the places that name
 * each conversation indexed once per version. The same in every agent module.
 *
 * Why: a module's listing asks its record about every conversation of the project (the folder each ran in, through
 * `serve/folder`'s `inFolders`), and a project with hundreds of spaces holds hundreds of conversations. A record
 * read, parsed and checked whole for each of those held the module's one thread for most of a second per listing
 * (measured at ~650 ms for ~400 conversations), and every terminal's keystrokes waited behind it.
 *
 * - `RecordReads.event`: what a read answered is answered again until the event being handled is over, and let go
 *   at once when the module changes the record (`changed`). Nothing is awaited inside an event, so nothing else can
 *   change the file under a read.
 * - `RecordReads.parsed`: the text is parsed once per version; the value is shared, deep-frozen (`frozen`) so a
 *   caller that tried to change it would throw rather than change it for the others. A caller that changes what it
 *   read (a read-modify-write) asks for a copy of its own (`mine`).
 * - `listedAt` / `currentAt`: which places list a conversation, and which have it as their last open, by id, built
 *   once per shared (frozen) value; a copy of a caller's own is scanned, as it may have changed.
 *
 * Pure: the module reads and writes its file; this only remembers what was read.
 */

/** Runs `clear` once the event being handled is over (`Later` of `record/quiet`, by default after any I/O callback). */
export type AfterEvent = (clear: () => void) => void

const afterEvent: AfterEvent = (clear) => {
  const later = (globalThis as { setImmediate?: (run: () => void) => unknown }).setImmediate
  if (later) later(clear)
  else setTimeout(clear, 0)
}

/** A value nothing may change: frozen all the way down. Returns it. */
export function frozen<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const inner of Object.values(value)) frozen(inner)
    Object.freeze(value)
  }
  return value
}

export class RecordReads<V> {
  private readonly thisEvent = new Map<string, unknown>()
  private readonly texts = new Map<string, { text: string; value: V }>()
  /** How many times a text has been parsed: what a test holds to the number of versions read. */
  parses = 0

  constructor(
    /** The text as the module's value, checked and tidied. */
    private readonly parse: (text: string) => V,
    private readonly later: AfterEvent = afterEvent,
  ) {}

  /** What `read` answers for `key`, asked once in the event being handled. */
  event<R>(key: string, read: () => R): R {
    if (this.thisEvent.has(key)) return this.thisEvent.get(key) as R
    const value = read()
    if (!this.thisEvent.size) this.later(() => this.thisEvent.clear())
    this.thisEvent.set(key, value)
    return value
  }

  /** The module changed the record: what this event read before is not what it holds now. */
  changed(): void {
    this.thisEvent.clear()
  }

  /** `text` of `file` as the module's value: shared and frozen, parsed once per version; `mine`, a copy to change. Throws what `parse` throws. */
  parsed(file: string, text: string, mine = false): V {
    const known = this.texts.get(file)
    if (known && known.text === text) return mine ? structuredClone(known.value) : known.value
    this.parses += 1
    const value = this.parse(text)
    const shared = frozen(structuredClone(value))
    this.texts.set(file, { text, value: shared })
    return mine ? value : shared
  }
}

/** What the index needs of a record: its places, each with the conversations it lists and its last open. */
export interface IndexedRecord {
  places: Readonly<Record<string, { readonly sessions: readonly string[]; readonly current?: string | null }>>
}

interface PlaceIndex {
  listed: Map<string, string[]>
  current: Map<string, string[]>
}
const indexes = new WeakMap<object, PlaceIndex>()

function indexOf(record: IndexedRecord): PlaceIndex | null {
  /* Only a shared value is indexed: frozen whole by `parsed`, so the outer value says it for the rest. */
  if (!Object.isFrozen(record)) return null
  const known = indexes.get(record)
  if (known) return known
  const listed = new Map<string, string[]>()
  const current = new Map<string, string[]>()
  const add = (map: Map<string, string[]>, id: string, key: string) => {
    const keys = map.get(id)
    if (keys) keys.push(key)
    else map.set(id, [key])
  }
  for (const [key, entry] of Object.entries(record.places)) {
    for (const id of new Set(entry.sessions)) add(listed, id, key)
    if (entry.current) add(current, entry.current, key)
  }
  const index = { listed, current }
  indexes.set(record, index)
  return index
}

/** The keys of the places that list `id`, in the record's order. */
export function listedAt(record: IndexedRecord, id: string): readonly string[] {
  const index = indexOf(record)
  if (index) return index.listed.get(id) ?? []
  return Object.entries(record.places).flatMap(([key, entry]) => (entry.sessions.includes(id) ? [key] : []))
}

/** The keys of the places whose last open (`current`) is `id`, in the record's order. */
export function currentAt(record: IndexedRecord, id: string): readonly string[] {
  const index = indexOf(record)
  if (index) return index.current.get(id) ?? []
  return Object.entries(record.places).flatMap(([key, entry]) => (entry.current === id ? [key] : []))
}
