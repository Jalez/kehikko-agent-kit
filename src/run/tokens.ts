/**
 * The tokens of the Runs core: what each agent module gives out with a session it starts, and what it answers about
 * one — the same in every agent module, moved here from each module's `live.ts` (its `Runs`). Where the
 * conversation behind a token was started (`issue`, `startedOf`, `holding`), the doors and the folder it was started
 * with (`doorNamesOf`, `kitOf`), what it was last told (`toldOf`, `toldFor`), and what a host is answered about it:
 * its place (`placeOf`, `recordedPlace`), whether the person took it off its place (`closedFor`), and what is known
 * of it beside the place (`factsOf`). And the guards kept for a token's session (`Guards`): in memory and on disk,
 * and the module's own hook asked what becomes of one command.
 *
 * Driven through the module's port (`TokensPort`, `GuardsPort`): where the files are, how the record is read, what
 * the program says. The collections the module's `Runs` reads elsewhere are handed in and shared.
 */

import type { TaskStep } from 'kehikot-module-protocol'
import { placeAnswer, type Place } from '../page/place.js'
import { ambiguousHome, attachedIds, isDetached, type BelongRecord } from '../record/belong.js'
import type { PostingAsked } from '../serve/posting.js'
import type { CorePort } from './core.js'
import type { RecordedPlace } from './project.js'
import type { Read, Unviewed, WatchRecord } from './watch.js'

/** Where the conversation behind a token was started: what a session's hooks speak from. */
export interface Started<L extends Place = Place> {
  projectPath: string
  projectId: string | null
  place: L
  placeless?: true
}

/** A run of the module's `Runs`, as much of it as the tokens read. */
export interface TokenRun<L extends Place = Place> {
  what: string
  id: string
  settled: string | null
  /** The token it was given out with; null for one this module did not start. */
  token: string | null
  ended: boolean
  projectPath: string
  projectId: string | null
  /** The folder its process runs in. */
  cwd: string
  /** The key of the place it is on: where it was opened, then where a host filed it (`holding`). */
  key: string | null
  /** The place it was opened at. */
  place?: L | null
  /** The place a host filed it under since (`holding`). */
  at?: L | null
  placeless?: boolean
  /** The doors it was started with. */
  doors: readonly { name: string }[]
  /** Its skills folder, while it runs. */
  plugin?: string | null
}

/** The record (`places.json`), as much of it as the tokens read. */
export type TokensRecord = WatchRecord & BelongRecord & { sessions: Record<string, { seen?: unknown }> }

/** What a conversation was last told, as the module keeps it: its words, and the board's warnings. */
export interface Told<W> {
  said?: W | null
  board?: { warned: number[] } | null
}

/** What is known of a conversation beside its place (protocol 2.114.0, `sessionFactsSchema`). */
export interface Facts<K> {
  running?: boolean
  working?: boolean
  work?: K[]
  warned?: number[]
}

/** What the program itself says of whether a conversation runs: how, or `false` when it ended; null when it cannot say. */
export type RunningNow = { working?: boolean } | false | null

/**
 * What the tokens need of the module: its runs and record (`CorePort`), the program's words for a token and an id,
 * where what a conversation was told is kept, and the record's own readers.
 */
export interface TokensPort<R extends TokenRun<L>, P extends TokensRecord, L extends Place, W, K> extends CorePort<R, P> {
  /** Whether this is a conversation id of the program's. */
  isId(id: string): boolean
  /** Whether this is a token this module gives out (the record's `PLACE_TOKEN`). */
  isToken(token: string): boolean
  /** The project at or above this folder, resolved. */
  root(projectPath: string | null): Read<string>
  /** A place's key. */
  placeKey(place: L): string
  /** The place the record keeps under a key. */
  placeAt(record: P | null, key: string): Place | null
  /** The place a conversation was assigned to, by its key. */
  homeOf(record: P, id: string): string | null
  /** The conversation the record gave a token to, and its place's key. */
  byToken(record: P, token: string): { id: string; home: string | null } | null
  /** The step a conversation was started for, before the record has it; `run` is the token's, when it runs here. */
  stepOf(run: R | undefined, conversation: string): TaskStep | undefined
  /** Where a run stands (the module's `standing`). */
  standing(run: R): { state: string }
  /** Whether a folder is there. */
  exists(path: string): boolean
  /** What git says of the work in a folder (the protocol's `workFactsOf`); null when it cannot say. */
  work(folder: string, project: string): Promise<K | null>
  /** Where what the conversation behind a token was last told is kept. */
  toldFile(token: string): string
  /** What is kept in such a file; null when nothing is. */
  readTold(file: string): Told<W> | null
  /** For a program that can say whether a conversation runs when nothing here watches it (see `RunningNow`). */
  runningNow?(conversation: string, projectPath: string | null): Promise<RunningNow>
  /** For a module that keeps where a session was started on disk: that, when this process did not give it out. */
  startedKept?(token: string): Started<L> | null
  /** For a module that keeps the doors a session was handed on disk: their names, when no run here has them. */
  doorsKept?(token: string): string[] | null
  /** For a module that keeps where a session was started on disk: it was filed under another place (`holding`). */
  placeMoved?(token: string, started: Started<L>): void
}

/** What the module's `Runs` shares with the tokens: read elsewhere in it, written here too. */
export interface TokensShared<L extends Place> {
  /** Where each token this process gave out was started, the newest few hundred (`issue`). */
  issued: Map<string, Started<L>>
  /** The tokens of sessions started elsewhere that were placed, by token (their project). */
  placed: Map<string, string>
  /** The background sessions no run here is a view of, by session (the watch's). */
  unviewed: Map<string, Unviewed>
}

/** How many tokens' starts are remembered. */
const ISSUED = 500

export class Tokens<R extends TokenRun<L>, P extends TokensRecord, L extends Place, W, K> {
  private readonly issued: Map<string, Started<L>>
  private readonly placed: Map<string, string>
  private readonly unviewed: Map<string, Unviewed>

  constructor(
    private readonly port: TokensPort<R, P, L, W, K>,
    shared: TokensShared<L>,
  ) {
    this.issued = shared.issued
    this.placed = shared.placed
    this.unviewed = shared.unviewed
  }

  /** The session of this token running here, if one is. */
  private running(token: string): R | undefined {
    return [...this.port.runs()].find((one) => one.what === 'session' && one.token === token && !one.ended)
  }

  /** The record of the project at or above a folder, when it reads. */
  private recordOf(projectPath: string | null): P | null {
    const root = this.port.root(projectPath)
    const read = root.ok ? this.port.read(root.value) : null
    return read?.ok ? read.value : null
  }

  /**
   * A conversation a host just filed under another place (`bring`): when a run here holds its terminal, the run
   * takes that place at once — what its hooks are told and what its guards are, from the next prompt on
   * (`startedOf`). Nothing is restarted. False when no run here holds it.
   */
  holding(session: string, place: L | null): boolean {
    const run = this.port.find(session)
    if (!run || run.ended) return false
    if (place) {
      run.at = place
      /* The key is the place a module lists and opens the run at (its sessions door, its page's chooser): kept at
         the launch key, the run was still offered, and opened, in the space it left. */
      run.key = this.port.placeKey(place)
      if (run.token) {
        const started = { projectPath: run.projectPath, projectId: run.projectId, place }
        this.issue(run.token, started)
        this.port.placeMoved?.(run.token, started)
      }
      this.port.changed()
    }
    return true
  }

  /** Remember where a token was given out. */
  issue(token: string, started: Started<L>): void {
    this.issued.delete(token)
    this.issued.set(token, started)
    while (this.issued.size > ISSUED) this.issued.delete(this.issued.keys().next().value!)
  }

  /** Where the conversation behind a token was started: its run, what this process gave out, or its kept folder. Null for a token this module never gave out. */
  startedOf(token: string): Started<L> | null {
    const run = this.running(token)
    const issued = this.issued.get(token)
    if (run) return { projectPath: run.projectPath, projectId: run.projectId, place: issued && this.port.placeKey(issued.place) === run.key ? issued.place : (run.at ?? run.place ?? issued?.place)!, ...(run.placeless ? { placeless: true as const } : {}) }
    if (issued) return issued
    return this.port.startedKept?.(token) ?? null
  }

  /** The names of the doors the conversation behind a token was started with, when known. */
  doorNamesOf(token: string): string[] | null {
    const run = this.running(token)
    if (run?.doors.length) return run.doors.map((door) => door.name)
    return this.port.doorsKept?.(token) ?? null
  }

  /** The skills folder of the session behind a token, while it runs: what its context lists. */
  kitOf(token: string): string | null {
    return this.running(token)?.plugin ?? null
  }

  /** What the conversation behind a token was last told, in words; null when nothing is kept. */
  toldOf(token: string): W | null {
    if (!this.port.isToken(token)) return null
    return this.port.readTold(this.port.toldFile(token))?.said ?? null
  }

  /**
   * What a conversation of this project was last told, for the page's "What this conversation was told": by the
   * token of the run holding it, else the token the record gave it. Null when it was told nothing this module kept
   * (started elsewhere, or its session's folder is gone).
   */
  toldFor(projectPath: string | null, session: string): W | null {
    if (!this.port.isId(session)) return null
    const run = [...this.port.runs()].find((one) => one.what === 'session' && !one.ended && (one.settled ?? one.id) === session && one.token)
    if (run?.token) return this.toldOf(run.token)
    const root = this.port.root(projectPath)
    const read = root.ok ? this.port.read(root.value) : null
    const token = read?.ok && Object.hasOwn(read.value.sessions, session) ? read.value.sessions[session]?.token : undefined
    return token ? this.toldOf(token) : null
  }

  /**
   * The place a token's conversation belongs to, as the record says — what a Kehikot door is told
   * (`/api/kehikot/place`). A conversation running here that the program has not recorded yet belongs to the place
   * it was started at. Null for a token nothing here gave out.
   */
  placeOf(token: string, projectPath: string | null): RecordedPlace | null {
    const run = [...this.port.runs()].find((one) => one.token === token && !one.ended)
    const recorded = this.recordOf(run?.projectPath ?? projectPath)
    if (!recorded) return null
    const said = (conversation: string, key: string | null): RecordedPlace | null => {
      /* The kehikko off the record's entry, else the one the run was opened at (protocol 2.133.0 files by the space). */
      if (key) {
        if (ambiguousHome(recorded, conversation)) return null
        const ids = attachedIds(recorded, key)
        if (ids.length > 1 || (ids.length && ids[0] !== conversation)) return null
        if (!ids.length && recorded.sessions[conversation]?.home) return null
      }
      const read = key ? this.port.placeAt(recorded, key) : null
      const opened = run?.place ?? run?.at
      const place = read && read.kehikko === null && opened && this.port.placeKey(opened) === key ? { ...read, kehikko: opened.kehikko } : read
      if (!place) return null
      /* The step it was started for (protocol 2.124.0), as the record keeps it, or before the record has it. */
      const entry = recorded && Object.hasOwn(recorded.sessions, conversation) ? recorded.sessions[conversation] : undefined
      const step = entry?.step ?? this.port.stepOf(run, conversation)
      return { ...placeAnswer(conversation, place), ...(step ? { step } : {}) }
    }
    if (run) {
      const conversation = run.settled ?? run.id
      const home = recorded && run.settled ? this.port.homeOf(recorded, run.settled) : null
      /* Disconnected by a person: it belongs nowhere, whatever place its run was opened at. */
      if (!home && recorded && run.settled && isDetached(recorded, run.settled)) return null
      return said(conversation, home ?? (run.place ? this.port.placeKey(run.place) : run.settled ? null : run.key))
    }
    const found = recorded ? this.port.byToken(recorded, token) : null
    return found ? said(found.id, found.home) : null
  }

  /**
   * What the host is answered about a token (`/api/kehikot/place`, the protocol's `recordedPlaceResult`): its place,
   * with what is known of the conversation beside it when `facts` are asked for (protocol 2.114.0) — they cost a look
   * at git. With no place, `closed` when this module held the conversation and the person disconnected it, which
   * ends the notices it posted; never for one asleep, put away, stopped or restarting, nor for a token this module
   * does not know.
   */
  async recordedPlace(token: string, projectPath: string | null, facts = false): Promise<{ ok: true; place: (RecordedPlace & { facts?: Facts<K> }) | null; closed?: true }> {
    const place = this.placeOf(token, projectPath)
    if (!place) return { ok: true, place: null, ...(this.closedFor(token, projectPath) ? { closed: true as const } : {}) }
    return { ok: true, place: facts ? { ...place, facts: await this.factsOf(token, place.conversation, projectPath) } : place }
  }

  /** Whether the conversation behind a token is in the record and the person took it off its place, with nobody having assigned it since. */
  closedFor(token: string, projectPath: string | null): boolean {
    const run = [...this.port.runs()].find((one) => one.token === token && !one.ended)
    const recorded = this.recordOf(run?.projectPath ?? projectPath)
    if (!recorded) return false
    const id = run ? run.settled : (this.port.byToken(recorded, token)?.id ?? null)
    return id !== null && isDetached(recorded, id)
  }

  /**
   * What is known of a conversation beside its place (protocol 2.114.0, `sessionFactsSchema`). Absent is "not said":
   * one this module did not start, and sees no process of, may run in a terminal elsewhere, so nothing is said of
   * whether it runs. The work is what git says of the folder its process runs in.
   */
  async factsOf(token: string, conversation: string, projectPath: string | null): Promise<Facts<K>> {
    const run = this.running(token)
    const board = this.port.readTold(this.port.toldFile(token))?.board
    const warned = board?.warned.length ? { warned: board.warned } : {}
    if (!run) {
      const elsewhere = this.unviewed.get(conversation)
      if (elsewhere) return { running: true, ...(elsewhere.state === null ? {} : { working: elsewhere.state !== 'finished' }), ...warned }
      if (this.port.runningNow) {
        /* The program itself says whether it runs, or ended. */
        const now = await this.port.runningNow(conversation, projectPath)
        if (now) return { running: true, ...now, ...warned }
        if (now === false) return { running: false, ...warned }
      }
      const read = projectPath ? this.port.read(projectPath) : null
      const entry = read?.ok && Object.hasOwn(read.value.sessions, conversation) ? read.value.sessions[conversation] : undefined
      const outside = !this.issued.has(token) && (this.placed.has(token) || Boolean(entry?.seen))
      return { ...(outside ? {} : { running: false }), ...warned }
    }
    const state = this.port.standing(run).state
    const working = state === 'busy' || state === 'asks' ? { working: true } : state === 'idle' || state === 'typing' ? { working: false } : {}
    /* A project renamed while it runs: the process goes on in the folder under its new name. */
    const folder = run.cwd && this.port.exists(run.cwd) ? run.cwd : run.projectPath
    const work = await this.port.work(folder, run.projectPath).catch(() => null)
    return { running: true, ...working, ...(work ? { work: [work] } : {}), ...warned }
  }
}

/** What the guards need of the module: where they are kept on disk, and its own hook. */
export interface GuardsPort<R, P, G, A> extends CorePort<R, P> {
  /**
   * Where a token's guards are kept on disk, to be read or written; null: not on disk. `kit` names a session's
   * folder before its run is held.
   */
  guardsFile(token: string, to: 'read' | 'write', kit?: string): string | null
  readGuards(file: string): { at: number; guards: G[] } | null
  writeGuards(file: string, guards: G[]): void
  /** The module's own hook: what becomes of one command (or call) under the guards (`guard` in its context code). */
  guarded(session: string, token: string | null, input: unknown, direct: boolean, posting?: PostingAsked): Promise<A | null | 'unknown'>
  /** What the program runs that a guard decides: "command" or "call". */
  guardsWhat: string
}

/** How many tokens' guards are kept in memory. */
const GUARDS_KEPT = 256

export class Guards<R, P, G, A> {
  constructor(
    private readonly port: GuardsPort<R, P, G, A>,
    /** The guards kept for each token's session in this process, the newest few hundred. */
    private readonly kept: Map<string, { at: number; guards: G[] }>,
  ) {}

  keepGuards(token: string, guards: G[], kit?: string): void {
    const before = this.kept.get(token)
    this.kept.delete(token)
    /* The wall clock: what the module's hook compares it with. */
    this.kept.set(token, { at: Date.now(), guards })
    /* Bounded: the oldest tokens go first. */
    while (this.kept.size > GUARDS_KEPT) this.kept.delete(this.kept.keys().next().value!)
    /* On disk too, so a restart of this module while the host is away still knows them. Written when they change. */
    if (JSON.stringify(before?.guards ?? null) === JSON.stringify(guards)) return
    const file = this.port.guardsFile(token, 'write', kit)
    if (file) this.port.writeGuards(file, guards)
  }

  /** The guards kept for a token's session: this process's, else those a process before it kept on disk (old: the host is asked first). */
  keptGuards(token: string, kit?: string): { at: number; guards: G[] } | null {
    const kept = this.kept.get(token)
    if (kept) return kept
    const file = this.port.guardsFile(token, 'read', kit)
    return file ? this.port.readGuards(file) : null
  }

  /**
   * A session's own hook (`POST /api/guard`): what becomes of one command, the session's or a subagent's, under the
   * guards of the modules placed on its kehikko. Null: run it as written — and so on any error, except that a hook
   * script runs no command that posts on a null (`PostingAsked`).
   */
  async guard(session: string, token: string | null, input: unknown, direct: boolean, posting?: PostingAsked): Promise<A | null | 'unknown'> {
    try {
      return await this.port.guarded(session, token, input, direct, posting)
    } catch (error) {
      this.port.log(`a guard could not be decided, the ${this.port.guardsWhat} runs as written — ${error instanceof Error ? error.message : String(error)}`)
      return null
    }
  }
}
