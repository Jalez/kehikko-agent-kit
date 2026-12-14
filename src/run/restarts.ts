/**
 * The restarts of the Runs core: what tells a person a running session would be started differently now, and a
 * restart on their press — the same in every agent module, moved here from each module's `live.ts` (its `Runs`).
 * Whether the project's other folders changed since a run started (`foldersChanged`, `settingsSaved`), which doors
 * it would be given now (`doorsChanged`), ending one to be resumed (`restartIn`), and what the program says is
 * running beside it (`running`, `others`).
 *
 * Driven through the module's port (`RestartsPort`): the project's folders, the host's doors, the program's list of
 * processes. The process is ended with the kit's `kill`; the module resumes it as it resumes any.
 */

import type { Place } from '../page/place.js'
import type { CorePort } from './core.js'
import { runHome } from './project.js'
import { kill, type Pty, type Viewer } from './pty.js'
import type { Running, State, WatchActive } from './watch.js'

/** A run of the module's `Runs`, as much of it as the restarts read and write. */
export interface RestartedRun<L extends Place = Place> {
  what: string
  id: string
  settled: string | null
  token: string | null
  ended: boolean
  projectPath: string
  projectId: string | null
  cwd: string
  folder?: string | null
  /** The background session this run is a view of, when it is one. */
  joined: WatchActive | null
  /** A background session this module started itself, that the run is a view of. */
  owned?: boolean
  /** The project's other folders it was started with. */
  folders?: readonly string[] | null
  /** The doors it was started with. */
  doors: readonly { name: string }[]
  /** The place a host filed it under since it opened. */
  at?: L | null
  state: State | null
  /** Ended by a person to be resumed. */
  restarting: boolean
  viewers: Set<Viewer>
  pty: Pty
}

/** Why a session is restarted: its project's folder moved, its kehikko's doors, or the project's other folders. */
export type RestartWhy = 'moved' | 'doors' | 'folders'

/** The program's list of what is running: where the program is, whether it can list, and what it lists. */
export interface Listing<A extends WatchActive> {
  /** Where the program is (the watch's `located`). */
  located(): string | null
  /** Whether the program there can list what is running. */
  supports(file: string): Promise<{ lists: boolean }>
  /** What the program there says is running. */
  active(file: string): Promise<Running<A>>
}

/** What the restarts need of the module: its runs (`CorePort`), the project's folders, the host's doors, the program's list. */
export interface RestartsPort<R extends RestartedRun, P, D extends { name: string }, A extends WatchActive> extends CorePort<R, P> {
  /** The project's other folders as a start gives them now. */
  folders(projectPath: string): readonly string[]
  /** The doors a session of this run's would be given now (the host's answer); null when the host does not answer. */
  doorsAt(run: R & { token: string }, kehikko: string | null): Promise<D[] | null>
  /** Those doors with this module's own, as a start gives them. */
  withOwn(doors: D[], token: string): D[]
  /** The program's list of what is running, for `running`; a module that asks it its own way leaves it out. */
  listing?: Listing<A>
  /** For a program with more reasons not to restart one: the sentence, or null to go on. */
  refuses?(run: R, why: RestartWhy): string | null
  /** For a program that stops one another way first: what stops it, or null; the process is ended after. */
  stops?(run: R): Promise<unknown> | null
}

export class Restarts<R extends RestartedRun, P, D extends { name: string }, A extends WatchActive> {
  constructor(private readonly port: RestartsPort<R, P, D, A>) {}

  private get listing(): Listing<A> {
    if (!this.port.listing) throw new Error('this module asks what is running its own way')
    return this.port.listing
  }

  /**
   * Whether the project's other folders are not the ones `run` was started with: a change the person made applies
   * when the session restarts. Compared as a start gives them (its project's, wherever it runs). Never for a view
   * of a session started elsewhere: it was given no folders of this module's.
   */
  foldersChanged(run: R): boolean {
    if (run.what !== 'session' || run.ended || (run.joined && !run.owned)) return false
    const now = this.port.folders(run.projectPath)
    const had = run.folders ?? []
    return !(now.length === had.length && now.every((one, n) => one === had[n]))
  }

  /**
   * The person saved the project's settings: each running session of that project whose other folders are now not
   * the ones it has is told so, for the line that offers a restart, and told again when they are the same once more.
   */
  settingsSaved(projectPath: string): void {
    for (const run of this.port.runs()) {
      if (run.what !== 'session' || run.projectPath !== projectPath) continue
      const changed = this.foldersChanged(run)
      for (const viewer of run.viewers) viewer.say({ session: run.settled ?? run.id, folders: changed ? 'changed' : 'same' })
    }
  }

  /**
   * Which doors a running session would be given now that it was not, and which it has that its kehikko no longer
   * holds — by name, for the line that offers a restart. Null when it was given none, or the host does not answer.
   */
  async doorsChanged(id: string): Promise<{ added: string[]; removed: string[] } | null> {
    const run = this.port.find(id)
    if (!run?.token) return null
    const kehikko = run.at?.kehikko && 'key' in run.at.kehikko ? run.at.kehikko.key : null
    const now = await this.port.doorsAt(run as R & { token: string }, kehikko).catch(() => null)
    if (!now) return null
    const had = new Set(run.doors.map((door) => door.name))
    /* As a session would be given them now: with this module's own. */
    const has = new Set(this.port.withOwn(now, run.token).map((door) => door.name))
    return { added: [...has].filter((name) => !had.has(name)), removed: [...had].filter((name) => !has.has(name)) }
  }

  /**
   * End a session whose project's folder was renamed under it, so that it is resumed in the new folder: only on a
   * person's press, and never while it is working. Its viewers are closed and open it again, which resumes the same
   * session with the new folder as its working directory. A sentence when it is not done.
   */
  restartIn(id: string, why: RestartWhy = 'moved'): true | string {
    const run = this.port.find(id)
    if (!run) return 'That session is not running.'
    if (why === 'moved' && run.cwd === runHome(run)) return 'That session already runs in its project’s folder.'
    const refused = this.port.refuses?.(run, why)
    if (refused) return refused
    if (run.state === 'working') return 'It is working. Restart it when it is idle.'
    run.restarting = true
    this.port.log(`${run.settled ?? run.id} is ended by a person to be resumed ${why === 'doors' ? 'with the doors of its kehikko now' : why === 'folders' ? 'with the project’s other folders now' : `in ${run.projectPath}`}`)
    const stopping = this.port.stops?.(run)
    if (stopping) void stopping.finally(() => kill(run.pty))
    else kill(run.pty)
    return true
  }

  /** What the program says is running, asked now. Not asked of a copy that cannot answer, and that is said as what it is. */
  async running(file: string | null = this.listing.located()): Promise<Running<A>> {
    if (!file) return { known: false, why: 'failed' }
    if (!(await this.listing.supports(file)).lists) return { known: false, why: 'too-old' }
    return this.listing.active(file).catch((): Running<A> => ({ known: false, why: 'failed' }))
  }

  /**
   * Of what is running, the processes that hold this session and are not this module's own: the background one if
   * there is one — a view of it starts nothing, so it is always the one to take — and otherwise a process with a
   * terminal of its own.
   */
  others(running: Running<A>, session: string): { background: A | null; open: A | null } {
    if (!running.known) return { background: null, open: null }
    const mine = new Set([...this.port.runs()].map((run) => run.pty.pid))
    const there = running.active.filter((one) => one.session === session && !(one.pid !== null && mine.has(one.pid)))
    return { background: there.find((one) => one.kind === 'background' && one.handle) ?? null, open: there.find((one) => !(one.kind === 'background' && one.handle)) ?? null }
  }
}
