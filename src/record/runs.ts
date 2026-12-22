/**
 * Runs Kehikot started for a space (`agent.tasks`'s `start`, the record's `task: true`) do not stay in the space's list
 * of conversations. The rule, agreed with Root (2026-12-18):
 *
 *  - a run is filed at its space (`home`, listed there) so it can be found and opened, but it is never the space's own
 *    conversation and never its last open (`current`): opening the space opens the space's own (`page/open-step`);
 *  - once it has ended done and is idle — its last state `finished`, no `working` mark, no decision waiting on the
 *    person — it leaves every place's list by itself, and is marked `cleared`. Its transcript, its entry and its
 *    home are kept: messages still reach it, and it can still be opened by its id;
 *  - a run that is woken again and works is listed at its home again while it works (`relist`), and leaves again when
 *    it is done.
 *
 * `sweepRuns` is applied on every write of a module's record (its `change`), so the extras a project gathered before
 * this rule — the runs that finished long ago — leave at the first write after the module takes this release.
 *
 * Pure: mutates the record the module is changing; true when it changed it.
 */

import { attachedIds } from './attachment.js'

/** A place's entry, as far as this needs it. */
export interface RunsEntry {
  sessions: string[]
  current?: string
  own?: string
}

/** A session's entry, as far as this needs it. */
export interface RunsSession {
  home?: string
  task?: true
  working?: string
  stated?: { state: string; since: number }
  decision?: unknown
  /** A person made this run a place's own ("Make this the kehikko's own"): it is theirs, and stays. */
  kept?: true
  /** When it left its place's list as a run that ended done and idle. Cleared when it is listed again. */
  cleared?: string
}

export interface RunsRecord {
  places: Record<string, RunsEntry>
  sessions: Record<string, RunsSession>
}

/** A run Kehikot started for a space, that no person made a place's own. */
export const isRun = (record: RunsRecord, id: string): boolean => Boolean(Object.hasOwn(record.sessions, id) && record.sessions[id]!.task && !record.sessions[id]!.kept)

/** A run that ended done and is idle: nothing is going on in it and nothing waits on the person. */
export function runEnded(session: RunsSession | undefined): boolean {
  return Boolean(session?.task && !session.kept && session.stated?.state === 'finished' && !session.working && !session.decision)
}

/** Whether a run left its place's list because it ended done (`cleared`), and has not been listed again since. */
export const isCleared = (record: RunsRecord, id: string): boolean => Boolean(Object.hasOwn(record.sessions, id) && record.sessions[id]!.cleared)

/**
 * Every run in the record: listed again at its home while it works after it was cleared (`relist`), never any
 * place's own or last open, and gone from every list once it ended done and idle.
 */
export function sweepRuns(record: RunsRecord, now = Date.now()): boolean {
  let changed = false
  for (const id of Object.keys(record.sessions)) if (relist(record, id)) changed = true
  for (const entry of Object.values(record.places)) {
    if (entry.own && isRun(record, entry.own)) {
      delete entry.own
      changed = true
    }
    if (entry.current && isRun(record, entry.current)) {
      delete entry.current
      changed = true
    }
    const kept = entry.sessions.filter((id) => !runEnded(Object.hasOwn(record.sessions, id) ? record.sessions[id] : undefined))
    if (kept.length !== entry.sessions.length) {
      for (const id of entry.sessions) if (!kept.includes(id)) record.sessions[id]!.cleared ??= new Date(now).toISOString()
      entry.sessions = kept
      changed = true
    }
  }
  return changed
}

/**
 * A cleared run that is working again (woken by a message, resumed by a person): listed at its home again, never as its
 * own or last open. Nothing happens for one that is not cleared, has no home, or whose home has no entry.
 */
export function relist(record: RunsRecord, id: string): boolean {
  const session = Object.hasOwn(record.sessions, id) ? record.sessions[id] : undefined
  if (!session?.cleared || !session.home || !Object.hasOwn(record.places, session.home)) return false
  if (session.stated?.state !== 'working' && !session.working) return false
  if (attachedIds(record, session.home).some((other) => other !== id)) return false
  delete session.cleared
  const entry = record.places[session.home]!
  if (!entry.sessions.includes(id)) entry.sessions = [...entry.sessions, id]
  return true
}
