import { onStartingHost, type DoorsAsked, type HostPlace, type SessionDoor } from '../serve/host-place.js'
import { ambiguousHome, attachedIds, canOpenExactAt, canViewBesideAttachment, AttachmentConflict, releaseStart, reserveStart, SessionStarts } from '../record/attachment.js'
import { isDetached, type BelongRecord } from '../record/belong.js'
import { emptyPrompt } from '../page/input.js'
import type { Pty, Screen, Spawn, Viewer } from './pty.js'
import { resumeFolder, startFolder, type FolderCheck, type RunFolder } from '../serve/folder.js'
import { elsewhereOf, type Refusal } from './project.js'

const INSTALL = 'install'
const INSTALL_LOG = 16_000
const SETTLE_EVERY = 2_000
const LABEL_TRIES = 8
const TRACK_EVERY = 10_000

interface TerminalRun {
  id: string
  what: 'session' | 'install'
  pty: Pty
  screen: Screen
  settled: string | null
  label: string
  asked: number
  stirredAt: number
  printedAt: number
  trackedAt: number
  ended: boolean
  restarting: boolean
  rested: boolean
  placeless?: boolean
  joined: unknown
  idle: (() => void) | null
  state: unknown
  viewers: Set<Viewer>
  joining: Map<Viewer, string[]>
  looking: Set<Viewer>
}

interface Port<R extends TerminalRun> {
  now(): number
  log(message: string): void
  runs: Map<string, R>
  closed: Record<'installed' | 'notInstalled' | 'failed' | 'moved' | 'rested' | 'ended', number>
  program(): {
    find(): { file: string | null } | Promise<{ file: string | null }>
    supports(file: string): Promise<{ ok: boolean }>
    install(): { line: string }
    explain(output: string, code: number, line: string): string
  }
  home(): string
  environment(): NodeJS.ProcessEnv
  screen(cols: number, rows: number): Screen | Promise<Screen>
  spawn: Spawn
  create(initial: ReturnType<typeof installer>): R
  attach(run: R, viewer: Viewer, cols: number, rows: number, how: 'install'): void
  settle(run: R): Promise<void>
  track(run: R): Promise<void>
  cleanup(run: R): void
  forget(id: string): void
  tell(run: R): void
  release(run: R): void
  stir?(): void
  retryQuiet?: boolean
  discard?(run: R): boolean
  isolated?(run: R): boolean
  background?(run: R): Promise<boolean>
}

function terminalState(pty: Pty, screen: Screen, now: () => number, notices: number) {
  return {
    restarting: false,
    label: '',
    asked: 0,
    touched: false,
    stirredAt: now(),
    printedAt: now(),
    attendedAt: now(),
    typedAt: 0,
    state: null,
    told: null,
    turnEnd: null,
    decision: null,
    agents: new Map(),
    found: [],
    stateSince: now(),
    turned: false,
    seen: false,
    notices: { left: notices, at: now() },
    background: 0,
    rested: false,
    trackedAt: now(),
    idle: null,
    startedAt: now(),
    pty,
    screen,
    viewers: new Set<Viewer>(),
    joining: new Map<Viewer, string[]>(),
    looking: new Set<Viewer>(),
    ended: false,
    prompt: emptyPrompt(),
  }
}

function installer(pty: Pty, screen: Screen, now: () => number, notices: number) {
  return {
    ...terminalState(pty, screen, now, notices),
    what: 'install' as const,
    id: INSTALL,
    settled: null,
    projectPath: '',
    cwd: '',
    projectId: null,
    place: null,
    at: null,
    key: null,
    secret: null,
    joined: null,
    copyOf: null,
    unchecked: null,
    token: null,
    doors: [],
    config: null,
    plugin: null,
    owned: false,
    kept: null,
    status: null,
    statusAt: 0,
    idleAt: 0,
  }
}

/** One lifecycle per module. Each PTY has its own decoder and settlement clock. */
export class RunLifecycle<R extends TerminalRun> {
  private installs = new WeakMap<R, { line: string; output: string }>()

  constructor(private readonly port: Port<R>, private readonly notices: number) {}

  session(pty: Pty, screen: Screen) {
    return {
      ...terminalState(pty, screen, () => this.port.now(), this.notices),
      what: 'session' as const,
      statusAt: this.port.now(),
    }
  }

  /** Build the environment only after screen setup. The provider owns any
   * launch reservation and must unwind it together with its temporary files. */
  async spawnSession(
    file: string, args: string[], size: { cols: number; rows: number },
    options: {
      cwd: string
      projectPath: string
      name: string
      environment(): NodeJS.ProcessEnv
      beforeSpawn?(): Refusal | null
      rollback(): void
    },
  ): Promise<{ pty: Pty; screen: Screen } | Refusal> {
    try {
      const screen = await this.port.screen(size.cols, size.rows)
      const refused = options.beforeSpawn?.()
      if (refused) {
        screen.dispose()
        options.rollback()
        return refused
      }
      const pty = await this.port.spawn(file, args, {
        cwd: options.cwd, cols: size.cols, rows: size.rows, env: options.environment(),
      })
      return { pty, screen }
    } catch (error) {
      options.rollback()
      const why = error instanceof Error ? error.message : String(error)
      this.port.log(`could not start ${file} in ${options.projectPath} — ${why}`)
      return { code: this.port.closed.failed, why: `${options.name} could not be started on this machine.` }
    }
  }

  async install(asked: { cols: number; rows: number }, viewer: Viewer): Promise<R | Refusal> {
    const { runs, closed: CLOSED } = this.port
    const running = runs.get(INSTALL)
    if (running) {
      this.port.attach(running, viewer, asked.cols, asked.rows, 'install')
      return running
    }
    const found = await this.port.program().find()
    if (found.file && (await this.port.program().supports(found.file)).ok) {
      return { code: CLOSED.installed, why: `installed at ${found.file}` }
    }
    const line = this.port.program().install().line
    let pty: Pty
    let screen: Screen
    try {
      screen = await this.port.screen(asked.cols, asked.rows)
      pty = await this.port.spawn('/bin/sh', ['-c', line], {
        cwd: this.port.home(),
        cols: asked.cols,
        rows: asked.rows,
        env: this.port.environment(),
      })
    } catch (error) {
      this.port.log(`the installer could not be started — ${error instanceof Error ? error.message : String(error)}`)
      return { code: CLOSED.failed, why: 'the installer could not be started on this machine' }
    }
    const run = this.port.create(installer(pty, screen, () => this.port.now(), this.notices))
    runs.set(INSTALL, run)
    this.installs.set(run, { line, output: '' })
    this.port.log(`installing, on a press in the page — ${line}`)
    run.screen.write(`$ ${line}\r\n`)
    this.follow(run)
    this.port.attach(run, viewer, asked.cols, asked.rows, 'install')
    return run
  }

  follow(run: R, before?: (chunk: string) => void, after?: (chunk: string) => void): void {
    const port = this.port
    let asked = 0
    let askAgain: ReturnType<typeof setTimeout> | null = null
    const unsettled = () => run.what === 'session' && (!run.settled || (!run.label && run.asked < LABEL_TRIES))
    run.pty.onData((chunk) => {
      if (port.isolated && (run.ended || port.isolated(run))) return
      port.stir?.()
      run.stirredAt = port.now()
      run.printedAt = run.stirredAt
      before?.(chunk)
      run.screen.write(chunk)
      after?.(chunk)
      if (run.what === 'install') {
        const kept = this.installs.get(run)
        if (kept) kept.output = (kept.output + chunk).slice(-INSTALL_LOG)
      }
      for (const viewer of run.viewers) viewer.output(chunk)
      for (const since of run.joining.values()) since.push(chunk)
      /* A new session exists once the program has written its record, which
         is when the person first says something. Asked when the program
         speaks rather than on a clock, and not more often than this. What it
         says inside that wait is asked about once more when the wait is over:
         the program writes its record a moment after it starts to answer a
         first prompt, so the ask that answer brings can come too soon, and a
         program that then goes quiet would not be known as recorded until it
         spoke again. */
      const since = port.now() - asked
      if (unsettled() && since >= SETTLE_EVERY) {
        asked = port.now()
        void port.settle(run)
      } else {
        if (port.retryQuiet && unsettled() && !askAgain) {
          askAgain = setTimeout(
            () => {
              askAgain = null
              if (run.ended || !unsettled()) return
              asked = port.now()
              void port.settle(run).catch(() => {})
            },
            Math.min(SETTLE_EVERY, Math.max(0, SETTLE_EVERY - since)),
          )
        }
        /* Which conversation is on screen is asked while the program speaks, and not more often than this. */
        if (run.what === 'session' && run.settled && port.now() - run.trackedAt >= TRACK_EVERY) void port.track(run).catch(() => {})
      }
    })
    run.pty.onExit(({ exitCode }) => {
      run.ended = true
      port.cleanup(run)
      run.idle?.()
      if (askAgain) clearTimeout(askAgain)
      port.runs.delete(run.id)
      if (port.discard?.(run)) return
      /* Gone: no state to show for it, and nothing held about it is still true. */
      if (run.what === 'session') {
        port.forget(run.settled ?? run.id)
        run.state = null
        port.tell(run)
      }
      void this.finish(run, exitCode)
    })
  }

  private async finish(run: R, exitCode: number): Promise<void> {
    const { closed: CLOSED } = this.port
    let code: number = run.restarting ? CLOSED.moved : run.rested ? CLOSED.rested : CLOSED.ended
    let why = run.restarting ? 'restarting in the new folder' : run.rested ? 'put away while it was quiet' : `the session ended (${exitCode})`
    if (run.what === 'install') {
      const found = await this.port.program().find()
      const done = exitCode === 0 && found.file !== null
      code = done ? CLOSED.installed : CLOSED.notInstalled
      const kept = this.installs.get(run)
      why = done ? `installed at ${found.file}` : this.port.program().explain(kept?.output ?? '', exitCode, kept?.line ?? '')
      this.port.log(`the installer exited with ${exitCode}; ${found.file ?? 'no binary found'}`)
    } else if (run.joined && this.port.background) {
      /* What ended is the view. Whether the session did is the program's to
         say, so it is asked rather than assumed either way. */
      const still = run.rested ? null : await this.port.background(run)
      if (!run.rested) why = still ? 'this view closed; the session is still running in the background' : `the background session ended (${exitCode})`
      this.port.log(`the view of background session ${run.id} closed (${exitCode})${still ? '; the session runs on' : ''}`)
    } else {
      await this.port.settle(run).catch(() => {})
      if (!run.placeless && !run.settled) this.port.release(run)
      this.port.log(`session ${run.settled ?? run.id} ended (${exitCode})`)
    }
    for (const viewer of [...run.viewers, ...run.joining.keys()]) viewer.close(code, why)
    run.viewers.clear()
    run.joining.clear()
    run.looking.clear()
    run.screen.dispose()
  }
}

type Active = Parameters<typeof elsewhereOf>[0]
type Running = { known: true } | { known: false; why: 'too-old' | 'failed' }

/** An interactive resume needs fresh consent for a second process. Check the
 * recorded folder only after consent, never substitute a newly requested one. */
export async function launchFolder<A extends Active, T extends Running>(
  project: string, settled: string | null, file: string,
  asked: { copy?: boolean; exact?: boolean; folder?: unknown },
  port: {
    name: string
    running(file: string): Promise<T>
    others(running: T, id: string): { open: A | null }
    folderFor(project: string, id: string): string | null
    checkFolder(project: string): FolderCheck
    log(line: string): void
    closed: { elsewhere: number; refused: number }
  },
): Promise<Refusal | { where: Extract<RunFolder, { ok: true }>; copyOf: A | null; unchecked: "too-old" | "failed" | null }> {
  let copyOf: A | null = null
  let unchecked: 'too-old' | 'failed' | null = null
  if (settled) {
    const running = await port.running(file)
    if (!running.known) {
      if (asked.exact) return { code: port.closed.refused, why: 'Could not verify whether that conversation is already open.' }
      unchecked = running.why
    }
    const { open } = port.others(running, settled)
    if (open && asked.copy) copyOf = open
    else if (open) {
      port.log(`${settled} is open in another ${port.name} process (pid ${open.pid ?? '?'}) — nothing was started, and the page asks`)
      return { code: port.closed.elsewhere, why: 'open in another process; nothing was started', elsewhere: elsewhereOf(open) } satisfies Refusal
    }
  }
  const where = settled
    ? resumeFolder(project, port.folderFor(project, settled), port.checkFolder(project))
    : startFolder(project, asked.folder, port.checkFolder(project))
  if (!where.ok) {
    port.log(`${settled ?? 'a new conversation'} was not run — ${where.why}`)
    return { code: port.closed.refused, why: where.why } satisfies Refusal
  }
  return { where, copyOf, unchecked }
}


/** Serialize starts per place. A failed launch gives its reservation back,
 * including when the provider throws before a terminal exists. */
export class SessionLaunches<R extends Pick<TerminalRun, 'ended' | 'what' | 'settled' | 'placeless'> & { projectPath: string; key: string | null }> {
  private readonly launches = new SessionStarts<R | Refusal>()

  start(projectPath: string, key: string, id: string, session: string | null, task: boolean,
    launch: (token?: string) => Promise<R | Refusal>,
    port: {
      runs: Map<string, R>
      refused: number
      exact?: true
      freshToken(): string
      read(project: string): { ok: true; value: BelongRecord } | { ok: false; error: string }
      change(project: string, edit: (record: BelongRecord) => void | boolean, durable: true): { ok: true } | { ok: false; error: string }
    },
  ): Promise<R | Refusal> {
    const refused = () => ({ code: port.refused, why: new AttachmentConflict().message })
    return this.launches.start(projectPath, key, session, task, async () => {
      const read = port.read(projectPath)
      if (!read.ok) return { code: port.refused, why: read.error }
      if (port.exact && (!session || !canOpenExactAt(read.value, key, session))) return refused()
      const ids = attachedIds(read.value, key)
      if (!session && ids.length) return refused()
      if (session && ambiguousHome(read.value, session)) return refused()
      const alongside = session && canViewBesideAttachment(read.value, key, session)
      if (session && ids.length && !ids.includes(session) && !alongside && !isDetached(read.value, session)) return refused()
      for (const run of port.runs.values()) {
        if (run.ended || run.what !== 'session' || run.projectPath !== projectPath || run.key !== key || run.placeless) continue
        if (!run.settled) {
          if (alongside) continue
          return task || session ? refused() : run
        }
        if (session === run.settled) return run
      }
      if (session) return launch()
      const reservedToken = port.freshToken()
      const saved = port.change(projectPath, (record) => reserveStart(record, key, id, reservedToken), true)
      if (!saved.ok) return { code: port.refused, why: saved.error }
      let started = false
      try {
        const run = await launch(reservedToken)
        started = !('code' in run)
        return run
      } finally {
        if (!started) port.change(projectPath, (record) => releaseStart(record, key, id), true)
      }
    }, refused)
  }
}

type AskPlace = (asked: DoorsAsked) => Promise<HostPlace | null>
type AskDoors = (asked: DoorsAsked) => Promise<SessionDoor[] | null>

/** Prefer a single host answer. Explicit door sources bypass the place
 * lookup, except for providers that request separate skills. */
export async function launchDoors(door: DoorsAsked, port: {
  host(): string | null
  hostPlace: AskPlace
  hostDoors: AskDoors
  withOwnDoor(doors: SessionDoor[] | null, host: string | null, token: string): SessionDoor[] | null
  options: { place?: AskPlace; doors?: AskDoors }
  separateSkills?: boolean
  log(line: string): void
}) {
  const { options } = port
  const said = options.doors ? null : await (options.place ?? port.hostPlace)(door).catch(() => null)
  const handed = said?.doors ?? await (options.doors ?? port.hostDoors)(door)
    .then(doors => doors && onStartingHost(doors, port.host(), door.token))
    .catch(() => null)
  const doors = port.withOwnDoor(handed, port.host(), door.token)
  const skills = !said && port.separateSkills && options.place ? await options.place(door).catch(() => null) : said
  if (!doors?.length) port.log('no host gave this session its doors; it starts with the agent’s own configuration')
  return {
    doors: doors ?? [],
    present: said?.modules?.map(one => one.module) ?? [],
    everywhere: said?.everywhere ?? null,
    kehikkoSkills: skills?.kehikkoSkills ?? null,
  }
}

export { processRuns, type SessionRun, type ForegroundRun, openedTurn, foregroundSession, announceSession } from './session.js'

/** Resumes use their recorded identity. Only a fresh launch may claim its reservation. */
export async function sessionDoors(
  enabled: boolean | undefined, projectPath: string, projectId: string | null, settled: string | null,
  reserved: string | undefined, port: Parameters<typeof launchDoors>[1] & {
    tokenFor(root: string, id: string, fresh: () => string): string | null
    freshToken(): string
    issue(token: string): void
    kehikko(): string | null
  },
) {
  if (!enabled) return { token: null, doors: [], present: [], everywhere: null, kehikkoSkills: null }
  const token = (settled ? port.tokenFor(projectPath, settled, port.freshToken) : reserved) ?? port.freshToken()
  port.issue(token)
  return { token, ...await launchDoors({ projectPath, projectId, token, kehikko: port.kehikko() }, port) }
}

/** One foreground launch gate, inside the caller's reservation. Recovery and
 * provider lineage repair must finish before checking for another process. */
export async function foregroundLaunch<A extends Active, T extends Running, B extends { reads?: boolean }>(
  project: string, id: string, asked: { session?: string | null; copy?: boolean; exact?: boolean; folder?: unknown },
  port: {
    program: {
      name: string
      find(): { file: string | null }
      settled(root: string, id: string, since: number): Promise<string | null>
      supports(file: string): Promise<B>
      readOnly?(): string[]
    }
    runs: {
      recovered(root: string): Promise<void>
      running(file: string): Promise<T>
      others(running: T, id: string): { open: A | null }
      folderFor(root: string, id: string): string | null
    }
    closed: Record<'missing' | 'refused' | 'elsewhere' | 'failed', number>
    checkFolder(project: string): FolderCheck
    log(line: string): void
    repair?(session: string): Refusal | undefined
    prepare?: boolean
    readsOnly(root: string, id: string | null): boolean
    readOnlyIds: ReadonlySet<string>
    missingMode: string
  },
) {
  const { program, runs, closed } = port
  const { file } = program.find()
  if (!file) return { code: closed.missing, why: `${program.name} is not installed.` } satisfies Refusal
  await runs.recovered(project)
  const settled = await program.settled(project, id, 0)
  if (asked.session) {
    if (!settled) return { code: closed.refused, why: `${program.name} has no session by that id on this computer.` } satisfies Refusal
    if (settled !== asked.session && (asked.exact || !port.repair)) {
      return { code: closed.refused, why: `${program.name} returned a different conversation. Nothing was started.` } satisfies Refusal
    }
    const refusal = asked.exact ? undefined : port.repair?.(settled)
    if (refusal) return refusal
  }
  const launch = await launchFolder(project, settled, file, asked, {
    name: program.name, closed, checkFolder: port.checkFolder, log: port.log,
    running: path => runs.running(path),
    others: (running, session) => runs.others(running, session),
    folderFor: (root, session) => runs.folderFor(root, session),
  })
  if ('code' in launch) return launch
  const able = await program.supports(file)
  const prepare = port.prepare === true || port.readsOnly(project, settled) || (!!settled && port.readOnlyIds.has(settled))
  if (prepare && (!able.reads || !program.readOnly)) {
    return { code: closed.failed, why: `This ${program.name} cannot be held to reading (${port.missingMode}), so the conversation that only reads was not run. Update ${program.name}.` } satisfies Refusal
  }
  return { ...launch, file, settled, able, prepare }
}
