import { wakeMessages, type MessageReadResult, TURN_EVENTS, type TurnEnd } from 'kehikot-module-protocol'
import { answersQuestion } from './answer-wake.js'
import { deliveryOf, type DeliveryRuns } from './delivery.js'
import { sessionServers, type SocketRuns } from './sockets.js'
import { fenced } from '../run/fence.js'
import { CLOSED, type Opening, type WatchOpening } from '../run/opening.js'
import { type Viewer, type Screen, type Spawn } from '../run/pty.js'
import type { Refusal } from '../run/project.js'
import { askHost, hostPlace, watchKnownProjects, type KnownProjectsOptions, type KnownProjects } from 'kehikot-module-protocol/serve'
import { stepRecorder } from '../record/turns.js'
import { processRuns } from '../run/session.js'
import { ACTIVITY_LABEL, clip } from '../run/rows.js'
import type { FindProviders } from './work-queue.js'

export function noticeAsks(end: TurnEnd): string {
  const says = TURN_EVENTS.find((one) => one.id === end.event)?.says ?? 'Waiting for you'
  return clip(end.label ? `${says}: ${end.label}` : says, ACTIVITY_LABEL)
}

export const SOCKET = '/session'
export const TERM = 'xterm-256color'
export const SCROLLBACK = 5000
export const REMIND_EVERY = 5_000
export const ASLEEP_FOR = 24 * 60 * 60_000
export const CUTOFF_TAIL = 1024 * 1024
export const RESUME_SETTING = 'Resume conversations cut off by a restart'

interface Emulator {
  loadAddon(addon: { activate(terminal: never): void; dispose(): void }): void
  write(data: string, done?: () => void): void
  resize(cols: number, rows: number): void
  dispose(): void
}
interface Serializer {
  serialize(): string
  activate(terminal: never): void
  dispose(): void
}
type Library<T> = T & { default?: T }

/** Libraries are loaded by the module, so server startup never needs a terminal. */
export async function screenOf(
  cols: number,
  rows: number,
  libraries: Promise<
    [
      Library<{ Terminal: new (options: { cols: number; rows: number; scrollback: number; allowProposedApi: boolean }) => Emulator }>,
      Library<{ SerializeAddon: new () => Serializer }>,
    ]
  >,
): Promise<Screen> {
  const [xterm, addon] = await libraries
  const { Terminal } = xterm.default ?? xterm
  const { SerializeAddon } = addon.default ?? addon
  const terminal = new Terminal({ cols, rows, scrollback: SCROLLBACK, allowProposedApi: true })
  const serializer = new SerializeAddon()
  terminal.loadAddon(serializer)
  return {
    write: (data, done) => terminal.write(data, done),
    resize: (c, r) => terminal.resize(c, r),
    serialize: () => serializer.serialize(),
    dispose: () => terminal.dispose(),
  }
}

type Log = (line: string) => void
type ProjectRoot = (path: string) => { ok: true; value: string } | { ok: false }

export function projectWatcher(module: string, projectRoot: ProjectRoot) {
  return function keptProjects(runs: { know(path: string): void }, options: Partial<Omit<KnownProjectsOptions, 'know'>> = {}): KnownProjects {
    return watchKnownProjects({
      module,
      know: (path) => {
        const root = projectRoot(path)
        if (root.ok) runs.know(root.value)
      },
      ...options,
    })
  }
}

interface Server {
  endAll(): void
  remindStalls(): number
  delivery: unknown
}
type Wiring<R extends Server> = Parameters<typeof processRuns<R>>[1]
export function sessionProcess<R extends Server>(
  key: symbol,
  module: string,
  log: Log,
  port: {
    Runs: new (options: {
      log: Log
      spawn: Spawn
      screen: (cols: number, rows: number) => Promise<Screen>
      services: FindProviders
      recorder: ReturnType<typeof stepRecorder>
    }) => R
    load: Wiring<R>['load']
    headless(cols: number, rows: number): Promise<Screen>
    askedProviders(module: string): FindProviders
    deliveryOf(runs: R, log: Log): ReturnType<Wiring<R>['delivery']>
    keptProjects(runs: R, options: { log: Log }): { start(): void }
    sweepKits(): number
    afterProjects?(): void
  },
) {
  return processRuns<R>(key, {
    terminal: TERM,
    load: port.load,
    create: (spawn) =>
      new port.Runs({
        log,
        spawn,
        screen: port.headless,
        services: port.askedProviders(module),
        recorder: stepRecorder({ module, hostPlace, askHost }),
      }),
    delivery: (runs) => port.deliveryOf(runs, log),
    projects: (runs) => port.keptProjects(runs, { log }),
    afterProjects: port.afterProjects,
    remind: { every: REMIND_EVERY, tick: (runs) => runs.remindStalls() },
    sweep: port.sweepKits,
    swept: (swept) =>
      log(`${module.slice(module.lastIndexOf('.') + 1)}: removed ${swept} session folder${swept === 1 ? '' : 's'} a stopped process left behind`),
  })
}

export function serverFor<R extends Server>(
  module: string,
  port: Omit<Parameters<typeof sessionProcess<R>>[3], 'headless'> & { libraries: () => Parameters<typeof screenOf>[2] },
) {
  const key = Symbol.for(module + '.runs')
  const headless = (cols: number, rows: number) => screenOf(cols, rows, port.libraries())
  const theRuns = (log: Log = () => {}) => sessionProcess<R>(key, module, log, { ...port, headless })
  return { theRuns, headless }
}

export const TELL_ENV = { port: 'KEHIKOT_TELL_PORT', secret: 'KEHIKOT_TELL_SECRET', session: 'KEHIKOT_TELL_SESSION' } as const
export const quoted = (text: string): string => `'${text.replace(/'/g, `'\\''`)}'`
export function tellCommand(defaultScript: string) {
  return (event: string, script = defaultScript) => `/bin/sh ${quoted(script)} ${event}`
}
export interface UpgradeServer<Request, Socket, Head> {
  on(event: 'upgrade', listener: (request: Request, socket: Socket, head: Head) => void): unknown
}

export function localServer<
  R extends object,
  O extends Opening | WatchOpening,
  T extends Server &
    Pick<SocketRuns<R, O>, 'detach' | 'type' | 'look' | 'command' | 'resize'> & {
      port: () => number | null
      install(request: Extract<Opening, { what: 'install' }>, viewer: Viewer): Promise<R | Refusal>
      open(request: Extract<Opening, { what: 'session' }>, viewer: Viewer): Promise<R | Refusal>
      watchOne?(request: WatchOpening, viewer: Viewer): R | Refusal
    },
>(module: string, opening: (raw: string) => O | string, port: Parameters<typeof serverFor<T>>[1]) {
  const server = serverFor<T>(module, port)
  const name = module.slice(module.lastIndexOf('.') + 1)
  const sockets = sessionServers<R, O, T>(name, SOCKET, fenced, server.theRuns, opening, async (runs, said, viewer) => {
    if (said.what === 'install') return runs.install(said, viewer)
    if (said.what === 'watch') return runs.watchOne?.(said, viewer) ?? { code: CLOSED.refused, why: 'This module does not support a terminal watch.' }
    return runs.open(said, viewer)
  })
  return { ...server, ...sockets }
}

export function localDelivery<R extends DeliveryRuns>(module: string) {
  return (runs: R, log: Log = () => {}, sessions = () => runs.deliverySessions(), ask = askHost) => deliveryOf(module, runs, log, sessions, ask)
}

export function terminalLibraries(
  load: () => Promise<Awaited<Parameters<typeof screenOf>[2]>[0]>,
  serialize: () => Promise<Awaited<Parameters<typeof screenOf>[2]>[1]>,
) {
  return () => Promise.all([load(), serialize()])
}

export function terminalServer<
  R extends object,
  O extends Opening | WatchOpening,
  T extends Server &
    DeliveryRuns &
    Pick<SocketRuns<R, O>, 'detach' | 'type' | 'look' | 'command' | 'resize'> & {
      know(path: string): void
      port: () => number | null
      install(request: Extract<Opening, { what: 'install' }>, viewer: Viewer): Promise<R | Refusal>
      open(request: Extract<Opening, { what: 'session' }>, viewer: Viewer): Promise<R | Refusal>
      watchOne?(request: WatchOpening, viewer: Viewer): R | Refusal
      delivery: { tick(sessions?: readonly string[]): Promise<number> } | null
    },
>(
  module: string,
  opening: (raw: string) => O | string,
  root: ProjectRoot,
  port: Omit<Parameters<typeof localServer<R, O, T>>[2], 'deliveryOf' | 'keptProjects'>,
) {
  const keptProjects = projectWatcher(module, root)
  const deliveryOf = localDelivery<T>(module)
  const server = localServer<R, O, T>(module, opening, { ...port, keptProjects, deliveryOf })
  return { ...server, keptProjects, deliveryOf }
}

/** Limit a question-only wake to a direct answer. Each module still owns its writer and acknowledgement policy. */
export function questionFilter(runs: Pick<DeliveryRuns, 'answersOnly' | 'wakes'>) {
  return (token: string, data: MessageReadResult): MessageReadResult => {
    if (!runs.answersOnly.has(token)) return data
    const once = runs.wakes.mayWakeFor(token)
    const messages = wakeMessages(data).filter((one) => answersQuestion(one, once))
    return { ...data, messages, unread: messages.length }
  }
}
