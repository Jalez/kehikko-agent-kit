/** A session's questions in issue order. Only old records lack an id. */
export interface KeptDecision {
  at: number
  text: string
  choices: string[]
  id?: string
}

export type Closure = { at: number } & (
  | { kind: 'answered'; answer: string }
  | { kind: 'cancelled' }
  | { kind: 'superseded'; by: string; confirmed: true }
)

export interface Decision extends KeptDecision {
  id: string
  closed?: Closure
}

export interface DecisionRecord {
  /** Latest pending question for readers of the old format. */
  decision?: KeptDecision
  decisions?: Decision[]
}

/** Old sessions could hold just one question. Give it a stable address even before the first write. */
function identified(question: KeptDecision): Decision {
  const { at, text, choices } = question
  return { at, text, choices: [...choices], id: question.id ?? `legacy-${at}` }
}

function history(entry: DecisionRecord): Decision[] {
  // Once migrated, a stale mirror must never bring a closed question back.
  return entry.decisions?.length ? entry.decisions : entry.decision ? [identified(entry.decision)] : []
}

export function pendingDecisions(entry: DecisionRecord): Decision[] {
  return history(entry).filter(one => !one.closed)
}

function write(entry: DecisionRecord, decisions: Decision[]): boolean {
  entry.decisions = decisions
  const latest = pendingDecisions(entry).at(-1)
  if (latest) entry.decision = identified(latest)
  else delete entry.decision
  return true
}

/** Mint a fresh id once per question, then pass that same id on every retry. */
export function keepDecision(entry: DecisionRecord, question: KeptDecision): boolean {
  const all = history(entry)
  const next = readQuestion(question)
  if (!next || all.some(one => one.id === next.id)) return false
  return write(entry, [...all, next])
}

/** Apply inside the session record edit after delivery. The first closure is final. */
export function closeDecision(entry: DecisionRecord, id: string, closure: Closure): boolean {
  const all = history(entry)
  const index = all.findIndex(one => one.id === id && !one.closed)
  const closed = readClosure(closure)
  if (index < 0 || !closed) return false
  if (closed.kind === 'superseded' && !all.some((one, i) => i > index && one.id === closed.by && !one.closed)) return false
  return write(entry, all.map((one, i) => i === index ? { ...one, closed } : one))
}

export const decisionItem = (session: string, id: string): string => `${session}:decision:${id}`

function readQuestion(value: unknown): Decision | null {
  if (!value || typeof value !== 'object') return null
  const { at, text, choices, id } = value as Partial<KeptDecision>
  if (typeof at !== 'number' || !Number.isFinite(at) || typeof text !== 'string' || !text.trim()) return null
  if (!Array.isArray(choices) || !choices.every(choice => typeof choice === 'string')) return null
  if (id !== undefined && (typeof id !== 'string' || !/^[a-zA-Z0-9._-]+$/.test(id))) return null
  return identified({ at, text, choices, id })
}

function readClosure(value: unknown): Closure | null {
  if (!value || typeof value !== 'object') return null
  const closure = value as Closure
  const { kind, at } = closure
  if (!Number.isFinite(at)) return null
  if (kind === 'cancelled') return { kind, at }
  if (kind === 'answered' && typeof closure.answer === 'string' && closure.answer.trim()) return { kind, at, answer: closure.answer }
  if (kind === 'superseded' && closure.confirmed === true && typeof closure.by === 'string' && closure.by) {
    return { kind, at, by: closure.by, confirmed: true }
  }
  return null
}

/** Read just the question fields of a session, rebuilding the compatibility mirror from history. */
export function readDecisions(value: unknown): DecisionRecord {
  if (!value || typeof value !== 'object') return {}
  const source = value as DecisionRecord
  if (!Array.isArray(source.decisions) || !source.decisions.length) {
    const decision = readQuestion(source.decision)
    return decision ? { decision } : {}
  }
  const questions = new Map<string, Decision>()
  for (const raw of source.decisions) {
    const question = readQuestion(raw)
    if (!question || !raw.id || questions.get(question.id)?.closed) continue
    const closed = readClosure(raw.closed)
    if (closed) question.closed = closed
    if (closed || !questions.has(question.id)) questions.set(question.id, question)
  }
  const entry: DecisionRecord = {}
  write(entry, [...questions.values()])
  return entry
}
