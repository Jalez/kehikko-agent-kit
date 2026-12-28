import type { TaskStep, TurnEnd, TurnReminder } from 'kehikot-module-protocol'
import type { Prompt } from '../page/input.js'
import type { SessionDoor } from '../serve/host-place.js'
import type { NamedPlace } from './place.js'
import type { Pty, Screen, Viewer, Spawn } from './pty.js'

/** In-memory state shared by installer and session terminals. */
export interface SessionRun<State, Told, Found, Active, ActiveStatus> {
  what: 'session' | 'install'
  /** The id it was opened under. */
  id: string
  /** The id the program recorded it under, once it has recorded anything. */
  settled: string | null
  /**
   * Where the project is NOW: what the record is written in, what the lists compare and what a
   * row says. The folder the program was started in until the project's folder is renamed or moved
   * while it runs; then the new one (`claim`).
   */
  projectPath: string
  /**
   * The folder the program was started in, and so its working directory and the project root it
   * keeps for its whole life. Never changes: after a rename the process goes on in the renamed
   * folder (macOS keeps a running process's directory), but under the old name.
   */
  cwd: string
  /**
   * The folder it was started in when that is not the project (protocol 2.117.0: a task's worktree, kept in the
   * record as `folder`); null or absent for the project. Its `cwd` differs from the project for this reason, not a
   * rename (`runHome`).
   */
  folder?: string | null
  /** The project's permanent id: the host's, or read off `.kehikot/project.json` when it started. Null when neither said. */
  projectId: string | null
  /** Ended by a person to be started again where the project is now (`restartIn`): its viewers are told so. */
  restarting: boolean
  /** The place a new session is recorded for once it exists. */
  place: NamedPlace | null
  /** The place it was last opened from, with the names a person knows it by. For a notice. */
  at: NamedPlace | null
  key: string | null
  label: string
  /** How many times the program has been asked what this session is called. Bounded: some never have a first prompt. */
  asked: number
  /** Whether a person has typed anything into it. The emulator's own replies do not count (see `input.ts`). */
  touched: boolean
  /** When the program last printed, a person last typed, or the last person looked away: what `QUIET_REST` counts from when nothing is known. */
  stirredAt: number
  /** When the program last printed anything. */
  printedAt: number
  /** When a person last typed into it or last looked away from it: what a finished session's rest is counted from. */
  attendedAt: number
  /** When a person last typed into it, or pressed Compact or Clear for it: 0 for never. A person engaged in it (`engagedAfter`). */
  typedAt: number
  /** What the program last said it is doing, or null when it has said nothing that still holds. */
  state: State | null
  /**
   * What its agent said it finished with `tell_finished` (research.ts), waiting for the turn to end
   * (`Stop`) or for a subagent that ran when it was said to (`SubagentStop`). Null for nothing.
   */
  told: Told | null
  /**
   * How its last turn ended (protocol 2.55.0, `turnEnd`): done, a decision it asked for, or a stall.
   * Its finished item is this, until the next turn begins. Null before a turn ended here.
   */
  turnEnd: TurnEnd | null
  /** A task started with no place (Jalez/kehikko#827): recorded as listed where it opened, with no home and not its own. */
  placeless?: true
  /** Last question issued here. The record owns pending and closed questions once the session has an id. */
  decision: (TurnEnd & { at: number; id: string }) | null
  unfiled?: (TurnEnd & { at: number; id: string })[]
  /** Its subagents running now, by agent id, with when each started (`SubagentStart`). */
  agents: Map<string, number>
  /** Its subagents that finished research, each an Inbox item of its own until the person opens the session. */
  found: Found[]
  /** Since when. Meaningless while `state` is null. */
  stateSince: number
  /**
   * Whether the conversation has had a turn: resumed from a record, or heard working or finishing
   * since it started. A conversation with no turn yet has asked the person nothing, so nothing it
   * reports makes it need them (`needsYou`).
   */
  turned: boolean
  /**
   * Whether a person has had it on screen since its state last changed. A question they have seen
   * is no longer news: the Inbox line goes (`needsYou`), and no notice is handed over late.
   */
  seen: boolean
  /** What a report has to carry to be believed about this run. Null for one that was not asked to report. */
  secret: string | null
  /** How many notices it may still raise, and when that was last true (see `NOTICES_AT_ONCE`). */
  notices: { left: number; at: number }
  /**
   * How many background tasks the program said were still running when its turn last ended: the
   * number from its `Stop` hook and nothing else of it. Above zero, a finished turn is not a finished
   * session, and it is not put away (see `rest`). Zero when it said none, or said nothing.
   */
  background: number
  /** The background process being viewed, if any. */
  joined: Active | null
  /** The other process that had this conversation open when a person chose to open a copy of it here. Null otherwise. */
  copyOf: Active | null
  /** Why the program could not be asked whether the session was running elsewhere before it was resumed. Null when it was asked. */
  unchecked: 'too-old' | 'failed' | null
  /** Put away by `rest`, so that its viewers are told that and not that it ended. */
  rested: boolean
  /** When the program was last asked which conversation this run's process is showing (see `track`). */
  trackedAt: number
  /** The clock on an untouched, unrecorded run nobody is watching (see `UNTOUCHED_GRACE`): what cancels it. */
  idle: (() => void) | null
  startedAt: number
  pty: Pty
  screen: Screen
  viewers: Set<Viewer>
  /**
   * Viewers that have attached and are waiting for the screen as it stands, each with what the
   * program has said since it asked. The screen is taken from inside the emulator's write queue,
   * so it holds everything said BEFORE the viewer asked and nothing after; what is said after is
   * kept here and sent behind the screen. Without it, output that arrived while the screen was
   * being taken reached neither: the viewer was not yet following, and the screen was already cut.
   */
  joining: Map<Viewer, string[]>
  /**
   * The viewers that have it on screen. A page keeps views of other places
   * mounted behind the one it shows, each with its socket open, so "has a
   * viewer" is not "is being looked at"; the page says which (`look`).
   */
  looking: Set<Viewer>
  ended: boolean
  /**
   * The conversation's place token (protocol 2.4.0), on every Kehikot door it
   * was given; null for a copy that cannot be given doors, and for a view of a
   * background session, which was started elsewhere.
   */
  token: string | null
  /** The doors it was started with, by module id: what "Restart to load …" compares against. */
  doors: SessionDoor[]
  /**
   * The project's other folders it was started with (`--add-dir`, folders.ts): what "applies when
   * the session restarts" compares against. Absent for a run started with none.
   */
  folders?: string[]
  /** Why folders on the project's list were not given to it when it was started (folders.ts `refusedFolders`). */
  leftOut?: string[]
  /** Its `--mcp-config` file, removed when the process ends. */
  config: string | null
  /** Its own folder (`sessionKit` in skills.ts: its skills and its context hook), removed when the process ends. */
  plugin: string | null
  /** Whether this module started the background process. */
  owned: boolean
  /** The folder its doors file and plugin are kept in while it may be woken (`keptDirOf`). */
  kept: string | null
  /** Last reported program status, independent of turn state. */
  status: ActiveStatus | null
  statusAt: number
  /** When its program was last seen at its prompt: its turn ended, or it reported `idle`. 0 for never. */
  idleAt: number
  /** What is typed at its prompt and not sent, counted (`promptAfter` in input.ts). */
  prompt: Prompt
  /**
   * The person's keys that came while Kehikot was typing at its prompt (`typeAtPrompt`): held, and handed on
   * after its submit key, so nothing the person types goes out inside Kehikot's line or splits it (#751).
   * Absent or null: nothing is being typed.
   */
  holding?: string[] | null
}

/** Foreground providers can switch conversations inside an existing terminal. */
export interface ForegroundRun<State, Told, Found, Active, ActiveStatus>
  extends SessionRun<State, Told, Found, Active, ActiveStatus> {
  switchedTo?: string
  briefed?: true
  title?: string
  step?: TaskStep
  /** Read-only applies on every resume, including before the record is written. */
  prepare?: true
  reminder: TurnReminder
}

/** Publish before starting delivery, which may re-enter through the host. */
export function processRuns<R extends { endAll(): void; delivery: unknown }>(key: symbol, options: {
  create(spawn: Spawn): R
  terminal: string
  load(): Promise<{ spawnPty: (file: string, args: string[], options: Parameters<Spawn>[2] & { name: string }) => ReturnType<Spawn> }>
  delivery(runs: R): R['delivery'] & { start(): void }
  projects(runs: R): { start(): void }
  afterProjects?(): void
  remind?: { every: number; tick(runs: R): void }
  sweep(): number
  swept(count: number): void
  ready?(): void
}) {
  const held = globalThis as Record<symbol, R>
  if (held[key]) return held[key]
  const runs = options.create(async (file, args, settings) => {
    const { spawnPty } = await options.load()
    return spawnPty(file, args, { name: options.terminal, ...settings })
  })
  held[key] = runs
  const delivery = options.delivery(runs)
  runs.delivery = delivery
  delivery.start()
  options.projects(runs).start()
  options.afterProjects?.()
  const reminder = options.remind
  if (reminder) setInterval(() => reminder.tick(runs), reminder.every).unref?.()
  try {
    const count = options.sweep()
    if (count) options.swept(count)
  } catch {
    // Best effort. The next process can sweep leftovers.
  }
  options.ready?.()
  process.on('exit', () => runs.endAll())
  for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) {
    process.once(signal, () => {
      runs.endAll()
      if (process.listenerCount(signal) === 0) process.exit(0)
    })
  }
  return runs
}

interface Interrupted {
  resumeLine?: true
  resumed?: { at: string; told?: boolean }
  cutOff?: { through: number; open: { kind: string }[] }
}

type Read<E> = (project: string) => { ok: false } | { ok: true; value: { sessions: Record<string, E> } }

function recorded<E>(read: Read<E>, project: string, id: string) {
  const result = read(project)
  return result.ok && Object.hasOwn(result.value.sessions, id) ? result.value.sessions[id] : undefined
}

/** Opening consumes the interrupted turn, even when the provider cannot send a prompt. */
export function openedTurn<E extends Interrupted>(
  project: string, id: string | null, read: Read<E>,
  mark: (project: string, id: string, edit: (entry: E) => boolean) => unknown,
  now: () => number, prompt: () => string | undefined,
) {
  if (!id) return
  const entry = recorded(read, project, id)
  const line = entry?.resumeLine ? prompt() : undefined
  if (entry?.resumeLine || entry?.cutOff?.open.some(one => one.kind === 'turn')) {
    mark(project, id, one => {
      if (line) one.resumed = { at: new Date(now()).toISOString(), told: true }
      delete one.resumeLine
      if (one.cutOff) one.cutOff = { ...one.cutOff, open: one.cutOff.open.filter(cut => cut.kind !== 'turn') }
      return true
    })
  }
  return line
}

export function foregroundSession<A>(options: {
  id: string; settled: string | null; projectPath: string; projectId: string | null
  where: { cwd: string; folder?: string | null }
  place: NamedPlace | null; at: NamedPlace | null; key: string | null
  secret: string | null; copyOf: A | null; unchecked: 'too-old' | 'failed' | null
  token: string | null; doors: SessionDoor[]; folders: string[]; refused: string[]; plugin: string | null
}) {
  const { where, folders, refused, ...session } = options
  return {
    ...session, cwd: where.cwd, folder: where.folder,
    ...(folders.length ? { folders } : {}),
    ...(refused.length ? { leftOut: refused } : {}),
    joined: null, config: null, owned: false, kept: null, status: null, idleAt: 0,
  }
}

export function announceSession(run: {
  id: string; settled: string | null; projectPath: string; turned: boolean; screen: Screen
  doors: SessionDoor[]; pty: { pid: number }
  copyOf: { pid?: number | null } | null; unchecked: 'too-old' | 'failed' | null; leftOut?: string[]
}, port: {
  readPlaces: Read<{ turned?: boolean }>
  watch(): void
  log(line: string): void
  file: string
  tells?: boolean
  skills?: number
  line?: string
  brief?: string
  folders?: string[]
  uncheckedLine(why: 'too-old' | 'failed'): string
  refusedLine(folders: string[]): string
}) {
  const { settled, copyOf, unchecked, leftOut } = run
  if (settled && recorded(port.readPlaces, run.projectPath, settled)?.turned) run.turned = true
  port.watch()
  const { file, tells, skills, line, brief, folders } = port
  const label = settled ? `resume ${settled}` : brief ? '(new, a task with its brief)' : '(new)'
  const count = (n: number | undefined, what: string) => n ? `, ${n} ${what}${n === 1 ? '' : 's'}` : ''
  const details = (tells ? ', asked to report' : '') + count(run.doors.length, 'door') + count(skills, 'skill')
    + (line ? ', told it was cut off' : '') + (folders?.length ? `, with ${folders.join(', ')}` : '')
  port.log(`${file} ${label}${details} in ${run.projectPath} (pid ${run.pty.pid})`)
  if (copyOf) port.log(`${settled} is open in another process (pid ${copyOf.pid ?? '?'}) and a person chose to open it here anyway`)
  if (unchecked) {
    port.log(`${settled} was resumed without asking whether it is open elsewhere — ${unchecked === 'too-old' ? 'this copy cannot be asked' : 'the asking failed'}`)
    run.screen.write(port.uncheckedLine(unchecked))
  }
  if (leftOut?.length) {
    port.log(`${settled ?? run.id} was started without folders on its project's list — ${leftOut.join(' ')}`)
    run.screen.write(port.refusedLine(leftOut))
  }
}
