import { isModuleMessage, isPersonMessage, type AgentMessage, type DeliveryState } from 'kehikot-module-protocol'

import type { LiveState } from './live.js'

/*
 * A message to a conversation that waits on the person's decision (`needs-decision`, Jalez/kehikko#694), the same
 * in every agent module.
 *
 * Its turn ended asking the person in its reply, so it is at its prompt: typing a message there is how an answer
 * reaches it, the same as the person typing one, and the person allowed agents to act on each other's requests. It is
 * never a question on screen (`asks` in the protocol's `deliveryFor`), which is a permission or a choice the program
 * put up, where a typed line would answer the program instead.
 *
 * A program may call a background job that waits at its prompt for the person `needs-you` — after a `needs-decision`
 * turn too — so such a job was listed `asks` and nothing was ever typed into it. When the program says its process is
 * `idle` at its prompt and the conversation's question is kept open (the record's `decision`), it is listed `asleep`:
 * the module's `resumeFor` opens it with no viewer and types the messages at its prompt. Only when the program says
 * so: a job whose process is `waiting` (a question on screen), or a program that does not say, stays `asks`. A
 * program that has no background jobs lists none, and its asleep conversation is `asleep` as it always was.
 *
 * At most ONE wake per question asked (`QuestionWakes`, the question's `at` it was woken for): a later message waits
 * for its next turn, as for any conversation, so two conversations replying to each other never wake each other back
 * and forth. A question asked again is a new `at`, and may wake it once more. The protocol's resume limits hold on
 * top (`RESUME_EVERY_MS` per conversation, `RESUME_MOST` for the module).
 */

/** Where a program's process is: `idle` at its prompt, `waiting` on a question on screen, `busy`, or in a `shell`. */
export type JobStatus = 'idle' | 'busy' | 'waiting' | 'shell'

/** What the program says of a background job no run of the module holds: its state, and its process's status. */
export interface JobSaid {
  state: LiveState | null
  status?: JobStatus | null
}

/**
 * Where a conversation no run holds stands for a message (protocol `DeliveryState`): working is `busy`; waiting for
 * the person is `asks`, unless it waits at its prompt on a question it asked in its reply that it was not woken for
 * yet (`decision`, the open question's `at`; `woken`, the `at` it was last woken for); anything else `asleep`.
 */
export function asleepState(job: JobSaid | undefined, decision: number | null, woken: number | undefined): DeliveryState {
  if (job?.state === 'working') return 'busy'
  if (job?.state !== 'needs-you') return 'asleep'
  return decision !== null && job.status === 'idle' && woken !== decision ? 'asleep' : 'asks'
}

/** Who a message is from and who it is to: all `answersQuestion` reads of it. */
export type Addressed = Pick<AgentMessage, 'to'> & Parameters<typeof isPersonMessage>[0]

/**
 * Whether a message waiting for a conversation listed only for its question (`answersOnly`: asleep longer than a day,
 * kept for its question alone) may wake it: one to it alone, from the person — or from another conversation, a placed
 * one or one outside Kehikot, while it was not woken for this question yet (`once`). Never a module's notice.
 */
export function answersQuestion(message: Addressed, once: boolean): boolean {
  if (!message.to.session) return false
  return isPersonMessage(message) || (once && !isModuleMessage(message))
}

/**
 * The one wake per question, in memory, by the conversation's key (its session id). The module's delivery listing
 * calls `relist` when it starts and `state` for each asleep conversation it lists; its `resumeFor` calls `woke` once it
 * has opened one for a message; its `deliveryOf` asks `mayWakeFor` before `answersQuestion`.
 */
export class QuestionWakes {
  /** The asleep conversations last listed that keep a question open, by key: their token and the question's `at`. */
  private readonly open = new Map<string, { token: string; decision: number }>()
  /** The question's `at` each conversation was last woken for by a message, by key. */
  private readonly woken = new Map<string, number>()

  /** A new delivery listing: what was listed before is not asleep any more until it is listed again. */
  relist(): void {
    this.open.clear()
  }

  /** List an asleep conversation, with the `at` of the question it keeps open (null for none): its delivery state. */
  state(key: string, token: string, decision: number | null, job: JobSaid | undefined): DeliveryState {
    if (decision !== null) this.open.set(key, { token, decision })
    else this.open.delete(key)
    return asleepState(job, decision, this.woken.get(key))
  }

  /** It was opened for a message: woken for the question it keeps open, and not again for the same one. */
  woke(key: string): void {
    const open = this.open.get(key)
    if (open) this.woken.set(key, open.decision)
  }

  /** Whether another conversation's message may still wake the asleep conversation behind `token`: it keeps a question open, and was not woken for it yet. */
  mayWakeFor(token: string): boolean {
    for (const [key, open] of this.open) if (open.token === token) return this.woken.get(key) !== open.decision
    return false
  }
}
