import { listedAt } from './reads.js'
import type { BelongRecord } from './belong.js'

type AttachmentRecord = Pick<BelongRecord, 'sessions'> & { places: Record<string, { sessions: string[] }> }

export function ambiguousHome(record: AttachmentRecord, id: string): boolean {
  const entry = Object.hasOwn(record.sessions, id) ? record.sessions[id] : undefined
  return !entry?.home && !entry?.detached && !entry?.task && listedAt(record, id).length > 1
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
  return [...new Set(record.places[key]!.sessions)].filter((id) => {
    const entry = Object.hasOwn(record.sessions, id) ? record.sessions[id] : undefined
    if (entry?.detached || entry?.cleared || entry?.ignored) return false
    return entry?.home ? entry.home === key : !entry?.task && !ambiguousHome(record, id)
  })
}

export function assertAvailable(record: BelongRecord, key: string, id: string): void {
  if (ambiguousHome(record, id) || attachedIds(record, key).some((other) => other !== id)) throw new AttachmentConflict()
}

/** Compare the exact membership the person confirmed before changing any field.
 * The caller commits the entire edit with the new home in one record write. */
export function replaceAttached(record: BelongRecord, key: string, id: string, expected: readonly string[], now: number): void {
  const ids = attachedIds(record, key)
  if (expected.length !== ids.length || !ids.every((one) => expected.includes(one))) throw new AttachmentConflict()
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
