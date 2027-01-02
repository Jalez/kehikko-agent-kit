import { sessionDoors, foregroundSession, SessionLaunches, type RunLifecycle } from './lifecycle.js'
import { TELL_ENV, TERM, ASLEEP_FOR, RESUME_SETTING, CUTOFF_TAIL } from '../serve/session-server.js'
import { announceSession, type ForegroundRun } from './session.js'
import { canOpenExactAt, releaseStart } from '../record/attachment.js'
import {
  turnReminder,
  type WorkQueue,
  type DeliveryState,
  TURN_KINDS,
  DECISION_EVENT,
  RESEARCH_COMPLETE_EVENT,
  toldReply,
  type TurnKind,
  type DoorPlace,
  type AgentTaskStopResult,
  TURN_REMINDER,
  type TurnEnd,
  type PlacedGuard,
  type SessionFacts,
  type AgentMessage,
  type Held as RestartEnds,
  type RecordedPlaceResult,
} from 'kehikot-module-protocol'
import { type Pty, type Screen, type Spawn, type Viewer, kill } from './pty.js'
import { FOUND_MOST, type Told, type Found } from '../serve/research.js'
import { Guards, type GuardsPort, type TokensPort, type TokensRecord, Tokens } from './tokens.js'
import { WorkQueueLookup, type KeptWorkQueue, type FindProviders } from '../serve/work-queue.js'
import { SessionOpener } from './open.js'
import { deliverySessions } from '../serve/delivery.js'
import { type DeliverySession, workFactsOf, startingHost, toolReporter, askHost, pasted, type ToolReporter } from 'kehikot-module-protocol/serve'
import { tailOfFile, projectIdAt } from '../record/live-files.js'
import { type WatchSetup, ForegroundRuns } from './live.js'
import { type RestartsPort, type Listing, Restarts } from './restarts.js'
import { type DoorsAsked, type HostPlace, type SessionDoor } from '../serve/host-place.js'
import { placeOf, type NamedPlace } from './place.js'
import { decisionReply, type AnswerWay } from '../serve/told.js'
import type { DecisionRecord } from './decisions.js'
import { chatDecision } from './decision-commands.js'
import { RunDecisions } from './run-decisions.js'
import type { ActivityRow } from './rows.js'
import type { sessionActivity } from '../record/activity.js'
import { spaceOf } from '../page/place.js'
import { FactsPush } from '../serve/facts-push.js'
import { QuestionWakes } from '../serve/answer-wake.js'
import type { Top } from '../serve/top.js'
import type { Started, Said } from '../record/context-history.js'
import type { ViewedRun } from './viewers.js'
import type { State, WatchActive, Running, Read, Written, Unviewed } from './watch.js'
import type { Refusal, RecordedPlace } from './project.js'
import { heldNow } from './held.js'
import { ToolCalls } from './tool-calls.js'
import { CLOSED, type Follower, type Showing, type Opening, type WatchOpening, type TaskWatch } from './opening.js'

type WorkFacts = NonNullable<SessionFacts['work']>[number]
type Session = ForegroundRun<State, Told, Found, WatchActive, unknown> & ViewedRun
type RecordOfSessions = TokensRecord & { sessions: Record<string, { token?: string; added: string }> }

type Reports = Parameters<ReturnType<typeof sessionActivity>['tellAdopted']>[0]
type Address = Pick<DoorPlace, 'project' | 'conversation' | 'address'>
interface Services<P extends RecordOfSessions, R extends Session> {
  tokens: Pick<TokensPort<R, P, NamedPlace, Said, WorkFacts>, 'root' | 'placeKey' | 'placeAt' | 'homeOf' | 'byToken' | 'exists' | 'readTold'>
  files: Pick<
    WatchSetup<R, P>,
    'headOf' | 'recordRows' | 'mark' | 'markAll' | 'entryOf' | 'idsOf' | 'transcript' | 'stat' | 'cutOffs' | 'lastPrompt' | 'midTurn'
  >
  readKeptGuards(file: string): { at: number; guards: PlacedGuard[] } | null
  writeKeptGuards(file: string, guards: PlacedGuard[]): void
  placedKeys: Map<string, string>
  byToken(places: P, token: string): { id: string } | null | undefined
  markSession(path: string, id: string, edit: (entry: DecisionRecord & { token?: string }) => boolean): Written
  tellAdopted(reports: Reports, token: string, kind: string, label: string, choices?: string[]): string | null
  tellVouched(reports: Reports, token: string, kind: string, label: string, place: Address, choices?: string[]): string | null
  tellUnheard(reports: Reports, ask: (run: R, end: TurnEnd) => string, run: R, token: string, kind: TurnKind, words: string, choices?: string[]): string
  currentActivity(
    expired: (row: ActivityRow) => boolean,
    runs: Iterable<R>,
    project: string | null,
    unseen: Iterable<Unviewed>,
    extras: ActivityRow[],
  ): ActivityRow[]
  rejectSwitchedStop?: boolean
  subagents?: boolean
  module: string
  token: RegExp
  readPlaces(path: string): Read<P>
  readSettings(path: string): { actOnMessages: boolean; wakeOnMessages: boolean; remindTurnEnd: boolean; resumeCutOff: boolean }
  seen(one: Unviewed): unknown[]
  skipSwitched?: boolean
  skipSwitchedDigest?: boolean
}

type Parent<R extends Session, P extends RecordOfSessions, C> = ForegroundRuns<R, P, Follower<C>, Showing, C>

/** The host-facing state of one foreground server. Its maps never span module instances. */
export abstract class SessionRuns<Run extends Session, Places extends RecordOfSessions, Context, Answer = unknown> extends ForegroundRuns<
  Run,
  Places,
  Follower<Context>,
  Showing,
  Context
> {
  protected tokens!: Tokens<Run, Places, NamedPlace, Said, WorkFacts>
  protected restarts!: Restarts<Run, Places, SessionDoor, NonNullable<Run['joined']>>
  protected abstract readonly services: Services<Places, Run>
  protected abstract readonly options: {
    doors?: (asked: DoorsAsked) => Promise<SessionDoor[] | null>
    host?: string | null
    tools?: ToolReporter
    spawn: Spawn
    screen(cols: number, rows: number): Screen | Promise<Screen>
  }
  protected switchedToken(_token: string): boolean {
    return false
  }
  abstract startedOf(token: string): Started | null
  abstract placeOf(token: string, projectPath: string | null): RecordedPlace | null

  /** Install the three record-backed services only after the viewer/watch port exists. */
  protected bindRecord<A>(
    tokens: Pick<TokensPort<Run, Places, NamedPlace, Said, WorkFacts>, 'root' | 'placeKey' | 'placeAt' | 'homeOf' | 'byToken' | 'exists' | 'readTold'>,
    guards: GuardsPort<Run, Places, PlacedGuard, A>,
    restarts: RestartsPort<Run, Places, SessionDoor, NonNullable<Run['joined']>>,
  ) {
    this.tokens = new Tokens(this.sessionTokens(tokens), { issued: this.issued, placed: this.services.placedKeys, unviewed: this.unviewed })
    const guard = new Guards(guards, this.guardsKept)
    this.restarts = new Restarts(restarts)
    return guard
  }

  protected reporting(able: { tells?: boolean }, mint: () => string, projectPath: string, projectId?: string | null) {
    return { ...this.secretFor(!!able.tells, mint), projectId: projectId ?? projectIdAt(projectPath) }
  }

  protected secretFor(tells: boolean, mint: () => string) {
    const port = this.port()
    const enabled = port !== null && tells
    return { port, tells: enabled, secret: enabled ? mint() : null }
  }

  protected hookGuards(queue: WorkQueueLookup) {
    return {
      keepGuards: (one: string, guards: PlacedGuard[]) => this.keepGuards(one, guards),
      keptGuards: (one: string) => this.keptGuards(one),
      workQueue: () => queue.fresh(),
    }
  }

  protected listing(
    program: Parameters<SessionRuns<Run, Places, Context>['sessionRestarts']>[0],
    hostDoors: (asked: DoorsAsked) => Promise<SessionDoor[] | null>,
    withOwnDoor: Parameters<SessionRuns<Run, Places, Context>['sessionRestarts']>[2],
    folders: (path: string) => readonly string[],
  ) {
    return this.sessionRestarts(program, (asked) => (this.options.doors ?? hostDoors)(asked), withOwnDoor, folders)
  }

  protected initialize(
    guards: GuardsPort<Run, Places, PlacedGuard, Answer>,
    listing: RestartsPort<Run, Places, SessionDoor, NonNullable<Run['joined']>>,
    timers: Parameters<Parent<Run, Places, Context>['startTimers']>[0],
    queue: Parameters<SessionRuns<Run, Places, Context>['queueFor']>,
  ) {
    this.guards = this.bindRecord(this.services.tokens, guards, listing)
    this.startTimers(timers)
    this.workQueue = this.queueFor(...queue)
  }

  protected guardRecord() {
    return {
      ...this.watchPort(),
      readGuards: this.services.readKeptGuards,
      writeGuards: this.services.writeKeptGuards,
    }
  }

  protected fileGuardOptions<P, T>(program: P, host: (asked: DoorsAsked) => Promise<HostPlace | null>, posting?: T) {
    return {
      ...this.guardOptions(program, host, posting),
      kitOf: (one: string) => this.kitOf(one),
      toldFile: (one: string) => this.toldFileOf(one),
    }
  }

  protected guardOptions<P, T>(program: P, host: (asked: DoorsAsked) => Promise<HostPlace | null>, posting?: T) {
    return { program, ...this.guardHistory(), host, ...(posting ? { posting } : {}) }
  }

  protected guardHistory() {
    return {
      startedOf: (one: string) => this.startedOf(one),
      keptGuards: (one: string) => this.keptGuards(one),
      keepGuards: (one: string, guards: PlacedGuard[]) => this.keepGuards(one, guards),
    }
  }

  /** Recheck a scoped resume at the spawn boundary after preparing the terminal. */
  protected exactLaunchRefusal(projectPath: string, asked: Extract<Opening, { what: 'session' }>): Refusal | null {
    if (!asked.exact) return null
    const read = this.services.readPlaces(projectPath)
    const projectId = asked.projectId ? projectIdAt(projectPath) : null
    if (!asked.session || asked.copy || (projectId && projectId !== asked.projectId) ||
        !read.ok || !canOpenExactAt(read.value, this.services.tokens.placeKey(asked.place), asked.session)) {
      return { code: CLOSED.refused, why: 'That conversation is unavailable at this space.' }
    }
    return null
  }

  protected announce(run: Run, place: NamedPlace, port: Omit<Parameters<typeof announceSession>[1], 'readPlaces' | 'log' | 'watch'> & { exact?: true }) {
    this.runs.set(run.id, run)
    announceSession(run, {
      ...port,
      readPlaces: this.services.readPlaces,
      watch: () => this.keepWatching(),
      log: (line) => this.log(`${this.policy.prefix}: ${line}`),
    })
    this.recount(run.projectPath)
    if (run.settled && !port.exact) this.remember(run, place)
    this.follow(run)
    return run
  }

  /** An exact resume retains its recorded scope without claiming a new placement. */
  protected announceOpening(
    run: Run,
    asked: Pick<Extract<Opening, { what: 'session' }>, 'place' | 'exact'>,
    port: Omit<Parameters<typeof announceSession>[1], 'readPlaces' | 'log' | 'watch'>,
  ) {
    if (asked.exact) run.place = null
    return this.announce(run, asked.place, { ...port, exact: asked.exact })
  }

  protected abstract follow(run: Run): void

  protected abstract remember(run: Run, place: NamedPlace): void

  protected promptBegan(run: Run) {
    run.told = null
    run.reminder.prompt(this.now())
    if (run.turnEnd) {
      run.turnEnd = null
      this.changed()
    }
  }

  protected finishRecord(run: Run, label: string) {
    this.questions.fileQuestions(run)
    this.updateLabel(run, label)
  }

  protected watchSetup(): WatchSetup<Run, Places> {
    return this.watchFiles(this.services.files, (path, id, request) => this.start(path, id, request))
  }

  protected abstract start(path: string, id: string, request: Extract<Opening, { what: 'session' }>): Promise<Run | Refusal>

  protected watchFiles(
    port: Pick<
      WatchSetup<Run, Places>,
      'headOf' | 'recordRows' | 'mark' | 'markAll' | 'entryOf' | 'idsOf' | 'transcript' | 'stat' | 'cutOffs' | 'lastPrompt' | 'midTurn'
    >,
    start: (path: string, id: string, request: Extract<Opening, { what: 'session' }>) => Promise<Run | Refusal>,
  ) {
    return this.sessionWatch({ ...port, read: this.services.readPlaces, resumes: (project) => this.services.readSettings(project).resumeCutOff }, start)
  }

  protected sessionWatch(
    port: Omit<WatchSetup<Run, Places>, 'setting' | 'tail' | 'wake'>,
    start: (path: string, id: string, request: Extract<Opening, { what: 'session' }>) => Promise<Run | Refusal>,
  ): WatchSetup<Run, Places> {
    return {
      setting: RESUME_SETTING,
      ...port,
      wake: (projectPath, id, at) =>
        start(projectPath, id, {
          what: 'session',
          projectPath,
          projectId: projectIdAt(projectPath),
          place: placeOf(at),
          session: id,
          unwatched: true,
          cols: 120,
          rows: 40,
        }),
      tail: (file) => tailOfFile(file, CUTOFF_TAIL),
    }
  }

  protected sessionTokens(
    port: Pick<TokensPort<Run, Places, NamedPlace, Said, WorkFacts>, 'root' | 'placeKey' | 'placeAt' | 'homeOf' | 'byToken' | 'exists' | 'readTold'>,
  ): TokensPort<Run, Places, NamedPlace, Said, WorkFacts> {
    return {
      ...this.watchPort(),
      ...port,
      isId: (id) => this.program.isId(id),
      isToken: (token) => this.services.token.test(token),
      stepOf: (run, conversation) => (run && (run.settled ?? run.id) === conversation ? run.step : undefined),
      standing: (run) => this.standing(run),
      work: (folder, project) => workFactsOf(folder, { project }),
      toldFile: (token) => this.toldFileOf(token),
    }
  }

  abstract toldFileOf(token: string): string

  protected sessionRestarts(
    program: Pick<Listing<NonNullable<Run['joined']>>, 'supports' | 'active'> & { find(): { file: string | null } },
    doors: (asked: DoorsAsked) => Promise<SessionDoor[] | null>,
    own: (doors: SessionDoor[], host: string | null, token: string) => SessionDoor[] | null | undefined,
    folders: (path: string) => readonly string[],
  ): RestartsPort<Run, Places, SessionDoor, NonNullable<Run['joined']>> {
    return {
      ...this.watchPort(),
      folders,
      doorsAt: (run, kehikko) => doors({ projectPath: run.projectPath, projectId: run.projectId, token: run.token, kehikko }),
      withOwn: (list, token) => own(list, this.host(), token) ?? list,
      listing: { located: () => program.find().file, supports: (file) => program.supports(file), active: (file) => program.active(file) },
    }
  }

  protected hookHistory() {
    return {
      startedOf: (one: string) => this.startedOf(one),
      doorsOf: (one: string) => this.doorNamesOf(one),
      toldFile: (one: string) => this.toldFileOf(one),
      kitOf: (one: string) => this.kitOf(one),
      told: this.told.bind(this),
      log: this.log,
      later: (run: () => void, ms: number) => setTimeout(run, ms).unref?.(),
      spacesTree: (project: string) =>
        askHost('spaces.tree', {}, { module: this.services.module, project }).then((asked) => (asked.ok ? asked.data.tree : null)),
    }
  }

  protected promptStanding(run: Run & { statusTaken: number }): { state: DeliveryState; why: string } {
    if (run.what !== 'session' || run.ended) return { state: 'unknown', why: 'The session is not running.' }
    if (!run.settled) return { state: 'unknown', why: 'Nothing has been said in this conversation yet.' }
    if (run.prompt.chars > 0) return { state: 'typing', why: `Something is typed at ${this.policy.name}’s prompt and not sent. Send it or clear it first.` }
    const said: { at: number; idle: boolean; why: string; taken: number; state: DeliveryState }[] = []
    const busy = `${this.policy.name} is working. Compact and Clear wait until it is back at its prompt.`
    const asking = `${this.policy.name} is waiting for an answer on screen.`
    if (run.state !== null)
      said.push({
        at: run.stateSince,
        idle: run.state === 'finished',
        why: run.state === 'needs-you' ? asking : busy,
        taken: 0,
        state: run.state === 'needs-you' ? 'asks' : 'busy',
      })
    if (run.status !== null) {
      said.push({
        at: run.statusAt,
        idle: run.status === 'idle',
        why: run.status === 'waiting' ? asking : run.status === 'shell' ? 'A shell command is running in it.' : busy,
        taken: run.statusTaken,
        state: run.status === 'waiting' ? 'asks' : run.status === 'shell' ? 'unknown' : 'busy',
      })
    }
    const newest = said.sort((a, b) => b.at - a.at)[0]
    if (!newest) return { state: 'unknown', why: `It is not known yet whether ${this.policy.name} is waiting at its prompt.` }
    if (!newest.idle) return { state: newest.state, why: newest.why }

    if (newest.at <= run.prompt.sentAt + newest.taken && this.now() - run.prompt.sentAt < 5_000)
      return { state: 'busy', why: `${this.policy.name} has not been seen at its prompt since a line was sent to it.` }

    return { state: 'idle', why: '' }
  }

  toldOf(token: string): Said | null {
    return this.tokens.toldOf(token)
  }

  toldFor(projectPath: string | null, session: string): Said | null {
    return this.tokens.toldFor(projectPath, session)
  }

  async install(asked: Extract<Opening, { what: 'install' }>, viewer: Viewer): Promise<Run | Refusal> {
    return this.lifecycle.install(asked, viewer)
  }

  protected guards!: Guards<Run, Places, PlacedGuard, Answer>
  workQueue!: WorkQueueLookup
  protected abstract readonly lifecycle: RunLifecycle<Run>

  protected keepGuards(token: string, guards: PlacedGuard[], kit?: string): void {
    this.guards.keepGuards(token, guards, kit)
  }

  protected keptGuards(token: string, kit?: string) {
    return this.guards.keptGuards(token, kit)
  }

  protected queueFor(
    find: FindProviders | undefined,
    kept: () => KeptWorkQueue,
    hook: (queue: WorkQueue | null) => string,
    write: (dir: string, line: string) => void,
  ) {
    const queue = new WorkQueueLookup(find ?? (async () => []), find ? kept() : null, this.now)
    queue.onChange((value) => {
      const line = hook(value)
      for (const run of this.runs.values()) if (run.plugin && !run.ended) write(run.plugin, line)
    })
    return queue
  }

  protected sessionTerminal(
    port: Pick<Parameters<Parent<Run, Places, Context>['terminal']>[0], 'home' | 'release' | 'create'> & {
      environment(): NodeJS.ProcessEnv
      remove(run: Run): void
    },
  ) {
    return this.terminal({
      closed: CLOSED,
      home: port.home,
      environment: () => ({ ...port.environment(), TERM }),
      screen: (cols, rows) => this.options.screen(cols, rows),
      spawn: (...args) => this.options.spawn(...args),
      create: port.create,
      cleanup: (run) => {
        if (run.token) this.facts.ended(run.token)
        port.remove(run)
      },
      release: port.release,
    })
  }

  protected recordedStart(run: Run, written: Written) {
    if (!written.ok) this.log(`${this.policy.prefix}: ${written.error}`)
    run.place = null
    if (run.state) this.markWorking(run.projectPath, run.settled, run.state, !run.joined)
  }

  protected placed(run: Run, listed: NonNullable<Run['joined']> | null, at: number) {
    if (listed && 'status' in listed && listed.status && 'statusTaken' in run && typeof run.statusTaken === 'number') {
      this.statusAt(run as Run & { statusTaken: number }, listed.status, 5_000, at)
    }
  }

  protected statusAt(run: Run & { statusTaken: number }, status: Run['status'], taken: number, at = this.now()) {
    const before = this.readiness(run)
    run.status = status
    run.statusAt = at
    run.statusTaken = taken
    if (status === 'idle') run.idleAt = Math.max(run.idleAt, at)
    if (this.readiness(run) !== before) void this.meter(run)
  }

  protected async finishResearch(
    taskOf: (agent: string) => Promise<string | null>,
    isResearch: (info: { agentType: string | null; task: string | null }) => boolean,
    run: Run,
    agent: string,
    agentType: string | null,
  ): Promise<void> {
    const started = run.agents.get(agent)
    run.agents.delete(agent)

    const told = run.told && run.told.event === RESEARCH_COMPLETE_EVENT && started !== undefined && run.told.at >= started ? run.told : null
    if (told) run.told = null
    let found: { event: string; label: string } | null = told ? { event: told.event, label: told.label } : null
    if (!found) {
      const task = await taskOf(agent).catch(() => null)
      if (isResearch({ agentType, task })) found = { event: 'research-complete', label: task || (agentType ? `${agentType} subagent` : 'A subagent') }
    }

    if (!found || run.ended || run.looking.size > 0) return
    run.found = [...run.found.filter((one) => one.agent !== agent), { agent, ...found, at: this.now() }].slice(-FOUND_MOST)
    this.changed()
  }

  protected resolve(project: string, session: string, edit: (entry: DecisionRecord) => boolean): void {
    const result = this.services.markSession(project, session, edit)
    if (!result.ok) return this.log(result.error)
    this.recount(project)
  }

  protected decisionProject(token: string): string | undefined {
    if (!this.services.token.test(token) || this.switchedToken(token)) return
    const known = this.startedOf(token)?.projectPath ?? this.services.placedKeys.get(token)
    if (known) return known
    for (const project of this.projects) {
      const read = this.services.readPlaces(project)
      if (read.ok && this.services.byToken(read.value, token)) return project
    }
  }

  received(token: string, messages: readonly AgentMessage[]): void {
    this.questions.received(token, messages)
  }

  protected readonly reports = {
    projects: this.projects,
    toldAdopted: this.toldAdopted,
    now: () => this.now(),
    know: this.know.bind(this),
    changed: () => this.changed(),
    keepDecision: this.keepDecision.bind(this),
    answerWay: this.answerWay.bind(this),
    activity: this.activity.bind(this),
    shownIn: this.shownIn.bind(this),
    switchedToken: this.switchedToken.bind(this),
  }

  tellAdopted(token: string, kind: string, label: string, choices?: string[]): string | null {
    return this.services.tellAdopted(this.reports, token, kind, label, choices)
  }

  tellVouched(token: string, kind: string, label: string, place: Pick<DoorPlace, 'project' | 'conversation' | 'address'>, choices?: string[]): string | null {
    return this.services.tellVouched(this.reports, token, kind, label, place, choices)
  }

  tellFinished(token: string, kind: string, label: string, choices?: string[]): string | null {
    if (!this.services.token.test(token) || !(TURN_KINDS as readonly string[]).includes(kind)) return null
    const run = [...this.runs.values()].find((one) => one.what === 'session' && !one.ended && one.token === token)
    if (!run || run.switchedTo) return null

    const words = label
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, kind === 'needs-decision' ? 1000 : 120)
    if (run.secret === null)
      return this.services.tellUnheard(this.reports, (session, end) => this.questions.askDecision(session, end), run, token, kind as TurnKind, words, choices)
    run.told = { event: kind, choices, label: words || (kind === RESEARCH_COMPLETE_EVENT ? run.label || 'Research' : ''), at: this.now() }
    if (kind === RESEARCH_COMPLETE_EVENT && this.services.subagents && run.agents.size)
      return 'Noted. The person is told “Research complete” when this turn ends, or when the subagent saying this finishes.'
    const way = this.answerWay(token, run.projectPath, run.settled ?? run.id)
    return kind === DECISION_EVENT && way !== 'typed'
      ? decisionReply(run.told.label, 'turn-end', way)
      : toldReply({ kind: kind as TurnKind, label: run.told.label }, true)
  }

  stopTask(asked: string): AgentTaskStopResult {
    const run = this.find(asked) ?? this.find(this.sessionOf(asked))
    if (this.services.rejectSwitchedStop && run?.switchedTo) return { outcome: 'gone', why: '' }
    const id = run ? run.id : asked
    if (!this.taskIds.has(asked) && !this.taskIds.has(id) && !(run?.settled && this.taskIds.has(run.settled))) return { outcome: 'gone', why: '' }
    if (!run || run.what !== 'session' || run.ended) return { outcome: 'stopped', why: '' }
    this.end(run.id)
    this.log(`${this.policy.prefix}: stopped task ${run.settled ?? run.id}, as the host asked`)
    return { outcome: 'stopped', why: '' }
  }

  activity(project: string | null = null): ActivityRow[] {
    return this.services.currentActivity(
      (row) => this.outlived(row),
      this.runs.values(),
      project,
      this.unviewed.values(),
      [...this.extras.values()].flat().concat([...this.toldAdopted.values()]),
    )
  }

  private decisions?: RunDecisions
  protected get questions(): RunDecisions {
    return (this.decisions ??= new RunDecisions({
      module: this.services.module,
      now: () => this.now(),
      changed: () => this.changed(),
      owner: (token) => {
        const project = this.decisionProject(token)
        if (!project) return
        const read = this.services.readPlaces(project)
        const hit = read.ok && this.services.byToken(read.value, token)
        if (hit) return { project, session: hit.id }
      },
      resolve: (project, session, edit) => this.resolve(project, session, edit),
      keepDecision: (project, session, question) => this.keepDecision(project, session, question),
    }))
  }

  private readonly taskWatches = new Map<string, {
    run: WeakRef<Run>
    session: string
    settled: string | null
    projectPath: string
    projectId: string | null
    key: string | null
    viewedAt: string | null
    home: string | null
  }>()

  private taskRun(session: string): Run | null {
    const run = this.find(session)
    if (!run || run.ended || run.switchedTo || run.copyOf) return null
    if ((run.settled ?? run.id) === session) return run
    return run.id === session && this.taskIds.has(session) ? run : null
  }

  private taskPlace(run: Run): string | null {
    const place = run.at ?? run.place
    if (!place) return null
    const kehikko = place.kehikko
    const canvas = kehikko ? ('key' in kehikko ? kehikko.key : kehikko.id) : null
    return JSON.stringify([this.services.tokens.placeKey(place), canvas])
  }

  /** Permit a task view to attach to this exact terminal instance and scope. */
  taskWatch(session: string, projectPath: string | null): TaskWatch | null {
    const run = this.taskRun(session)
    if (!run) return null
    if (projectPath) {
      const root = this.services.tokens.root(projectPath)
      if (!root.ok || root.value !== run.projectPath) return null
    }
    const read = this.services.readPlaces(run.projectPath)
    if (!read.ok) return null
    const handle = crypto.randomUUID()
    this.taskWatches.set(handle, {
      run: new WeakRef(run), session, settled: run.settled, projectPath: run.projectPath, projectId: run.projectId,
      key: run.key, viewedAt: this.taskPlace(run), home: this.services.tokens.homeOf(read.value, run.settled ?? session),
    })
    if (this.taskWatches.size > 512) this.taskWatches.delete(this.taskWatches.keys().next().value!)
    return { watch: handle, watchSession: run.settled }
  }

  /** A stale watch cannot reopen a terminal or change placement. */
  watchOne(asked: WatchOpening, viewer: Viewer): Run | Refusal {
    const watch = this.taskWatches.get(asked.handle)
    const run = watch?.run.deref()
    const refused = { code: CLOSED.refused, why: 'That conversation is not running here now.' }
    if (!watch || !run || this.taskRun(watch.session) !== run ||
        run.projectPath !== watch.projectPath || run.projectId !== watch.projectId ||
        run.key !== watch.key || this.taskPlace(run) !== watch.viewedAt ||
        (watch.settled && run.settled !== watch.settled)) return refused
    const read = this.services.readPlaces(run.projectPath)
    if (!read.ok) return refused
    const home = this.services.tokens.homeOf(read.value, run.settled ?? watch.session)
    // An unsettled task can acquire its first durable ID and home in the same terminal.
    const firstHome = !watch.settled && !watch.home && run.settled && home === watch.key
    if (home !== watch.home && !firstHome) return refused
    watch.settled = run.settled
    watch.home = home
    this.attach(run, viewer, asked.cols, asked.rows, 'attached', !asked.unwatched)
    return run
  }

  abstract sessionOf(asked: string): string
  abstract end(id: string): boolean
  protected outlived(row: ActivityRow): boolean {
    if (row.event === DECISION_EVENT) return false
    const session =
      row.id.startsWith('cut-off:') || row.id.startsWith('resumed:') ? row.id.slice(8) : row.state === 'attention' && !row.id.includes(':') ? row.id : null
    return session !== null && this.engagedAfter(row.project, session, row.since, false)
  }

  /** Only a prompt bearing the record's current token may close its question. */
  protected addressPrompt(session: string, token: string | null, prompt?: string): string | null {
    if (!prompt || !token || !this.program.isId(session)) return null
    const project = this.decisionProject(token)
    if (!project) return null
    let addressed: string | null = null
    const result = this.services.markSession(project, session, (entry) => {
      addressed = entry.token === token ? chatDecision(entry, prompt, this.now()) : null
      return addressed !== null
    })
    if (!result.ok) {
      this.log(result.error)
      return null
    }
    if (addressed) this.recount(project)
    return addressed
  }

  protected updateLabel(run: Run, label?: string | null): void {
    if (label && label !== run.label) {
      run.label = label
      for (const viewer of run.viewers) viewer.say({ label, session: run.settled })
      this.changed()
    }
  }

  protected readonly taskIds = new Set<string>()

  protected readonly readOnlyIds = new Set<string>()

  protected readonly guardsKept = new Map<string, { at: number; guards: PlacedGuard[] }>()

  delivery: { tick(sessions?: readonly string[]): Promise<number> } | null = null

  readonly answersOnly = new Set<string>()

  readonly wakes = new QuestionWakes()

  protected readonly asleep = new Map<string, { projectPath: string; place: NamedPlace }>()

  protected readonly issued = new Map<string, Started>()

  host(): string | null {
    return this.options.host !== undefined ? this.options.host : startingHost()
  }

  protected toolCalls: ToolCalls | null = null

  protected get calls(): ToolCalls {
    return (this.toolCalls ??= new ToolCalls(this.options.tools ?? (this.host() === null ? null : toolReporter({ module: this.services.module }))))
  }

  protected called(token: string | null, phase: 'pre' | 'post'): void {
    try {
      if (token && this.services.token.test(token) && this.startedOf(token)) this.calls.note(token, phase)
    } catch (error) {
      this.log(`${this.policy.prefix}: a tool call could not be told to Kehikot — ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  protected runOf(key: string): Run | null {
    for (const run of this.runs.values()) if (run.what === 'session' && !run.ended && (run.settled === key || run.id === key)) return run
    return null
  }

  knownProjects(): string[] {
    return this.watched.knownProjects()
  }

  protected issue(token: string, started: Started): void {
    this.tokens.issue(token, started)
  }

  doorNamesOf(token: string): string[] | null {
    return this.tokens.doorNamesOf(token)
  }

  kitOf(token: string): string | null {
    return this.tokens.kitOf(token)
  }

  restartEnds(): RestartEnds {
    return heldNow({ now: () => this.now(), runs: () => this.runs.values(), standing: (run) => this.standing(run), holds: (run) => Boolean(run.briefed) })
  }

  async doorsChanged(id: string): Promise<{ added: string[]; removed: string[] } | null> {
    return this.restarts.doorsChanged(id)
  }

  foldersChanged(run: Run): boolean {
    return this.restarts.foldersChanged(run)
  }

  settingsSaved(projectPath: string): void {
    this.restarts.settingsSaved(projectPath)
  }

  restartIn(id: string, why: 'moved' | 'doors' | 'folders' = 'moved'): true | string {
    return this.restarts.restartIn(id, why)
  }

  async running(file?: string | null): Promise<Running<NonNullable<Run['joined']>>> {
    return this.restarts.running(file)
  }

  others(
    running: Running<NonNullable<Run['joined']>>,
    session: string,
  ): { background: NonNullable<Run['joined']> | null; open: NonNullable<Run['joined']> | null } {
    return this.restarts.others(running, session)
  }

  toldNothing(token: string | null, vouched: 'no' | 'another module’s' | 'this module’s'): void {
    this.log(
      `${this.policy.prefix}: tell_finished was refused — ${token ? 'a key came' : 'no key came'}; ${this.projects.size} project${this.projects.size === 1 ? '' : 's'} searched; no run or record held it; the host knew it: ${vouched}`,
    )
  }

  protected shownIn(projectPath: string): boolean {
    return [...this.followers].some((one) => one.notices && one.activity !== undefined && (one.project ?? projectPath) === projectPath)
  }

  protected answerWay(token: string, projectPath: string, id: string): AnswerWay {
    if (!this.placeOf(token, projectPath)) return 'unreachable'
    const wake = this.services.readSettings(projectPath).wakeOnMessages
    const run = this.runOf(id)
    const here = run !== null && run.token !== null && (run.joined === null || run.owned)
    if (!here) return wake ? 'elsewhere' : 'elsewhere-waits'
    if (!wake) return 'waits'
    return run?.copyOf ? 'copy' : 'typed'
  }

  recorded(): void {
    this.changed()
  }

  protected factsPush: FactsPush | null = null

  protected get facts(): FactsPush {
    return (this.factsPush ??= new FactsPush({
      tell: (token) =>
        this.host() === null
          ? Promise.resolve(false)
          : askHost('content.changed', { topic: 'facts', token }, { module: this.services.module }).then(
              (asked) => asked.ok,
              () => false,
            ),
      digest: (token) => this.factsDigest(token),

      ...(this.host() === null ? {} : { host: { module: this.services.module, live: () => this.liveTokens() } }),
    }))
  }

  protected readonly factsOffered = new Map<string, string>()

  protected factsDigest(token: string): string | null {
    const run = [...this.runs.values()].find((one) => one.what === 'session' && one.token === token && !one.ended)
    if (!run || (this.services.skipSwitchedDigest && run.switchedTo)) return null
    const state = this.standing(run).state
    const working = state === 'busy' || state === 'asks' ? true : state === 'idle' || state === 'typing' ? false : null
    return JSON.stringify([run.at ?? null, working, run.cwd ?? null])
  }

  protected *liveTokens(): Iterable<string> {
    for (const run of this.runs.values())
      if (run.what === 'session' && run.token && !run.ended && !(this.services.skipSwitched && run.switchedTo)) yield run.token
    for (const one of this.unviewed.values()) {
      const read = this.services.readPlaces(one.projectPath)
      const token = read.ok && Object.hasOwn(read.value.sessions, one.session) ? read.value.sessions[one.session]!.token : undefined
      if (token && !(this.services.skipSwitched && this.switchedToken(token))) yield token
    }
  }

  protected offerMoves(): void {
    if (!this.services || !this.options) return
    for (const run of this.runs.values()) if (run.what === 'session' && run.token && !run.ended) this.facts.moved(run.token)
    for (const one of this.unviewed.values()) {
      const said = JSON.stringify([one.at, one.state, ...this.services.seen(one)])
      if (this.factsOffered.get(one.session) === said) continue
      this.factsOffered.delete(one.session)
      this.factsOffered.set(one.session, said)
      while (this.factsOffered.size > 512) this.factsOffered.delete(this.factsOffered.keys().next().value!)
      const read = this.services.readPlaces(one.projectPath)
      const token = read.ok && Object.hasOwn(read.value.sessions, one.session) ? read.value.sessions[one.session]!.token : undefined
      if (token) this.facts.moved(token, true)
    }
  }

  recorderSettled(): Promise<void> {
    return this.recorder?.settle() ?? Promise.resolve()
  }

  actsOnMessages(token: string): boolean {
    const started = this.startedOf(token)
    return started ? this.services.readSettings(started.projectPath).actOnMessages : false
  }

  sessions(): Run[] {
    return [...this.runs.values()].filter((run) => run.what === 'session').sort((a, b) => a.startedAt - b.startedAt)
  }

  type(run: Run, data: string): void {
    this.viewed.type(run, data)
  }
}

const RESUME_READY_MS = 60_000
const ENTER_AFTER = 250

interface Local<P extends RecordOfSessions, R extends Session> extends Services<P, R> {
  isDetached(places: P, id: string): boolean
  homeOf(places: P, id: string): string | null | undefined
  assign(path: string, place: NamedPlace, id: string, detail: { label: string; lastActive: number }): Written
  attach(path: string, place: NamedPlace, id: string, detail: { label: string; lastActive: number }): Written
  freshToken(): string
  changeAttachment: Parameters<SessionLaunches<R>['start']>[6]['change']
  learnedSession(id: string): string | null | undefined
  isPlaceless(places: P, id: string): boolean
  placeEntryFor(places: P, id: string): Parameters<typeof placeOf>[0] | null
  placeKey(place: NamedPlace): string
  projectRoot(path: string): Read<string>
  learnSession(id: string, now: string): void
  reserveSwitched?: boolean
  switching?(run: R): void
  removeKit(plugin: R['plugin']): void
  follow(project: string, id: string, top: string, known: { label?: string; lastActive?: number; provenAlias?: true }): Written
}

/** Sessions resumed in a local terminal. Delivery rechecks both placement and ownership at send time. */
export abstract class LocalRuns<Run extends Session, Places extends RecordOfSessions, Context, Answer = unknown> extends SessionRuns<
  Run,
  Places,
  Context,
  Answer
> {
  protected abstract readonly services: Local<Places, Run>
  protected abstract readonly program: Parent<Run, Places, Context>['program'] & { newId(): string; topOf(project: string, id: string): Promise<Top | null> }
  protected abstract switchedToken(token: string): boolean
  abstract deliver(key: string, text: string, messages?: readonly AgentMessage[]): boolean

  find(id: string): Run | null {
    for (const run of this.runs.values()) {
      if (run.what === 'session' && (run.id === id || run.settled === id)) return run
    }
    return null
  }

  sessionOf(asked: string): string {
    const run = this.find(asked)
    return run?.switchedTo ? asked : (run?.settled ?? this.services.learnedSession(asked) ?? asked)
  }

  startedOf(token: string): Started | null {
    if (this.switchedToken(token)) return null
    return this.tokens.startedOf(token)
  }

  placeOf(token: string, projectPath: string | null): RecordedPlace | null {
    if (this.switchedToken(token)) return null
    return this.tokens.placeOf(token, projectPath)
  }

  async recordedPlace(token: string, projectPath: string | null, facts = false): Promise<RecordedPlaceResult> {
    if (this.switchedToken(token)) return { ok: true, place: null }
    const result = await this.tokens.recordedPlace(token, projectPath, facts)
    if (result.place && this.placeOf(token, projectPath)?.conversation !== result.place.conversation) return { ok: true, place: null }
    return result
  }

  end(id: string): boolean {
    const run = this.find(id)
    if (!run) return false

    this.markWorking(run.projectPath, run.settled, 'finished')
    kill(run.pty)
    return true
  }

  protected recordTurn(run: Run, end: TurnEnd): void {
    if (!this.recorder || !run.token) return
    this.recorder.turn(run.settled ?? run.id, { token: run.token, end, words: null })
  }

  endAll(): void {
    this.toolCalls?.stop()
    for (const run of this.runs.values()) {
      kill(run.pty)

      this.services.removeKit(run.plugin)
    }
  }

  remindStalls(): number {
    let reminded = 0
    for (const run of this.runs.values()) {
      if (run.what !== 'session' || run.ended || run.rested || run.switchedTo) continue
      const settings = this.services.readSettings(run.projectPath)
      const state = this.deliveryState(run)
      const own = run.token !== null && (run.joined === null || run.owned)
      const decided = run.reminder.decide(this.now(), { on: settings.remindTurnEnd, wake: settings.wakeOnMessages, own, state })
      if (!decided.remind) continue
      const now = this.now()
      run.prompt = { chars: 0, sentAt: now + ENTER_AFTER }
      run.stirredAt = now
      run.reminder.reminded(now)
      this.typeAtPrompt(run, pasted(TURN_REMINDER))
      this.log(`${this.policy.prefix}: ${run.settled ?? run.id} stopped without saying how its turn ended; reminded once — ${decided.why}`)
      reminded += 1
    }
    return reminded
  }

  async resumeFor(key: string, text: string, messages: readonly AgentMessage[] = []): Promise<boolean> {
    const where = this.asleep.get(key)
    if (!where || this.runOf(key)) return false
    const run = await this.start(where.projectPath, key, {
      what: 'session',
      projectPath: where.projectPath,
      projectId: projectIdAt(where.projectPath),
      place: where.place,
      session: key,
      unwatched: true,
      cols: 120,
      rows: 40,
    })
    if ('code' in run) {
      this.log(`${this.policy.prefix}: a message came for ${key}, which could not be resumed — ${run.why}`)
      return false
    }
    this.log(`${this.policy.prefix}: a message came for ${key}, asleep; resumed, and it is typed in at its prompt`)

    this.wakes.woke(key)
    const until = this.now() + RESUME_READY_MS
    while (!run.ended && this.now() < until) {
      if (this.standing(run).state === 'idle') return this.deliver(run.settled ?? run.id, text, messages)
      await new Promise((done) => setTimeout(done, 500))
    }
    return false
  }

  protected canDeliver(run: Run): boolean {
    if (run.switchedTo || !run.settled) return false
    const read = this.services.readPlaces(run.projectPath)
    if (!read.ok) return false
    const id = run.settled
    return (
      (this.services.isPlaceless(read.value, id) || Boolean(this.services.placeEntryFor(read.value, id))) &&
      (!run.token || read.value.sessions[id]?.token === run.token)
    )
  }

  protected async topOf(projectPath: string, id: string): Promise<Top | Refusal | null> {
    const top = await this.program.topOf(projectPath, id).catch(() => null)
    if (!top || 'orphan' in top) {
      if (top) this.log(`${this.policy.prefix}: ${id} is a sub-agent's conversation and the one that spawned it is not on this computer — nothing was started`)
      return top
    }
    if (top.id === id) return top
    const known = (await this.program.sessions(projectPath, [top.id])).find((one) => one.id === top.id)
    const moved = this.services.follow(projectPath, id, top.id, { label: known?.label, lastActive: known?.lastActive, provenAlias: true })
    if (!moved.ok) return { code: CLOSED.refused, why: moved.error }
    this.log(
      `${this.policy.prefix}: ${id} is a sub-agent's conversation — opened as the one that spawned it, ${top.id}, which the record now names in its place`,
    )
    return top
  }

  /** Detached sessions stay detached. Opening a placeless task at root never claims it. */
  protected remember(run: Run, place: NamedPlace): void {
    run.at = place
    this.changed()
    if (!run.settled) return

    const read = this.services.readPlaces(run.projectPath)

    const detached = read.ok && this.services.isDetached(read.value, run.settled)

    const placeless = read.ok && this.services.isPlaceless(read.value, run.settled) && spaceOf(place).length === 0
    const homeless = read.ok && !this.services.homeOf(read.value, run.settled) && !placeless
    const written = detached
      ? read
      : homeless
        ? this.services.assign(run.projectPath, place, run.settled, { label: run.label, lastActive: this.now() })
        : this.services.attach(run.projectPath, place, run.settled, { label: run.label, lastActive: this.now() })
    if (!written.ok) this.log(`${this.policy.prefix}: ${written.error}`)
  }

  protected localSpawn(
    file: string,
    args: string[],
    asked: Extract<Opening, { what: 'session' }>,
    cwd: string,
    projectPath: string,
    name: string,
    plugin: string | null,
    environment: () => NodeJS.ProcessEnv,
  ) {
    return this.lifecycle.spawnSession(file, args, asked, {
      cwd, projectPath, name, environment,
      beforeSpawn: () => this.exactLaunchRefusal(projectPath, asked),
      rollback: () => this.services.removeKit(plugin),
    })
  }

  protected async establish(run: Run) {
    if (run.what !== 'session' || run.switchedTo) return false
    if (!run.settled) {
      run.settled = await this.program.settled(run.projectPath, run.id, run.startedAt)
      if (!run.settled) return false
      if (run.prepare) this.readOnlyIds.add(run.settled)
      for (const viewer of run.viewers) viewer.say({ exists: true, session: run.settled })
    }
    run.asked += 1
    return true
  }

  protected launchOptions(prepare: boolean | undefined) {
    return {
      closed: CLOSED,
      prepare,
      readOnlyIds: this.readOnlyIds,
      log: (line: string) => this.log(`${this.policy.prefix}: ${line}`),
    }
  }

  protected reserve(
    request: Extract<Opening, { what: 'session' }> & { placeless?: true; task?: true },
    path: string,
    id: string,
    launch: (token?: string) => Promise<Run | Refusal>,
  ) {
    if (request.placeless) return launch()
    return this.launches.start(path, this.services.placeKey(request.place), id, request.session, Boolean(request.task), launch, {
      runs: this.runs,
      refused: CLOSED.refused,
      freshToken: this.services.freshToken,
      exact: request.exact,
      read: this.services.readPlaces,
      change: this.services.changeAttachment,
    })
  }

  protected releaseLaunch(run: Run) {
    if (run.key) this.services.changeAttachment(run.projectPath, (record) => releaseStart(record, run.key!, run.id), true)
  }

  protected launchDoors(
    configures: boolean | undefined,
    projectPath: string,
    projectId: string | null,
    settled: string | null,
    reservedToken: string | undefined,
    place: NamedPlace,
    placeless: boolean | undefined,
    port: Omit<Parameters<typeof sessionDoors>[5], 'issue' | 'kehikko' | 'host' | 'log'>,
  ) {
    return sessionDoors(configures, projectPath, projectId, settled, reservedToken, {
      ...port,
      issue: (token) => this.issue(token, { projectPath, projectId, place, ...(placeless && !settled ? { placeless: true as const } : {}) }),
      kehikko: () => (place.kehikko && 'key' in place.kehikko ? place.kehikko.key : null),
      host: () => this.host(),
      log: (line) => this.log(`${this.policy.prefix}: ${line}`),
    })
  }

  /** Secrets go only to this child, never into its arguments or a file. */
  protected sessionEnvironment(base: NodeJS.ProcessEnv, folder: NodeJS.ProcessEnv, secret: string | null, port: number | null, id: string) {
    return { ...base, ...folder, TERM, ...(secret ? { [TELL_ENV.port]: String(port), [TELL_ENV.secret]: secret, [TELL_ENV.session]: id } : {}) }
  }

  protected localTerminal(
    home: Parameters<SessionRuns<Run, Places, Context>['sessionTerminal']>[0]['home'],
    environment: () => NodeJS.ProcessEnv,
    create: Parameters<SessionRuns<Run, Places, Context>['sessionTerminal']>[0]['create'],
  ) {
    return this.sessionTerminal({ home, environment, create, remove: (run) => this.services.removeKit(run.plugin), release: (run) => this.releaseLaunch(run) })
  }

  protected readonly launches = new SessionLaunches<Run>()

  protected localSession<A>(
    terminal: { pty: Pty; screen: Screen },
    details: Omit<Parameters<typeof foregroundSession<A>>[0], 'at' | 'key' | 'place'> & { place: NamedPlace },
  ) {
    return {
      ...this.lifecycle.session(terminal.pty, terminal.screen),
      ...foregroundSession({ ...details, at: details.place, key: this.services.placeKey(details.place) }),
      reminder: turnReminder(),
    }
  }

  protected readonly opener = new SessionOpener<Run>()

  async open(asked: Extract<Opening, { what: 'session' }>, viewer: Viewer): Promise<Run | Refusal> {
    return this.opener.open(asked, viewer, {
      CLOSED,
      projectRoot: this.services.projectRoot,
      readPlaces: this.services.readPlaces,
      placeKey: this.services.placeKey,
      know: (path) => this.know(path),
      find: (id) => this.find(id),
      topOf: (path, id) => this.topOf(path, id),
      claim: (run, path, project) => this.claim(run, path, project),
      remember: (run, place) => this.remember(run, place),
      attach: (...args) => this.attach(...args),
      newId: () => this.program.newId(),
      start: (path, id, request) => this.start(path, id, request),
    })
  }

  deliverySessions(): DeliverySession[] {
    const held = new Set<string>()
    return deliverySessions({
      runs: this.runs.values(),
      held,
      eligible: (run) => this.canDeliver(run),
      reserve: (run, ids) => {
        if (this.services.reserveSwitched && run.switchedTo) ids.add(run.switchedTo)
      },
      state: (run) => this.deliveryState(run),
      settings: this.services.readSettings,
      projects: this.projects,
      read: this.services.readPlaces,
      place: this.services.placeEntryFor,
      asleep: this.asleep,
      remember: (id, projectPath, at) => this.asleep.set(id, { projectPath, place: placeOf(at) }),
      answersOnly: this.answersOnly,
      wakes: this.wakes,
      unviewed: this.unviewed,
      since: () => this.now() - ASLEEP_FOR,
    })
  }

  protected async moveTo(run: Run, said: string, _running?: Running<NonNullable<Run['joined']>>): Promise<void> {
    if (run.ended || !this.program.isId(said)) return
    const before = run.settled
    if (before) {
      if (said === before && !run.switchedTo) return
      // Suspend delivery before resolving the id. Keep the original viewer and lookup keys.
      this.services.switching?.(run)
      run.switchedTo = said
      const resolved = said === before ? before : await this.program.settled(run.projectPath, said, 0)
      if (run.ended || run.switchedTo !== said) return
      if (resolved === before) delete run.switchedTo
      else {
        run.told = null
        run.turnEnd = null
      }
      this.changed()
      return
    }
    const now = await this.program.settled(run.projectPath, said, 0)
    if (!now || run.ended || run.settled) return
    this.services.learnSession(run.id, now)
    await this.settle(run)
  }
}

export abstract class TitledRuns<
  R extends Session,
  P extends RecordOfSessions,
  C,
  Answer,
  Request extends Extract<Opening, { what: 'session' }>,
> extends LocalRuns<R, P, C, Answer> {
  protected abstract readonly titleLimit: number
  private heldTitles?: SessionTitles
  protected get titles() {
    return (this.heldTitles ??= new SessionTitles(this.titleLimit))
  }

  titled(session: string, known: { label: string; firstPrompt?: string } | undefined, kept?: { title?: string }): string {
    return this.titles.titled(session, known, kept)
  }

  protected abstract launchSession(path: string, id: string, token: string | undefined, asked: Request): Promise<R | Refusal>
  protected async start(path: string, id: string, asked: Request): Promise<R | Refusal> {
    return this.reserve(asked, path, id, (token) => this.launchSession(path, id, token, asked))
  }
}

export class SessionTitles extends Map<string, string> {
  constructor(private readonly limit: number) {
    super()
  }
  titled(session: string, known: { label: string; firstPrompt?: string } | undefined, kept?: { title?: string }): string {
    const given = this.get(session) ?? kept?.title
    return given && (!known?.label || known.label === known.firstPrompt) ? given : (known?.label ?? '')
  }

  entitle(session: string, title: string): void {
    const said = title
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .trim()
      .slice(0, this.limit)
    if (!said) return
    this.set(session, said)
    while (this.size > 256) this.delete(this.keys().next().value!)
  }
}

export function withAddress<T extends { hookSpecificOutput: { additionalContext?: string } }>(notes: T | null, addressed: string | null) {
  if (!addressed) return notes
  const additionalContext = [notes?.hookSpecificOutput.additionalContext, addressed].filter(Boolean).join('\n')
  return { hookSpecificOutput: { hookEventName: 'UserPromptSubmit' as const, additionalContext } }
}
