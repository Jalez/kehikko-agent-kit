import { type Starting, releaseStart, assertAvailable, replaceAttached, AttachmentConflict } from './attachment.js'
export { ambiguousHome, assertAvailable, attachedIds, AttachmentConflict, SessionStarts } from './attachment.js'
import { PLACE_TOKEN } from 'kehikot-module-protocol'

import { sortedParts, type PlaceKeys, type Place } from '../page/place.js'
import type { NamedPlace } from '../run/place.js'
import { folderOf } from '../serve/folder.js'
import { letGoOf } from './places.js'
import { isRun } from './runs.js'

/**
 * Where a conversation belongs, written into a module's place record: the same in every agent module, moved here
 * from each module's `record.ts`. A conversation STARTED at a place (`born`), a person's say that it belongs to one
 * (`assign`), and the place's list it is in (`listAt`).
 *
 * Pure: each mutates the record a module is changing (its `change`, which reads and writes the file). What differs
 * is passed in by the module (`belonging`): its place keys, and how it brings a session's entry up to date
 * (`describe`), which keeps the fields its own record holds.
 */

/** A place's entry, as far as this needs it: the names beside the key, the conversations it lists, its last open and own. */
export interface BelongEntry {
  epic: string | null
  parts: string[]
  /**
   * The kehikko, as a person reads it. With a `key`, that is what the place is
   * filed under and `id` is only the row number a host last called it by.
   * Without one, the place is filed under `id` (an older host).
   */
  kehikko: { key?: string; id?: number; name: string } | null
  sessions: string[]
  /** The session last open at this place. One of `sessions`, or absent. */
  current?: string
  /** The conversation that is this place's OWN: the one its frame names as its own and goes back to. One of `sessions`, or absent. */
  own?: string
}

/** A session's entry, as far as this writes it. */
export interface BelongSession {
  /** The place this conversation BELONGS to (a place key). Absent: not yet assigned. */
  home?: string
  cleared?: string
  /** The token its sessions carry on every Kehikot door (`PLACE_TOKEN`). */
  token?: string
  /** A person's say that it is not a Kehikot conversation. Taken back by `assign`. */
  ignored?: unknown
  /** When a person last took it off the place it belonged to. Cleared by `assign`. */
  detached?: string
  /** The step of a plan it was started for. Written once, when it is born. */
  step?: { module: string; epic: string; id: string }
  /** It only reads. Never taken away. */
  prepare?: true
  /** Kehikot started it for a space. Written once, when the task starts. */
  task?: true
  /** The title the host started it with. Written once, when it is born. */
  title?: string
  /** The folder it was started in, by its real path. Written once, when it is born. */
  folder?: string
}

export interface BelongRecord {
  starting?: Starting
  places: Record<string, BelongEntry>
  sessions: Record<string, BelongSession>
}

/** What a session is born with, beside its label and last activity. */
export interface BornAbout {
  handle?: string
  label?: string
  lastActive?: number
  step?: { module: string; epic: string; id: string }
  prepare?: boolean
  task?: boolean
  title?: string
  folder?: string | null
  /**
   * Started with no place of its own (a task conversation the host gave no place, Jalez/kehikko#827): it is listed at
   * the place it was opened at, so it can be found and opened there, but nothing says it belongs there — no `home` is
   * written, and it is not made the place's `own`. Absent: as before.
   */
  placeless?: boolean
}

/** A person's say that a conversation belongs to a place. */
export interface AssignOptions {
  /** Also make it the place's own conversation. */
  own?: boolean
  /** Full set shown in the replacement confirmation. */
  replace?: readonly string[]
  label?: string
  lastActive?: number
  /** The place it is re-filed from, which lets it go (`letGoOf`). */
  leaving?: string | null
}

/** What is the module's: its place keys, and how it brings a session's entry up to date. */
export interface Belonging<R extends BelongRecord> {
  placeKey: PlaceKeys['placeKey']
  /**
   * The module's own: the session's entry made, or brought up to date with what is said, every field it held kept.
   * After it, `record.sessions[id]` is there.
   */
  describe: (record: R, id: string, about: { label?: string; lastActive?: number }, now: number) => void
}

/** The kehikko as it is written beside a key: tagged the way the place is, with the id as a note when keyed. */
export function beside(kehikko: Place['kehikko'], name: string, seen?: number): BelongEntry['kehikko'] {
  if (kehikko === null) return null
  if ('id' in kehikko) return { id: kehikko.id, name }
  return typeof seen === 'number' && Number.isSafeInteger(seen) ? { key: kehikko.key, id: seen, name } : { key: kehikko.key, name }
}

/** Whether a person disconnected this conversation and nobody has assigned it since. */
export function isDetached(record: BelongRecord, id: string): boolean {
  return Boolean(Object.hasOwn(record.sessions, id) && record.sessions[id]!.detached && !record.sessions[id]!.home)
}

export function belonging<R extends BelongRecord>(how: Belonging<R>) {
  /**
   * The place's entry with `id` in its list, made when there is none, and `id` its last open (`current`) — unless it
   * is a run Kehikot started for the space (`record/runs`), which is listed and never the last open.
   */
  function listAt(record: R, place: NamedPlace, id: string): void {
    if (isDetached(record, id)) return
    assertAvailable(record, how.placeKey(place), id)
    list(record, place, id)
  }

  function list(record: R, place: NamedPlace, id: string): void {
    const places: Record<string, BelongEntry> = record.places
    const key = how.placeKey(place)
    const was = Object.hasOwn(places, key) ? places[key] : undefined
    places[key] = {
      epic: place.epic,
      parts: sortedParts(place.parts),
      kehikko: beside(place.kehikko, place.kehikkoName ?? was?.kehikko?.name ?? '', place.kehikkoId ?? was?.kehikko?.id),
      sessions: was?.sessions.includes(id) ? was.sessions : [...(was?.sessions ?? []), id],
      ...(isRun(record, id) ? (was?.current ? { current: was.current } : {}) : { current: id }),
      ...(was?.own ? { own: was.own } : {}),
    }
  }

  /**
   * A conversation STARTED at a place: it belongs there from the first moment,
   * it is the place's own when the place had none, and it keeps its token.
   * `placeless`: listed there, and nothing more. A run Kehikot started for the
   * space (`task`) belongs there and is listed, and is never the place's own
   * (`record/runs`).
   */
  function born(record: R, place: NamedPlace, id: string, token: string | null, about: BornAbout = {}, now = Date.now()): void {
    if (!about.placeless && !isDetached(record, id)) {
      const key = how.placeKey(place)
      const pending = record.starting?.[key]
      if (pending && (pending.handle === about.handle || (token && pending.token === token))) releaseStart(record, key, pending.handle)
      assertAvailable(record, key, id)
    }
    how.describe(record, id, about, now)
    const entry = record.sessions[id]!
    if (token && PLACE_TOKEN.test(token)) entry.token = token
    if (about.step) entry.step = { module: about.step.module, epic: about.step.epic, id: about.step.id }
    if (about.prepare) entry.prepare = true
    if (about.task) entry.task = true
    if (about.title) entry.title = about.title
    const folder = folderOf({ folder: about.folder }).folder
    if (folder) entry.folder = folder
    /* A disconnected one opened again at a place is not started there: it stays disconnected. */
    if (isDetached(record, id)) return
    list(record, place, id)
    if (about.placeless) return
    const key = how.placeKey(place)
    if (!entry.home) entry.home = key
    if (!entry.task && !record.places[key]!.own) record.places[key]!.own = id
  }

  /**
   * A person's say: this conversation belongs to this place — by assigning one
   * that belonged nowhere, or by "Make this the kehikko's own". `own: true`
   * also makes it the place's own conversation. Written as asked; the place it
   * belonged to before keeps it in its list.
   */
  function assign(record: R, place: NamedPlace, id: string, options: AssignOptions = {}, now = Date.now()): void {
    const key = how.placeKey(place)
    if (options.replace !== undefined) {
      if (!options.own || !Array.isArray(options.replace)) throw new AttachmentConflict()
      replaceAttached(record, key, id, options.replace, now)
    } else assertAvailable(record, key, id)
    list(record, place, id)
    how.describe(record, id, { label: options.label, lastActive: options.lastActive }, now)
    record.sessions[id]!.home = key
    /* Re-filed from another place (`bring` with a `from`, Jalez/kehikko#817): that place lets it go. */
    if (options.leaving && options.leaving !== key) letGoOf(record, id, options.leaving)
    /* Assigning one that was said to be no Kehikot conversation is the person changing their mind. */
    delete record.sessions[id]!.ignored
    delete record.sessions[id]!.detached
    /* A person making a run the place's own keeps it there: it is no longer a run that leaves by itself (`record/runs`). */
    if (options.own && record.sessions[id]!.task) {
      ;(record.sessions[id] as { kept?: true }).kept = true
      delete (record.sessions[id] as { cleared?: string }).cleared
    }
    if (options.own || !record.places[key]!.own) record.places[key]!.own = id
  }

  return { listAt, born, assign }
}
