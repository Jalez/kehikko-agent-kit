/*
 * What reaches a session between its tool calls (Jalez/kehikko#558): its unread messages and the notice
 * board's changes, during a turn and not only at its next prompt. A session in a long turn — a background
 * job calling tools for hours — has no next prompt, and must not be the last to hear.
 *
 * Every agent module hands its sessions the same notes at the same moments, by the same rule:
 *
 *  - at a start, everything (`sessionNotes(…, 'start')`);
 *  - at a prompt, what changed since it was last told (`'prompt'`);
 *  - BETWEEN TOOL CALLS, the same as at a prompt — but the host is asked only when there may be news:
 *    after the host knocked on the module for the session's project (`agent.delivery`'s `deliver`), or
 *    once `BETWEEN_TOOLS_EVERY_MS` has passed since the session was last told. A tool call costs the
 *    session nothing more otherwise, and the host is not asked at every one.
 *
 * Which of a program's hooks runs between tool calls, and how what it says reaches the model, is the
 * module's: a hook after a tool runs that adds context, one before each model call, or words added to a
 * tool's output where the program has no hook that adds context. This is only when to ask. Pure; the
 * module keeps one in its process. Nothing here reads a file or asks a host.
 */

/** How long a session goes between tool calls without being told, at most, when no knock came. */
export const BETWEEN_TOOLS_EVERY_MS = 60_000

/** How many sessions and projects are remembered; the least recently touched go first. */
const MOST = 2000

export interface BetweenTools {
  /** The host knocked for this project (`deliver`): every session of it asks at its next tool call. */
  knocked(project: string): void
  /** Whether a session (by its token) in a project should ask the host now, between two tool calls. */
  due(token: string, project: string): boolean
  /** The session was just told (at a start, a prompt or between tool calls). */
  told(token: string): void
}

function touch<K, V>(map: Map<K, V>, key: K, value: V): void {
  map.delete(key)
  map.set(key, value)
  if (map.size > MOST) map.delete(map.keys().next().value as K)
}

/** One per module process. `now` and `everyMs` for tests. */
export function betweenTools(options: { now?: () => number; everyMs?: number } = {}): BetweenTools {
  const now = options.now ?? Date.now
  const every = options.everyMs ?? BETWEEN_TOOLS_EVERY_MS
  /* Knocks and tellings are ordered by a count, not the clock: two in the same millisecond still have an order. */
  let order = 0
  const knocks = new Map<string, number>()
  const told = new Map<string, { order: number; at: number }>()
  return {
    knocked: (project) => touch(knocks, project, ++order),
    due(token, project) {
      const last = told.get(token)
      if (last === undefined) return true
      return (knocks.get(project) ?? 0) > last.order || now() - last.at >= every
    },
    told: (token) => touch(told, token, { order: ++order, at: now() }),
  }
}
