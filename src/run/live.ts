import type { DeliveryState, TurnEnd } from 'kehikot-module-protocol'
import { hadTurn } from '../record/restart.js'
import type { TurnRecorder } from '../record/turns.js'
import { liveState } from '../serve/live.js'
import { RunLifecycle, type SessionRun, type ForegroundRun } from './lifecycle.js'
import type { NamedPlace } from './place.js'
import type { Viewer } from './pty.js'
import { endOf, type ActivityRow } from './rows.js'
import { Viewers, type ViewedRun, type ViewersFollower, type ViewersPort, type ShownPlace } from './viewers.js'
import { Watch, sessionWatch, type Running, type WatchActive, type WatchRecord, type WatchPort, type Unviewed, type State, type Stated } from './watch.js'
import type { Recorded } from './program-types.js'

export const COMMANDS = { compact: '/compact', clear: '/clear' } as const
export type Command = keyof typeof COMMANDS
export const TYPING_QUIET_MS = 4_000
const ENTER_AFTER = 250
const HELD_AFTER = 100
const NOTICES_AT_ONCE = 4
const NOTICE_EVERY = 15_000

export interface Notice {
  seq: number
  session: string
  state: 'needs-you' | 'finished'
  label: string
  projectPath: string
  epic: string | null
  /** The picked parts by what a person calls them, falling back to their ids. */
  parts: string[]
  kehikko: string
  /** The picked parts' ids, as the place holds them (a press goes by id, never by name). */
  partIds?: string[]
  /** The space the place is, as the host said it (root first), for the notice's words. */
  space?: NamedPlace['space']
  /** The kehikko's key, when the place is held by one. */
  kehikkoKey?: string | null
  /** What it needs, when its turn ended needing the person (protocol 2.55.0): "Needs your decision: Merge it?". */
  asks?: string
  at: number
}

type Terminal<A extends WatchActive> = SessionRun<State, unknown, unknown, A, unknown> & ViewedRun & {
  switchedTo?: string
  crons?: number
}
type Lifecycle<R extends Terminal<WatchActive>> = ConstructorParameters<typeof RunLifecycle<R>>[0]

interface Settings {
  grace?: number
  quiet?: number
  stale?: number
  heldWait?: number
  port?: () => number | null
  now?: () => number
  log?: (line: string) => void
  recorder?: TurnRecorder | null
  every?: number | null
  meterEvery?: number | null
  watchEvery?: number | null
}

interface Policy<R> {
  prefix: string
  name: string
  quiet: number
  saidName(input: { label: string; projectPath: string; id: string; started?: number }): string
  noticeAsks(end: TurnEnd): string
  leavingQuestion?(run: R): void
  quietJoined?: boolean
}

/** One instance per server. No identity, permissions or viewer state is shared between servers. */
export abstract class LiveRuns<A extends WatchActive, Run extends Terminal<A>, Places extends WatchRecord,
  Follower extends ViewersFollower<Notice>, Showing extends ShownPlace, U extends Unviewed = Unviewed> {
  readonly runs = new Map<string, Run>()
  protected readonly followers = new Set<Follower>()
  protected readonly held: Notice[] = []
  protected readonly activityIs = new Map<Follower, string>()
  protected readonly projects = new Set<string>()
  protected readonly unviewed = new Map<string, U>()
  protected readonly stated = new Map<string, { state: State; since: number }>()
  protected readonly showing = new Map<string, Showing>()
  protected readonly feeding = new Map<string, number>()
  protected readonly extras = new Map<string, ActivityRow[]>()
  protected readonly toldAdopted = new Map<string, ActivityRow>()
  protected noticed = 0
  protected readonly grace: number
  protected readonly quiet: number
  protected readonly stale: number
  protected readonly heldWait: number
  protected readonly now: () => number
  protected readonly log: (line: string) => void
  protected readonly recorder: TurnRecorder | null
  protected readonly watchEvery: number | null
  port: () => number | null

  protected constructor(options: Settings, protected readonly policy: Policy<Run>) {
    this.grace = options.grace ?? 20_000
    this.quiet = options.quiet ?? policy.quiet
    this.stale = options.stale ?? 2 * 60_000
    this.heldWait = options.heldWait ?? 3_000
    this.port = options.port ?? (() => null)
    this.now = options.now ?? Date.now
    this.log = options.log ?? (() => {})
    this.recorder = options.recorder ?? null
    this.watchEvery = options.watchEvery === undefined ? 7_000 : options.watchEvery
  }

  protected startTimers(options: Settings): void {
    const every = options.every === undefined ? Math.min(60_000, this.quiet) : options.every
    if (every !== null) setInterval(() => this.rest(), every).unref?.()
    const meterEvery = options.meterEvery === undefined ? 2_500 : options.meterEvery
    if (meterEvery !== null) setInterval(() => this.meters(), meterEvery).unref?.()
  }

  protected viewers(port: ViewersPort<Run, Places, Notice>) {
    const { followers, activityIs, held, stated, showing, feeding, projects, unviewed } = this
    return new Viewers<Run, Places, Follower, Notice, Showing>(port, { followers, activityIs, held, stated, showing, feeding, projects, unviewed })
  }

  protected abstract readonly program: ReturnType<Lifecycle<Run>['program']> & { isId(id: string): boolean }
  protected abstract readonly viewed: Viewers<Run, Places, Follower, Notice, Showing>
  protected abstract offerMoves(): void
  abstract activity(project?: string | null): ActivityRow[]
  protected abstract attach(run: Run, viewer: Viewer, cols: number, rows: number, how: 'install'): void
  protected abstract settle(run: Run): Promise<void>
  protected abstract running(file?: string | null): Promise<Running<A>>
  protected abstract head(project: string, id: string, running: Running<A>): Promise<string>
  protected abstract others(running: Running<A>, id: string): { background: A | null; open: A | null }
  protected abstract moveTo(run: Run, id: string, running?: Running<A>): Promise<void>
  protected abstract meter(run: Run, viewer?: Viewer): Promise<void>
  protected abstract markWorking(project: string, id: string | null, state: State | null, held?: boolean, waking?: number): void

  protected terminal(port: Omit<Lifecycle<Run>, 'now' | 'log' | 'runs' | 'program' | 'attach' | 'settle' | 'track' | 'forget' | 'tell'>) {
    return new RunLifecycle<Run>({
      ...port,
      now: () => this.now(),
      log: line => this.log(`${this.policy.prefix}: ${line}`),
      runs: this.runs,
      program: () => this.program,
      attach: (...args) => this.attach(...args),
      settle: run => this.settle(run),
      track: run => this.track(run),
      forget: id => { void this.recorder?.forget(id) },
      tell: run => this.tell(run),
    }, NOTICES_AT_ONCE)
  }

  /** Prefer the terminal's own process. A recorded head is only safe if nobody else holds it. */
  async track(run: Run): Promise<void> {
    if (run.what !== 'session' || run.ended || run.joined || !run.settled) return
    run.trackedAt = this.now()
    const running = await this.running()
    let now: string | null = null
    if (running.known) {
      const mine = running.active.find((one) => one.pid !== null && one.pid === run.pty.pid)
      if (mine && this.program.isId(mine.session)) now = mine.session
    }
    if (!now) {
      const head = await this.head(run.projectPath, run.settled, running)
      const { background, open } = this.others(running, head)
      if (head !== run.settled && !background && !open) now = head
    }
    if (!now || now === (run.switchedTo ?? run.settled) || run.ended) return
    await this.moveTo(run, now, running)
  }

  claim(run: Run, root: string, id: string | null = null): boolean {
    return this.viewed.claim(run, root, id)
  }

  sighted(projectPath: string, id: string, via: 'hook' | 'agents', label = ''): boolean {
    return this.viewed.sighted(projectPath, id, via, label)
  }

  show(page: string, showing: Omit<Showing, 'since'> | null): boolean {
    return this.viewed.show(page, showing)
  }

  feeds(page: string): () => void {
    return this.viewed.feeds(page)
  }

  unshow(page: string): void {
    this.viewed.unshow(page)
  }

  showingIn(projectPath: string): Showing[] {
    return this.viewed.showingIn(projectPath)
  }

  told(projectPath: string, assigned?: { key: string; session: string }): void {
    this.viewed.told(projectPath, assigned)
  }

  look(run: Run, viewer: Viewer, looking: boolean): void {
    this.viewed.look(run, viewer, looking)
  }

  protected keepLooked(run: Run): void {
    this.viewed.keepLooked(run)
  }

  protected lookedAt(projectPath: string, id: string | null): boolean {
    return this.viewed.lookedAt(projectPath, id)
  }

  protected entered(projectPath: string, id: string | null, state: State | null): number {
    return this.viewed.entered(projectPath, id, state)
  }

  subscribe(follower: Follower): () => void {
    return this.viewed.subscribe(follower)
  }

  rest(): Run[] {
    return this.viewed.rest()
  }

  detach(run: Run, viewer: Viewer): void {
    this.viewed.detach(run, viewer)
  }

  resize(run: Run, cols: number, rows: number): void {
    this.viewed.resize(run, cols, rows)
  }

  protected keepDecision(projectPath: string, id: string, decision: Run['decision']): void {
    this.viewed.keepDecision(projectPath, id, decision)
  }

  meters(): Promise<void[]> {
    return Promise.all([...this.runs.values()].filter((run) => run.what === 'session' && !run.ended && run.viewers.size > 0).map((run) => this.meter(run)))
  }

  protected changed(): void {
    this.offerMoves()
    for (const follower of this.followers) {
      const rows = this.activity(follower.project ?? null)
      const text = JSON.stringify(rows)
      if (text === this.activityIs.get(follower)) continue
      this.activityIs.set(follower, text)
      follower.activity?.(rows)
    }
  }

  protected raise(notice: Notice): void {
    const taker = [...this.followers].reverse().find((one) => one.notices)
    if (taker) return taker.notice(notice)
    this.held.push(notice)
    if (this.held.length > 32) this.held.shift()
  }

  abstract standing(run: Run): { state: DeliveryState; why: string }
  abstract type(run: Run, data: string): void
  protected commandSent(_run: Run, _which: Command, _now: number): void {}

  command(run: Run, which: Command): true | string {
    if (!Object.hasOwn(COMMANDS, which)) return 'That is not something here.'
    const why = this.readiness(run)
    if (why) return why
    const text = COMMANDS[which]
    const now = this.now()
    /* Pressed by the person themself, and sent: it does not hold Kehikot's typing back as their keys would (`typedLately`). */
    run.prompt = { chars: 0, sentAt: now + ENTER_AFTER, sent: true }
    run.touched = true
    run.stirredAt = now
    run.attendedAt = now
    run.typedAt = now
    this.commandSent(run, which, now)
    this.typeAtPrompt(run, text)
    this.log(`${this.policy.prefix}: ${text} typed into ${run.settled}, on a person's press in the page`)
    void this.meter(run)
    return true
  }

  protected typedLately(run: Run): boolean {
    return !run.prompt.sent && run.typedAt > 0 && this.now() - run.typedAt < TYPING_QUIET_MS
  }

  protected deliveryState(run: Run): DeliveryState {
    const state = this.standing(run).state
    return (state === 'idle' || state === 'busy') && this.typedLately(run) ? 'typing' : state
  }

  readiness(run: Run): string | null {
    const stands = this.standing(run)
    return stands.state === 'idle' ? null : stands.why
  }

  protected release(run: Run): void {
    const held = run.holding ?? []
    run.holding = null
    if (run.ended) return
    for (const data of held) this.type(run, data)
  }

  protected typeAtPrompt(run: Run, text: string): void {
    run.holding = []
    run.pty.write(text)
    setTimeout(() => {
      if (run.ended) {
        run.holding = null
        return
      }
      run.pty.write('\r')
      setTimeout(() => this.release(run), HELD_AFTER).unref?.()
    }, ENTER_AFTER).unref?.()
  }

  protected afterState(_run: Run): void {}

  protected become(run: Run, state: State | null): void {
    if (run.state === state || run.switchedTo) return
    /* The kit's one live state (`liveState`): a conversation with no turn yet is at an empty prompt and has asked
       nothing; working or finishing is a turn; seen is on screen now, or a question looked at before. Null is a run
       that stopped. */
    const live = state === null ? null : liveState(run.state, { said: state, turned: hadTurn(run), looking: run.looking.size > 0, looked: state === 'needs-you' && this.lookedAt(run.projectPath, run.settled) })
    if (state !== null && !live) {
      if (!run.joined || !this.policy.quietJoined) this.log(`${this.policy.prefix}: ${run.settled ?? run.id} said it is waiting before its first turn — not taken as needing anyone`)
      return
    }
    /* Its turns are not heard: one that goes back to work has left what it was told before (`tellUnheard`). */
    if (state === 'working' && run.secret === null) run.turnEnd = null
    run.state = state
    run.stateSince = this.entered(run.projectPath, run.settled ?? run.id, state)
    if (live) run.turned = live.turned
    run.seen = live ? live.seen : run.looking.size > 0
    if (state !== 'needs-you') this.policy.leavingQuestion?.(run)
    if (state === 'finished' && run.secret !== null) run.idleAt = Math.max(run.idleAt, run.stateSince)
    this.markWorking(run.projectPath, run.settled, state, !run.joined, (run.background || 0) + (run.crons || 0))
    /* Seen because somebody has it on screen as it comes to wait: written, so that it stays seen. */
    if (run.looking.size > 0) this.keepLooked(run)
    this.tell(run)
    void this.meter(run)
    this.afterState(run)
    if (state !== 'needs-you' && state !== 'finished') return
    /* A turn that ended needing the person (protocol 2.55.0: a decision, a stall) is told in the words
       of how it ended, and drawn as needing them (`noticeLine`). */
    const end = state === 'finished' ? endOf(run) : null
    this.notice(run, state, end?.state === 'attention' ? this.policy.noticeAsks(end) : undefined)
  }

  protected noticeLabel(run: Run): string {
    return this.policy.saidName({ label: run.label, projectPath: run.projectPath, id: run.settled ?? run.id, started: run.startedAt })
  }

  protected notice(run: Run, state: 'needs-you' | 'finished', asks?: string): void {
    if (run.looking.size > 0) return
    const ration = run.notices
    ration.left = Math.min(NOTICES_AT_ONCE, ration.left + (this.now() - ration.at) / NOTICE_EVERY)
    ration.at = this.now()
    if (ration.left < 1) return
    ration.left -= 1
    const at = run.at
    this.noticed += 1
    this.raise({
      seq: this.noticed,
      session: run.settled ?? run.id,
      state,
      label: this.noticeLabel(run),
      projectPath: run.projectPath,
      epic: at?.epic ?? null,
      parts: (at?.parts ?? []).map((id, index) => at?.partNames?.[index] || id),
      kehikko: at?.kehikkoName ?? '',
      partIds: [...(at?.parts ?? [])],
      ...(at?.space ? { space: at.space } : {}),
      kehikkoKey: at?.kehikko && 'key' in at.kehikko ? at.kehikko.key : null,
      ...(asks ? { asks } : {}),
      at: this.now(),
    })
  }

  protected tell(run: Run): void {
    const stated: Stated = { session: run.settled ?? run.id, state: run.state, since: run.stateSince }
    for (const viewer of run.viewers) viewer.say({ ...stated })
    for (const follower of this.followers) follower.state(stated)
    this.changed()
  }
}

type Foreground = ForegroundRun<State, unknown, unknown, WatchActive, unknown> & ViewedRun
export type WatchSetup<R extends Foreground, P extends WatchRecord> = Omit<Parameters<typeof sessionWatch<R, P, Recorded>>[0],
  'every' | 'now' | 'log' | 'runs' | 'followers' | 'toldAdopted' | 'stated' | 'program' | 'titles' |
  'learnTitles' | 'find' | 'changed' | 'noticeOf' | 'placed' | 'become' | 'entered' | 'moveTo' | 'running'>

/** Sessions whose program follows recorded heads and accepts single-key answers. */
export abstract class ForegroundRuns<Run extends Foreground, Places extends WatchRecord,
  Follower extends ViewersFollower<Notice> & { context?(said: { session: string; context: Context | null }): void },
  Showing extends ShownPlace, Context>
  extends LiveRuns<NonNullable<Run['joined']>, Run, Places, Follower, Showing> {
  protected abstract readonly program: LiveRuns<NonNullable<Run['joined']>, Run, Places, Follower, Showing>['program'] & {
    escapedEnter?: boolean
    find(): { file: string | null }
    settled(project: string, id: string, wait: number): Promise<string | null>
    sessions(project: string, ids: string[]): Promise<Recorded[]>
  }
  protected abstract watchSetup(): WatchSetup<Run, Places>
  protected abstract find(id: string): Run | null
  protected abstract placed(run: Run, listed: NonNullable<Run['joined']> | null, at: number): void
  protected abstract sessions(): Run[]
  protected abstract foldersChanged(run: Run): boolean
  protected abstract contextOf(projectPath: string, session: string): Promise<Context | null>
  private readonly metered = new WeakMap<Run, string>()
  private readonly titlesAsked = new Map<string, number>()
  private readonly titling = new Map<string, Promise<void>>()
  protected readonly programTitles = new Map<string, string>()
  protected watched!: Watch<Run, Places>

  attach(run: Run, viewer: Viewer, cols: number, rows: number, how: 'new' | 'resumed' | 'attached' | 'background' | 'copy' | 'install', watched = true): void {
    this.viewed.attach(run, viewer, cols, rows, how, watched)
  }

  protected noticeOf(one: Unviewed): void {
    if (one.state !== 'needs-you' && one.state !== 'finished') return
    /* Not news: no turn yet, or a question seen before (`needsYou`). */
    if (one.state === 'needs-you' && (!one.turned || one.seen)) return
    const at = one.at
    this.noticed += 1
    this.raise({
      seq: this.noticed,
      session: one.session,
      state: one.state,
      label: this.policy.saidName({ label: one.label, projectPath: one.projectPath, id: one.session }),
      projectPath: one.projectPath,
      epic: at.epic,
      parts: at.parts.map((id, index) => at.partNames?.[index] || id),
      kehikko: at.kehikkoName ?? '',
      partIds: [...at.parts],
      ...(at.space ? { space: at.space } : {}),
      kehikkoKey: at.kehikko && 'key' in at.kehikko ? at.kehikko.key : null,
      at: this.now(),
    })
  }

  protected learnTitles(places: Places, projectPath: string): void {
    const now = Date.now()
    const ids = Object.values(places.places)
      .filter((entry) => entry.sessions.length > 1)
      .flatMap((entry) => entry.sessions)
      .filter((id) => !places.sessions[id]?.label && !this.programTitles.has(id) && now - (this.titlesAsked.get(id) ?? 0) > 60_000)
    if (ids.length === 0) return
    for (const id of ids) this.titlesAsked.set(id, now)
    const asking = this.program.sessions(projectPath, ids).then(
      (listed) => {
        let learned = false
        for (const one of listed) {
          if (!one.label || this.programTitles.get(one.id) === one.label) continue
          this.programTitles.delete(one.id)
          this.programTitles.set(one.id, one.label)
          learned = true
        }
        while (this.programTitles.size > 4096) this.programTitles.delete(this.programTitles.keys().next().value!)
        while (this.titlesAsked.size > 4096) this.titlesAsked.delete(this.titlesAsked.keys().next().value!)
        if (learned) this.recount(projectPath)
      },
      (error: unknown) => this.log(`${this.policy.prefix}: what ${this.policy.name} calls the other conversations of a space could not be read — ${error instanceof Error ? error.message : String(error)}`),
    )
    this.titling.set(projectPath, asking)
  }

  async inboxOf(projectPath: string): Promise<ActivityRow[]> {
    this.recount(projectPath)
    await this.titling.get(projectPath)
    return this.activity(projectPath)
  }

  protected async meter(run: Run, viewer?: Viewer): Promise<void> {
    if (run.what !== 'session' || run.ended) return
    const session = run.settled
    const context = session ? await this.contextOf(run.projectPath, session).catch(() => null) : null
    if (run.ended || run.settled !== session) return
    const said = { session: session ?? run.id, context, ready: this.readiness(run) }
    const text = JSON.stringify(said)
    if (viewer) viewer.say({ meter: said })
    const was = this.metered.get(run)
    if (was === text) return
    this.metered.set(run, text)
    for (const one of run.viewers) if (one !== viewer) one.say({ meter: said })
    const before = was ? (JSON.parse(was) as { session: string; context: Context | null }) : null
    if (!before || before.session !== said.session || JSON.stringify(before.context) !== JSON.stringify(context)) {
      for (const follower of this.followers) follower.context?.({ session: said.session, context })
    }
  }

  async head(projectPath: string, id: string, running?: Running<NonNullable<Run['joined']>>): Promise<string> {
    const held = new Map((await this.program.sessions(projectPath, [id])).map((one) => [one.id, one]))
    const live = new Set<string>(running?.known ? running.active.map((one) => one.session) : [])
    for (const run of this.runs.values()) if (run.settled) live.add(run.settled)
    return this.watchSetup().headOf(id, held, live)
  }

  protected watchPort(): WatchPort<Run, Places> {
    return sessionWatch<Run, Places, Recorded>({
      ...this.watchSetup(),
      every: this.watchEvery,
      now: () => this.now(),
      log: line => this.log(`${this.policy.prefix}: ${line}`),
      runs: this.runs,
      followers: this.followers,
      toldAdopted: this.toldAdopted,
      stated: this.stated,
      program: this.program,
      titles: this.programTitles,
      learnTitles: this.learnTitles.bind(this),
      find: this.find.bind(this),
      changed: this.changed.bind(this),
      noticeOf: this.noticeOf.bind(this),
      placed: this.placed.bind(this),
      become: this.become.bind(this),
      entered: this.entered.bind(this),
      moveTo: this.moveTo.bind(this),
      running: this.running.bind(this),
    })
  }

  protected followSessions({ sameProject, root, sight, took }: Pick<ViewersPort<Run, Places, Notice>, 'sameProject' | 'root' | 'sight'> & { took(run: Run): boolean }) {
    const { projects, unviewed, extras } = this
    const port = this.watchPort()
    this.watched = new Watch(port, { projects, unviewed, extras })
    return this.viewers({
      ...port,
      grace: this.grace,
      quiet: this.quiet,
      stale: this.stale,
      heldWait: this.heldWait,
      escapedEnter: () => this.program.escapedEnter,
      answersWithoutEnter: true,
      isId: (id) => this.program.isId(id),
      sessions: () => this.sessions(),
      activity: (project) => this.activity(project),
      meter: (run, viewer) => this.meter(run, viewer),
      readiness: (run) => this.readiness(run),
      settle: (run) => this.settle(run),
      foldersChanged: (run) => this.foldersChanged(run),
      /* A task's brief: held whether or not it has been recorded, and asking the person something first until it is taken. */
      holds: (run) => Boolean(run.briefed),
      keeps: (run) => Boolean(run.briefed) && !took(run),
      typed: (run, at) => run.reminder.person(at),
      know: (projectPath) => this.watched.know(projectPath),
      kick: () => this.watched.kick(),
      keepWatching: () => this.watched.keepWatching(),
      recount: (projectPath) => this.watched.recount(projectPath),
      toldResumed: (run) => this.watched.toldResumed(run),
      sameProject, root, sight,
    })
  }

  get watching(): boolean {
    return this.watched.watching
  }

  know(projectPath: string): void {
    this.watched.know(projectPath)
  }

  recovered(projectPath: string): Promise<void> {
    return this.watched.recovered(projectPath)
  }

  readCutOffs(projectPath: string, now = false): Promise<void> {
    return this.watched.readCutOffs(projectPath, now)
  }

  heardPrompt(id: string, at: number): void {
    this.watched.heardPrompt(id, at)
  }

  engagedAfter(projectPath: string, id: string, since: number, working: boolean, sent = false): boolean {
    return this.watched.engagedAfter(projectPath, id, since, working, sent)
  }

  protected recount(projectPath: string): void {
    this.watched.recount(projectPath)
  }

  protected markWorking(projectPath: string, id: string | null, state: State | null, held = true, waking = 0): void {
    this.watched.markWorking(projectPath, id, state, held, waking)
  }

  protected keepWatching(): void {
    this.watched.keepWatching()
  }

  watch(): Promise<void> {
    return this.watched.watch()
  }
}
