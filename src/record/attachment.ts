import { PLACE_TOKEN } from 'kehikot-module-protocol'
import { pendingDecisions, readDecisions } from '../run/decisions.js'
import { listedAt } from './reads.js'
import type { BelongRecord } from './belong.js'

type AttachmentRecord = {
  sessions: Record<string, BelongRecord['sessions'][string] & { kept?: true }>
  places: Record<string, { sessions: string[]; own?: string; current?: string }>
}

export function ambiguousHome(record: AttachmentRecord, id: string): boolean {
  const entry = Object.hasOwn(record.sessions, id) ? record.sessions[id] : undefined
  return !entry?.home && !entry?.detached && !entry?.task && listedAt(record, id).length > 1
}

/** Pending decisions can still be reached at their verified home after a listing is removed. */
export function hasDecisionAt(record: AttachmentRecord, key: string, id: string): boolean {
  const entry = Object.hasOwn(record.sessions, id) ? record.sessions[id] : undefined
  return Boolean(entry?.home === key && !entry.detached && !entry.ignored && pendingDecisions(readDecisions(entry)).length)
}

/** An exact view is scoped to the destination and never claims an unassigned conversation. */
export function canOpenExactAt(record: AttachmentRecord, key: string, id: string): boolean {
  const entry = Object.hasOwn(record.sessions, id) ? record.sessions[id] : undefined
  if (entry?.detached || entry?.ignored || (entry?.task && !entry.home) || (entry?.home && entry.home !== key)) return false
  if (hasDecisionAt(record, key, id)) return true
  return !entry?.cleared && !ambiguousHome(record, id) &&
    Object.hasOwn(record.places, key) && record.places[key]!.sessions.includes(id)
}

/** Viewing these conversations leaves the personal attachment and placement alone. */
export function canViewBesideAttachment(record: AttachmentRecord, key: string, id: string): boolean {
  const entry = Object.hasOwn(record.sessions, id) ? record.sessions[id] : undefined
  const listed = Object.hasOwn(record.places, key) && record.places[key]!.sessions.includes(id)
  if (listed && entry?.task && !entry.kept && entry.home === key && !entry.detached && !entry.cleared && !entry.ignored) return true
  return !listed && hasDecisionAt(record, key, id)
}

export class AttachmentConflict extends Error {
  constructor() {
    super('The attached conversation changed or more than one is attached. Refresh and choose which conversation to keep.')
  }
}

/** Only listed conversations can own the slot. Old program ids and completed runs
 * retain historical homes. A legacy listing without a home is a candidate even
 * when another chat was viewed more recently. */
export function attachedIds(record: AttachmentRecord, key: string): string[] {
  if (!Object.hasOwn(record.places, key)) return []
  const place = record.places[key]!
  const ids = [...new Set(place.sessions)].filter((id) => {
    const entry = Object.hasOwn(record.sessions, id) ? record.sessions[id] : undefined
    if (entry?.detached || entry?.cleared || entry?.ignored) return false
    return entry?.home ? entry.home === key : !entry?.task && !ambiguousHome(record, id)
  })
  // A run can share a home without competing for the personal conversation.
  // Never infer an owner from recency, a legacy listing or a promoted task.
  const owner = place.own
  if (ids.length > 1 && owner && owner === place.current && ids.includes(owner) &&
      Object.hasOwn(record.sessions, owner) && record.sessions[owner]?.home === key &&
      !record.sessions[owner]?.task && ids.every(id => id === owner ||
        (record.sessions[id]?.task === true && !record.sessions[id]?.kept))) return [owner]
  return ids
}

export function assertAvailable(record: BelongRecord, key: string, id: string): void {
  if (record.starting?.[key] || ambiguousHome(record, id) || attachedIds(record, key).some((other) => other !== id)) throw new AttachmentConflict()
}

/** Compare the exact membership the person confirmed before changing any field.
 * The caller commits the entire edit with the new home in one record write. */
export function replaceAttached(record: BelongRecord, key: string, id: string, expected: readonly string[], now: number): void {
  const ids = attachedIds(record, key)
  if (record.starting?.[key] || expected.length !== ids.length || !ids.every((one) => expected.includes(one))) throw new AttachmentConflict()
  const detached = new Date(now).toISOString()
  for (const other of ids) {
    if (other === id) continue
    const place = record.places[key]
    if (place) {
      place.sessions = place.sessions.filter((one) => one !== other)
      if (place.current === other) delete place.current
      if (place.own === other) delete place.own
    }
    const session: BelongRecord['sessions'][string] = Object.hasOwn(record.sessions, other) ? record.sessions[other]! : (record.sessions[other] = {})
    delete session.home
    session.detached = detached
  }
}

/** One module service owns a map. Starts reserve before the first await.
 * A fresh task must never inject its brief into an existing conversation. */
export class SessionStarts<T> {
  private pending = new Map<string, { id: string | null; result: Promise<T> }>()

  start(project: string, key: string, id: string | null, task: boolean, launch: () => Promise<T>, refused: () => T): Promise<T> {
    const slot = JSON.stringify([project, key])
    const current = this.pending.get(slot)
    if (current) return task || id !== current.id ? Promise.resolve(refused()) : current.result
    const result = Promise.resolve().then(launch).finally(() => this.pending.delete(slot))
    this.pending.set(slot, { id, result })
    return result
  }
}

/** Temporary handles are not conversations. Keep the reservation through
 * unrelated record edits, but discard it when the owning service restarts. */
export type Starting = Record<string, { boot: string; handle: string; token?: string | null }>
const boot = crypto.randomUUID()

export function readStarting(raw: unknown, valid: (key: string) => unknown): { starting?: Starting } {
  const starts = (raw as { starting?: Starting } | null)?.starting
  if (!starts || typeof starts !== 'object') return {}
  const entries = Object.entries(starts).filter(([key, one]) => valid(key) && one?.boot === boot && typeof one.handle === 'string' && (one.token == null || PLACE_TOKEN.test(one.token)))
  return entries.length ? { starting: Object.fromEntries(entries) } : {}
}

export function reserveStart(record: BelongRecord, key: string, handle: string, token?: string | null): void {
  if (record.starting?.[key] || attachedIds(record, key).length) throw new AttachmentConflict()
  record.starting ??= {}
  record.starting[key] = { boot, handle, token }
}

export function releaseStart(record: BelongRecord, key: string, handle: string): boolean {
  if (record.starting?.[key]?.handle !== handle) return false
  delete record.starting[key]
  return true
}
