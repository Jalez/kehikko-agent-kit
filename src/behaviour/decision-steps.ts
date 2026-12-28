import type { Decision } from '../run/decisions.js'
import { agentMessageSchema, typedMessages } from 'kehikot-module-protocol'
import type { StepDefinition } from './gherkin.js'

interface DecisionRow {
  id: string
  detail: string
  state?: string
  session?: string | null
  question?: { choices?: readonly string[] | null; text: string } | null
}

interface Assertions {
  (value: unknown): { toEqual(expected: unknown): void; toBe(expected: unknown): void; toBeUndefined(): void; toBeTruthy(): void; toHaveLength(length: number): void; toContain(value: string): void; not: { toBe(expected: unknown): void } }
  any(kind: NumberConstructor): unknown
}

export function decisionPair(expect: Assertions, inboxModule: string, ID: string, session: string, first: string, second: string, pending: () => Promise<readonly DecisionRow[]>) {
  const item = (id: string) => `${session}:decision:${id}`
  const code = async (id: string) => (await pending()).find(row => row.id === item(id))!.detail.split(' ')[4]!
  const message = agentMessageSchema.parse({
    id: 1, at: new Date().toISOString(), from: { module: inboxModule, name: 'Inbox', person: true, session: null, place: { epic: null, kehikko: null } },
    to: { session: { module: ID, session } }, answers: 'Proceed?', answerItem: { module: ID, id: item(first) }, body: 'Yes',
  })
  return {
    message, code, item,
    async both() {
      expect(first).not.toBe(second)
      for (const row of await pending()) expect(row.question?.choices).toEqual(['Yes', 'No'])
      expect((await pending()).map(row => row.id).sort()).toEqual([item(first), item(second)].sort())
    },
    async savedChoice() {
      const question = (await pending()).find(row => row.question?.text === 'Which branch?')!
      expect(question.question?.choices).toEqual(['Main', 'Release'])
      const choice = question.question!.choices![1]!
      return { ...message, answers: question.question!.text, answerItem: { module: ID, id: question.id }, body: choice }
    },
    answered(rows: readonly DecisionRow[], outcomes: unknown[], time: number) {
      const closed = rows.filter(row => row.id.includes(':decision:'))
      expect(closed.map(row => row.id).sort()).toEqual([item(first), item(second)].sort())
      for (const row of closed) {
        expect(row.state).toBe('done')
        expect(row.session).toBe(session)
        expect(row.question).toBeUndefined()
        expect(row.detail).toBe('answered')
      }
      expect(outcomes).toEqual([{ kind: 'answered', at: time, answer: 'Yes' }, { kind: 'answered', at: expect.any(Number), answer: 'No' }])
    },
  }
}

type DecisionCase = Record<'adopted' | 'unrelated' | 'both' | 'inbox' | 'restored' | 'reply' | 'answered' | 'expire' | 'retire' | 'retired', () => unknown>

export function decisionStepsFor<W extends object>(
  step: (pattern: string, run: StepDefinition<W>['run']) => void,
  cases: WeakMap<W, DecisionCase>,
) {
  step('I answer a third question by choosing a saved Inbox option after restart', w => cases.get(w)!.adopted())
  step('I start another task and a report wakes the session', w => cases.get(w)!.unrelated())
  step('both questions still need me', w => cases.get(w)!.both())
  step('I answer the first question from the Inbox', w => cases.get(w)!.inbox())
  step('only the second question needs me after restart', w => cases.get(w)!.restored())
  step('I reply to the second question by code in chat', w => cases.get(w)!.reply())
  step('both answers are recorded against their own questions', w => cases.get(w)!.answered())
  step('neither question reopens when its closure notice expires', w => cases.get(w)!.expire())
  step('I confirm the second question replaces the first and cancel the second', w => cases.get(w)!.retire())
  step('the record shows the replacement and cancellation', w => cases.get(w)!.retired())
}

/** Launch an isolated terminal with a controllable clock and no provider processes. */
export function decisionTerminal<Program, Screen>(program: Program, screen: Screen, now: () => number) {
  return {
    program: { ...program, active: async () => ({ known: true as const, active: [] }) },
    spawn: () => ({ pid: 0, write() {}, resize() {}, kill() {}, onData() {}, onExit() {} }),
    now, port: () => 9, doors: async () => [], place: async () => null,
    screen, every: null, watchEvery: null, meterEvery: null,
  }
}

export async function askForBranch(
  token: string, project: string, remember: (token: string, project: string) => unknown,
  answer: (method: string, path: string, query: URLSearchParams, body: Record<string, unknown>, ticket: null) => Promise<{ status: number } | null>,
) {
  remember(token, project)
  return answer('POST', '/mcp', new URLSearchParams({ 'kehikot-place': token }), {
    jsonrpc: '2.0', id: 1, method: 'tools/call',
    params: { name: 'tell_finished', arguments: { event: 'needs-decision', label: 'Which branch?', choices: ['Main', 'Release'] } },
  }, null)
}

type HookAnswer = (method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null, ticket: string | null) =>
  Promise<{ raw?: { bytes: unknown } | null; status: number } | null>

/** Record what the real context hook allowed to leave the shell, including empty requests. */
export function decisionDoor<Server>(
  answer: HookAnswer,
  serve: (options: { hostname: string; port: number; fetch(request: Request): Promise<Response> }) => Server,
) {
  const bodies: string[] = []
  const replies: string[] = []
  const server = serve({
    hostname: '127.0.0.1', port: 0,
    async fetch(request) {
      const url = new URL(request.url)
      const body = await request.text()
      bodies.push(body)
      const reply = await answer(request.method, url.pathname, url.searchParams, body ? JSON.parse(body) : null, request.headers.get('x-module-ticket'))
      const text = reply?.raw ? String(reply.raw.bytes) : null
      if (text) replies.push(text)
      return new Response(text, { status: reply?.status ?? 404 })
    },
  })
  return { server, bodies, replies }
}

export async function checkContextHook(
  expect: Assertions,
  door: { server: { port?: number; stop(force: boolean): unknown }; bodies: string[]; replies: string[] },
  options: {
    code(): Promise<string>
    prepare(origin: string): void
    invoke(prompt: string): Promise<number>
    expected: Record<string, string>
  },
) {
  const { server, bodies, replies } = door
  try {
    options.prepare(`http://127.0.0.1:${server.port}`)
    for (const prompt of ['Do something else', 'reply tomorrow please', `reply ${await options.code()} No`]) {
      expect(await options.invoke(prompt)).toBe(0)
    }
    expect(bodies[0]).toBe('')
    expect(bodies[1]).toBe('')
    expect(JSON.parse(bodies[2]!)).toEqual(options.expected)
    expect(replies.at(-1)).toContain('Proceed?')
  } finally {
    server.stop(true)
  }
}

/** Persist the third question, deliver an Inbox answer across a restart, and check expiry independently of the record. */
export function decisionLifecycle(options: {
  expect: Assertions
  pair: ReturnType<typeof decisionPair>
  first: string
  second: string
  now(): number
  advance(ms: number): void
  branch(): Promise<{ status: number } | null>
  restart(recover: boolean): Promise<void>
  deliver(): Promise<void>
  receive(message: ReturnType<typeof decisionPair>['message']): void
  pending(): Promise<readonly DecisionRow[]>
  rows(): Promise<readonly DecisionRow[]>
  history(): Decision[]
  chat(prompt: string): unknown
  flush?(): Promise<unknown>
  checkRestored?(): Promise<void>
  beforeRetire?(): Promise<void>
  checkSaved?(): Promise<void>
}) {
  const { expect, pair, first, second, now, advance, pending, history, chat } = options
  return {
    async adopted() {
      expect((await options.branch())?.status).toBe(200)
      await options.restart(true)
      await options.checkSaved?.()
      options.receive(await pair.savedChoice())
      await options.flush?.()
      expect(history().at(-1)?.closed).toEqual({ at: now(), kind: 'answered', answer: 'Release' })
    },
    both: pair.both,
    async inbox() {
      advance(60_000)
      await options.deliver()
      await options.restart(true)
    },
    async restored() {
      if (options.checkRestored) await options.checkRestored()
      else options.receive(pair.message)
      expect((await pending()).map(row => row.id)).toEqual([pair.item(second)])
      expect((await pending())[0]?.question?.choices).toEqual(['Yes', 'No'])
    },
    async answered() {
      expect(await pending()).toHaveLength(0)
      pair.answered(await options.rows(), history().map(one => one.closed), now())
    },
    async expire() {
      advance(25 * 60 * 60 * 1000)
      await options.restart(false)
      expect((await options.rows()).filter(row => row.id.includes(':decision:'))).toHaveLength(0)
      expect(history().map(one => one.closed?.kind)).toEqual(['answered', 'answered'])
    },
    async retire() {
      await options.beforeRetire?.()
      await chat(`supersede ${await pair.code(first)} ${await pair.code(second)}`)
      await chat(`cancel ${await pair.code(second)}`)
    },
    async retired() {
      await options.flush?.()
      expect(history().map(one => one.closed)).toEqual([{ kind: 'superseded', at: now(), by: second, confirmed: true }, { kind: 'cancelled', at: now() }])
    },
  }
}

const decisionPlace = () => ({ epic: 'auth', parts: [] as string[], kehikko: { key: 'k1a2b3c4' } })

/** Use a fresh transcript and a real terminal, then keep reading decisions from the persisted session. */
export function decisionSession(
  world: { project: string; conversation(title: string): string },
  expect: Assertions,
  born: (project: string, place: ReturnType<typeof decisionPlace>, session: string, token: null) => { ok: boolean },
  readPlaces: (project: string) => { ok: true; value: { sessions: Record<string, { decisions?: Decision[] }> } } | { ok: false; error: string },
) {
  const session = world.conversation('Decision')
  const project = world.project
  const place = decisionPlace()
  expect(born(project, place, session, null).ok).toBe(true)
  const history = () => {
    const read = readPlaces(project)
    if (!read.ok) throw new Error(read.error)
    return read.value.sessions[session]!.decisions!
  }
  async function open<R extends object>(
    start: (request: { what: 'session'; projectPath: string; place: ReturnType<typeof decisionPlace>; session: string; cols: number; rows: number },
      viewer: { output(): void; say(): void; close(): void }) => Promise<R>,
  ) {
    const live = await start({ what: 'session', projectPath: project, place, session, cols: 80, rows: 24 }, { output() {}, say() {}, close() {} })
    if ('code' in live) throw new Error('why' in live ? String(live.why) : 'Session refused')
    return live as Exclude<R, { code: unknown }>
  }
  return { session, project, history, open }
}

export function askDecision(
  expect: Assertions, start: () => void, finish: () => void,
  tell: (event: 'needs-decision', label: string, choices: string[]) => unknown,
  current: () => string,
) {
  return () => {
    start()
    expect(tell('needs-decision', 'Proceed?', ['Yes', 'No'])).toBeTruthy()
    finish()
    return current()
  }
}

type Message = ReturnType<typeof decisionPair>['message']
interface QuestionRuns {
  inboxOf(project: string): Promise<readonly (DecisionRow & { event?: string | null })[]>
  tellFinished(token: string, event: 'needs-decision' | 'done', text: string, choices?: string[]): unknown
  context(event: string, session: string, token: string, text: string): unknown
  received(token: string, messages: Message[]): void
  deliver(session: string, text: string, messages: Message[]): boolean
  heardPrompt(session: string, time: number): void
  readCutOffs(project: string, force: true): Promise<unknown>
  know(project: string): void
}

/** A terminal with context hooks. Replies use the current server even after the initial terminal is gone. */
export function contextQuestions(options: {
  expect: Assertions; module: string; inbox: string; session: string; project: string; token: string
  event: string
  signal(event: string): void
  type(text: string): void
  current(): string
  runs(): QuestionRuns
  first?: string
  clock: { time: number }
  restart(): void
  history(): Decision[]
  branch: Parameters<typeof decisionLifecycle>[0]['branch']
}) {
  const { expect, session, project, token, signal, event, runs, clock, history, branch } = options
  const ask = askDecision(expect, () => signal(event), () => signal('Stop'),
    (name, text, choices) => runs().tellFinished(token, name, text, choices), options.current)
  const first = options.first ?? ask()
  const second = ask()
  const rows = () => runs().inboxOf(project)
  const pending = async () => (await rows()).filter(row => row.event === 'needs-decision')
  const pair = decisionPair(expect, options.inbox, options.module, session, first, second, pending)
  const { message, code } = pair
  const chat = (text: string) => runs().context(event, session, token, text)
  const lifecycle = {
    expect, pair, first, second, chat, pending, history, branch, rows,
    now: () => clock.time, advance: (ms: number) => { clock.time += ms },
    async restart(recover: boolean) {
      options.restart()
      if (recover) runs().know(project)
    },
    async deliver() { expect(runs().deliver(session, typedMessages([message]), [message])).toBe(true) },
    receive: (reply: Message) => runs().received(token, [reply]),
  }
  async function unrelated(includeReport = false) {
    options.type('New task\r')
    signal(event)
    runs().tellFinished(token, 'done', '')
    signal('Stop')
    clock.time += 60_000
    runs().heardPrompt(session, clock.time)
    await runs().readCutOffs(project, true)
    const report = { ...message, from: { ...message.from, person: false }, body: `reply ${await code(first)} Yes` }
    const framed = typedMessages([report])
    expect(runs().deliver(session, framed, [report])).toBe(true)
    await chat(framed)
    runs().received(token, [{ ...message, answerItem: undefined }, { ...message, to: { project: true } }, ...(includeReport ? [report] : [])])
  }
  return { lifecycle, unrelated, first, second, pending, message, code, item: pair.item, chat }
}

export function prepareContextHook(project: string, token: string, source: string, tools: {
  join(...paths: string[]): string
  copyFileSync(from: string, to: string): void
  mkdirSync(path: string): unknown
  writeFileSync(path: string, value: string): void
}) {
  const { join, copyFileSync, mkdirSync, writeFileSync } = tools
  const hook = join(project, 'context.sh')
  return {
    hook,
    prepare(origin: string) {
      copyFileSync(source, hook)
      mkdirSync(join(project, 'kehikot'))
      writeFileSync(join(project, 'kehikot', 'token'), token)
      writeFileSync(join(project, 'kehikot', 'origin'), origin)
    },
  }
}

/** Recreating the server must preserve the test clock and reopen only when recovery is requested. */
export async function openQuestions<R extends { open: Parameters<ReturnType<typeof decisionSession>['open']>[0] }>(
  session: ReturnType<typeof decisionSession>, create: (now: () => number) => R,
) {
  const clock = { time: Date.now() }
  const make = () => create(() => clock.time)
  const initial = make()
  const live = await session.open<Awaited<ReturnType<R['open']>>>((request, viewer) =>
    initial.open(request, viewer) as Promise<Awaited<ReturnType<R['open']>>>)
  return { ...session, clock, make, initial, live }
}

export function promptHook(
  session: string, project: string, second: string,
  execute: (input: string) => Promise<number>,
) {
  return {
    invoke(prompt: string) {
      return execute(JSON.stringify({ session_id: session, prompt, cwd: project, transcript_path: 'private' }))
    },
    expected: { session_id: session, prompt: `reply ${second.slice(0, 8)} No` },
  }
}

/** A prompt addressed to the second of two identical questions goes through the real shell and HTTP door. */
export async function replyThroughShell(options: {
  expect: Assertions; token: string; project: string; session: string; second: string; source: string
  code(id: string): Promise<string>
  rememberPlaced(token: string, project: string): unknown
  decisionDoor(): Parameters<typeof checkContextHook>[1]
  execute(hook: string, input: string): Promise<number>
} & Parameters<typeof prepareContextHook>[3]) {
  const { expect, token, project, session, second, source, code, rememberPlaced, decisionDoor, execute } = options
  rememberPlaced(token, project)
  const { hook, prepare } = prepareContextHook(project, token, source, options)
  await checkContextHook(expect, decisionDoor(), {
    code: () => code(second), prepare,
    ...promptHook(session, project, second, input => execute(hook, input)),
  })
}
