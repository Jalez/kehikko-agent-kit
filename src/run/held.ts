/**
 * What a restart of the module would end now (protocol 2.195.0, `GET HELD_PATH`): the module's own runs, as the
 * protocol's one rule (`heldOf`) counts them. The host puts a waiting update in once none is busy, so what is said
 * here must never call a run idle that a restart would take something from.
 */

import { heldOf, type Held, type HeldSession } from 'kehikot-module-protocol'

/** A run of the module's `Runs`, as much of it as is counted. */
export interface HeldRun {
  /** `session` for a conversation; anything else (an install, a login) is a program that must not be cut off. */
  what: string
  ended: boolean
  /** Whether a person has typed anything into it. */
  touched: boolean
  /** How many background tasks the program said were still running when its turn last ended. */
  background: number
  /** The background session this run is a view of, when it is one: that goes on without the module. */
  joined: unknown
  /** When something last moved in it (a start counts). */
  stirredAt: number
  /** What is typed at its prompt and not sent, and when a line was last sent to it; 0 when none was. */
  prompt: { chars: number; sentAt: number }
}

/** How long one whose state is not known is left alone after it last moved: it may be on its way into a turn. */
export const UNUSED_AFTER_MS = 60_000

export interface HeldPort<R> {
  now(): number
  runs(): Iterable<R>
  /** Where a run stands (the module's `standing`). */
  standing(run: R): { state: string }
  /** Whether the run holds what it was started with (a task's brief, a first prompt), not taken up yet. */
  holds(run: R): boolean
}

/** One run, as the rule reads it. A state it does not know is left not known, which is busy. */
export function heldRun<R extends HeldRun>(run: R, port: Omit<HeldPort<R>, 'runs'>): HeldSession {
  if (run.joined) return { outlives: true }
  if (run.what !== 'session') return {}
  const { state } = port.standing(run)
  const typed = state === 'typing' || run.prompt.chars > 0
  /* Opened or resumed, and nothing typed or sent in it since: its program said nothing of itself yet, and there is nothing to lose. */
  const unused = state === 'unknown' && !run.touched && !run.prompt.sentAt && !port.holds(run) && port.now() - run.stirredAt >= UNUSED_AFTER_MS
  if (state === 'asks') return { working: false, waits: true }
  if (state === 'idle' || typed || unused) return { working: false, typed, waking: run.background || 0 }
  return state === 'busy' ? { working: true } : {}
}

/** What a restart of the module would end now. */
export function heldNow<R extends HeldRun>(port: HeldPort<R>): Held {
  return heldOf([...port.runs()].filter((run) => !run.ended).map((run) => heldRun(run, port)))
}
