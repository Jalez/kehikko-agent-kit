import { wakeMessages, type AgentMessage, type MessageReadResult } from 'kehikot-module-protocol'
import { askHost, messageDelivery, WAKE_EVERY_MS, type DeliverySession } from 'kehikot-module-protocol/serve'
import { answersQuestion } from './answer-wake.js'

export type Submission = 'submitted' | 'unknown'
export type ReportSubmission = (result: Submission) => void

/** False means refused before writing. An exception cannot prove that nothing was typed. */
export async function submission(start: (report: ReportSubmission) => boolean | Promise<boolean>): Promise<Submission | 'rejected'> {
  const { promise, resolve } = Promise.withResolvers<Submission | 'rejected'>()
  try {
    if (!await start(resolve)) resolve('rejected')
  } catch {
    resolve('unknown')
  }
  return promise
}

type Writer = (key: string, text: string, messages: readonly AgentMessage[]) => boolean | Promise<boolean>
type DurableWriter = (...args: [...Parameters<Writer>, ReportSubmission]) => ReturnType<Writer>
export type DeliveryRuns = {
  deliverySessions(): DeliverySession[]
  answersOnly: ReadonlySet<string>
  wakes: { mayWakeFor(token: string): boolean }
} & ({ durable: true; deliver: DurableWriter; resumeFor: DurableWriter } |
     { durable: false; deliver: Writer; resumeFor: Writer })

export function deliveryOf(module: string, runs: DeliveryRuns, log: (line: string) => void = () => {},
  sessions = () => runs.deliverySessions(), asker = askHost, now = Date.now) {
  const filter = (token: string, data: MessageReadResult): MessageReadResult => {
    if (!runs.answersOnly.has(token)) return data
    const once = runs.wakes.mayWakeFor(token)
    const messages = wakeMessages(data).filter(one => answersQuestion(one, once))
    return { ...data, messages, unread: messages.length }
  }
  const options = { module, queues: false, now, sessions, filter, asker, log }
  if (runs.durable) return messageDelivery({
    ...options, durable: true,
    type: (key, text, messages) => submission(report => runs.deliver(key, text, messages, report)),
    resume: (key, text, messages) => submission(report => runs.resumeFor(key, text, messages, report)),
  })
  return messageDelivery({ ...options, durable: false, type: runs.deliver.bind(runs), resume: runs.resumeFor.bind(runs) })
}

/** How long one listing of the sessions serves every project's delivery: the looks of one moment read the files once. */
export const LISTED_FOR_MS = 250

/** One project's delivery, as `deliveriesOf` drives it. */
export interface ProjectDelivery {
  tick(sessions?: readonly string[]): Promise<number>
  look(): Promise<number>
}

/**
 * Delivery, one loop per project (#548). The host knocks with the project whose messages changed
 * (`agent.delivery`, `{ project }`); one loop for every session made each knock ask the host about
 * every session in every project (`messages.read`, and the host's check of this server behind each),
 * and nearly every answer was the one before. Now a knock looks at that project's sessions only; each
 * loop keeps its own safety interval, and one timer looks at every project together, so the looks of
 * one moment share one listing of the sessions. A project's loop may resume up to its own limit of
 * conversations a minute. `make` builds a project's loop from the
 * sessions it is to look at (`deliveryOf` with those).
 */
export function deliveriesOf(
  list: () => DeliverySession[],
  projectOf: (key: string) => string | undefined,
  make: (sessions: () => DeliverySession[]) => ProjectDelivery,
  options: { now?: () => number; rootOf?: (path: string) => string } = {},
) {
  const now = options.now ?? Date.now
  const rootOf = options.rootOf ?? ((path: string) => path)
  const each = new Map<string, ProjectDelivery>()
  let listed: { at: number; sessions: DeliverySession[] } | null = null
  let timer: ReturnType<typeof setInterval> | null = null
  const sessions = (): DeliverySession[] => {
    if (!listed || now() - listed.at >= LISTED_FOR_MS) listed = { at: now(), sessions: list() }
    return listed.sessions
  }
  const of = (project: string): ProjectDelivery => {
    let one = each.get(project)
    if (!one) {
      one = make(() => sessions().filter((session) => projectOf(session.key) === project))
      each.set(project, one)
    }
    return one
  }
  /* Every project a session is listed in has its loop: one that appears later gets one at the next sweep. */
  const sweep = () => {
    for (const session of sessions()) {
      const project = projectOf(session.key)
      if (project) of(project)
    }
  }
  /** One look at every project, as the timer runs it. */
  const lookAll = async (): Promise<number> => {
    sweep()
    let done = 0
    for (const one of [...each.values()]) done += await one.look()
    return done
  }
  return {
    /**
     * A knock: the project's sessions are asked about now — only those it names (`sessions`, protocol 2.162.0), else
     * every one. Without a project (an older host): every project's.
     */
    async tick(project?: string, sessions?: readonly string[]): Promise<number> {
      sweep()
      if (project !== undefined) {
        const root = rootOf(project)
        return each.has(root) ? of(root).tick(sessions) : 0
      }
      let done = 0
      for (const one of [...each.values()]) done += await one.tick(sessions)
      return done
    },
    look: lookAll,
    start(): void {
      if (timer) return
      timer = setInterval(() => void lookAll(), WAKE_EVERY_MS)
      ;(timer as { unref?: () => void }).unref?.()
    },
    stop(): void {
      if (timer) clearInterval(timer)
      timer = null
    },
    /** The projects that have a loop, for tests. */
    projects: (): string[] => [...each.keys()],
  }
}

import type { QuestionWakes, JobSaid } from './answer-wake.js'
import type { DeliveryState } from 'kehikot-module-protocol'

interface DeliveryRun {
  what: string
  ended: boolean
  rested: boolean
  id: string
  settled: string | null
  projectPath: string
  token: string | null
  joined: unknown
  owned: boolean
}

interface RecordedSession {
  token?: string
  ignored?: unknown
  added: string
  lastActive?: string | null
  decision?: { at: number }
  background?: boolean
}

/** Reserve every live identity before testing eligibility. A refused run must never
 * reappear as an asleep conversation under an alias. */
export function deliverySessions<R extends DeliveryRun, P extends { sessions: Record<string, RecordedSession> }, A>(port: {
  runs: Iterable<R>
  held: Set<string>
  reserve?(run: R, held: Set<string>): void
  eligible(run: R, key: string): boolean
  listed?(key: string, project: string): void
  state(run: R): DeliveryState
  wakeHeld?(run: R): boolean
  settings(project: string): { wakeOnMessages: boolean; actOnMessages: boolean }
  projects: Iterable<string>
  read(project: string): { ok: true; value: P } | { ok: false }
  place(record: P, id: string): A | null
  asleep: { clear(): void }
  remember(id: string, project: string, at: A, entry: RecordedSession): void
  answersOnly: Set<string>
  wakes: QuestionWakes
  unviewed: ReadonlyMap<string, JobSaid>
  since(): number
}): DeliverySession[] {
  const out: DeliverySession[] = []
  const held = port.held
  for (const run of port.runs) {
    if (run.what !== 'session' || run.ended) continue
    const key = run.settled ?? run.id
    held.add(key)
    held.add(run.id)
    port.reserve?.(run, held)
    if (run.rested || !port.eligible(run, key)) continue
    const settings = port.settings(run.projectPath)
    port.listed?.(key, run.projectPath)
    out.push({
      key,
      token: run.token,
      own: run.token !== null && (run.joined === null || run.owned),
      state: port.state(run),
      wake: settings.wakeOnMessages && !port.wakeHeld?.(run),
      act: settings.actOnMessages,
    })
  }
  port.asleep.clear()
  port.answersOnly.clear()
  port.wakes.relist()
  const since = port.since()
  for (const projectPath of port.projects) {
    const read = port.read(projectPath)
    if (!read.ok) continue
    const settings = port.settings(projectPath)
    for (const [id, entry] of Object.entries(read.value.sessions)) {
      if (held.has(id) || !entry.token || entry.ignored) continue
      const used = Date.parse(entry.lastActive ?? entry.added)
      /* Used longer ago, and asking the person something: listed for their answer alone (`deliveryOf`). */
      if (!Number.isFinite(used) || (used < since && !entry.decision)) continue
      const at = port.place(read.value, id)
      if (!at) continue
      if (used < since) port.answersOnly.add(entry.token)
      port.remember(id, projectPath, at, entry)
      port.listed?.(id, projectPath)
      out.push({
        key: id,
        token: entry.token,
        own: true,
        /* A job waiting at its prompt on the question it asked is typed into once per question (#694, the kit's `answer-wake`). */
        state: port.wakes.state(id, entry.token, entry.decision?.at ?? null, port.unviewed.get(id)),
        wake: settings.wakeOnMessages,
        act: settings.actOnMessages,
      })
    }
  }
  return out
}
