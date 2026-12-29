import { Scenario, type Folders } from './scenario.js'
import { defineSteps } from './gherkin.js'
import type { BelongRecord, BelongSession } from '../record/belong.js'
import type { OpenStep } from '../page/open-step.js'

const KEHIKKO = { key: 'k1a2b3c4' }
type Place = { epic: string; parts: string[]; kehikko: typeof KEHIKKO; kehikkoName: string }
type Write = { ok: true } | { ok: false; error: string }
interface Turn {
  token?: string | null
  decisions?: import('../run/decisions.js').Decision[]
  stated?: { state: 'working' | 'finished' | 'needs-you'; since: number }
  working?: string
  turned?: boolean
}

interface PlaceAdapter<Listing> {
  folders: Folders
  ticket: string
  answer(method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null, ticket: string): Promise<{ body?: unknown } | null>
  decide(listing: Listing): OpenStep
  placeKey(place: Place): string
  born(project: string, place: Place, id: string, previous: null, options: { label: string; title?: string; task?: true }): Write
  markSession(project: string, id: string, edit: (entry: Turn) => boolean): Write
}

interface SessionListing { sessions: { id: string }[]; attached?: string[]; own?: string | null }

/** Scenario titles identify real sessions. Read through the module door and use the same opener as its page. */
export abstract class PlaceWorld<Listing extends SessionListing> extends Scenario {
  answer: { outcome: string; words: string } | null = null
  opened?: string
  protected readonly undo: (() => void)[] = []
  abstract conversation(title: string): string
  protected readonly ids = new Map<string, string>()

  constructor(protected readonly adapter: PlaceAdapter<Listing>) { super(adapter.folders) }

  /** Some programs must be copied away from the checkout to exercise executable discovery. */
  protected installStandIn(source: string, env: Record<string, string | undefined>, delimiter: string, copy?: {
    runtime?: string
    names: string[]; executable: string[]
    copyFileSync(source: string, target: string): void
    chmodSync(path: string, mode: number): void
  }) {
    const { join } = this.adapter.folders
    const bin = copy ? this.dir('bin') : source
    if (copy) {
      if (copy.runtime) copy.copyFileSync(copy.runtime, join(bin, 'runtime.js'))
      for (const name of copy.names) copy.copyFileSync(join(source, name), join(bin, name))
      for (const name of copy.executable) copy.chmodSync(join(bin, name), 0o755)
    }
    const path = env.PATH
    env.PATH = bin + delimiter + (path ?? '')
    this.undo.push(() => { env.PATH = path })
  }


  protected place(space: string) {
    const id = space.toLowerCase()
    return { epic: id, parts: [] as string[], kehikko: KEHIKKO, kehikkoName: 'Development' }
  }

  protected key(space: string): string {
    return this.adapter.placeKey(this.place(space))
  }

  protected id(title: string): string {
    const id = this.ids.get(title)
    if (!id) throw new Error(`no conversation is called ${JSON.stringify(title)} here`)
    return id
  }

  protected title(id: string | null): string {
    if (id === null) return 'a new conversation'
    for (const [title, one] of this.ids) if (one === id) return title
    return id
  }

  protected must<T>(written: { ok: true; value?: T } | { ok: false; error: string }): void {
    if (!written.ok) throw new Error(written.error)
  }

  async personStarts(space: string, title: string): Promise<void> {
    this.must(this.adapter.born(this.project, this.place(space), this.conversation(title), null, { label: title }))
  }

  async turnEnds(title: string, how: 'done' | 'needs-you'): Promise<void> {
    this.must(
      this.adapter.markSession(this.project, this.id(title), (entry) => {
        entry.stated = { state: how === 'done' ? 'finished' : 'needs-you', since: Date.now() }
        delete entry.working
        entry.turned = true
        return true
      }),
    )
  }

  async works(title: string): Promise<void> {
    this.must(
      this.adapter.markSession(this.project, this.id(title), (entry) => {
        entry.stated = { state: 'working', since: Date.now() }
        entry.working = new Date().toISOString()
        return true
      }),
    )
  }

  async recordWritten(): Promise<void> {
    /* Any write: the module looks at a conversation and finds nothing new to say. */
    const [first] = this.ids.values()
    this.must(this.adapter.markSession(this.project, first!, () => false))
  }

  protected async listing(space: string): Promise<Listing> {
    const query = new URLSearchParams({ projectPath: this.project, key: this.key(space) })
    const said = await this.adapter.answer('GET', '/api/place', query, null, this.adapter.ticket)
    if (!said) throw new Error('the module does not answer /api/place')
    const body = said.body as Listing & { ok: boolean; error?: string }
    if (!body.ok) throw new Error(body.error ?? 'the listing failed')
    return body
  }

  async opens(space: string): Promise<string> {
    const listing = await this.listing(space)
    const step = this.adapter.decide(listing)
    if (listing.attached && listing.attached.length > 1) return 'Choose a conversation'
    if (step.do !== 'open') throw new Error(`the place would ${step.do} the program, not open a conversation`)
    return this.title(step.session)
  }

  async listed(space: string): Promise<string[]> {
    const listing = await this.listing(space)
    const ids = listing.sessions.map((one) => one.id)
    const own = listing.own && ids.includes(listing.own) ? [listing.own] : []
    return [...own, ...ids.filter((id) => id !== listing.own)].map((id) => this.title(id))
  }

  async deletes(space: string, title: string, confirm: boolean): Promise<{ outcome: string; words: string }> {
    const said = await this.adapter.answer('POST', '/api/delete-other', new URLSearchParams(), { projectPath: this.project, key: this.key(space), session: this.id(title), confirm }, this.adapter.ticket)
    if (!said) throw new Error('the module does not answer /api/delete-other')
    const body = said.body as { outcome: string; lost?: string; said?: string; why?: string; error?: string }
    if (!body.outcome) throw new Error(body.error ?? 'Delete answered nothing')
    return { outcome: body.outcome, words: body.lost ?? body.said ?? body.why ?? '' }
  }
}

interface HistoryRecord extends BelongRecord {
  sessions: Record<string, BelongSession & { added: string; label: string; lastActive: string | null }>
}

interface AttachmentAdapter<R extends HistoryRecord> {
  readPlaces(project: string): { ok: true; value: R } | { ok: false; error: string }
  change(project: string, edit: (record: HistoryRecord) => void, durable?: boolean): Write
  homeOf(record: R, id: string): string | null
  placeEntryFor(record: R, id: string): unknown
  assign(project: string, place: Place, id: string, options: { own: true; replace?: string[] }): Write
  withMissingTranscript(settled: (project: string, id: string) => Promise<null>): {
    open(request: { what: 'session'; projectPath: string; session: null; cols: number; rows: number; place: Place },
      viewer: { say(): void; output(): void; close(): void }): Promise<object>
  }
}

/** Exercise historical memberships, competing windows and explicit replacement on the real record. */
export abstract class AttachmentWorld<Listing extends SessionListing, R extends HistoryRecord> extends PlaceWorld<Listing> {
  constructor(adapter: PlaceAdapter<Listing>, protected readonly attachment: AttachmentAdapter<R>) {
    super(adapter)
  }

  async rootStartsRun(space: string, title: string): Promise<void> {
    const id = this.conversation(title)
    if (this.adapter.born(this.project, this.place(space), id, null, { label: title, title, task: true }).ok) throw new Error('Second attachment accepted')
    this.legacy(space, title, true)
  }

  protected async connectExternal<Showing>(
    space: string, title: string,
    running: { session: string; kind: 'background' | 'interactive' | 'other'; called: string; handle: string | null; pid: number | null; cwd: string; startedAt: number | null; name: string }[],
    runs: {
      feeds(page: string): unknown
      show(page: string, shown: { projectPath: string; key: string; place: Place; onScreen: true }): unknown
      showingIn(path: string): Showing
      told(path: string, assigned?: { key: string; session: string }): void
    },
    connect: (id: string, needs: {
      showingIn(path: string): Showing
      knownProjects(): string[]
      hostHas(folder: string): Promise<boolean>
      told(path: string, assigned?: { key: string; session: string }): void
    }) => Promise<string>,
  ) {
    const id = this.conversation(title)
    running.push({ session: id, kind: 'interactive', called: 'interactive', handle: null, pid: 4000 + this.n, cwd: this.project, startedAt: 1, name: title })
    const page = `page-${this.n}-behaviour`
    runs.feeds(page)
    runs.show(page, { projectPath: this.project, key: this.key(space), place: this.place(space), onScreen: true })
    const said = await connect(id, {
      showingIn: (path) => runs.showingIn(path),
      knownProjects: () => [this.project],
      hostHas: async (folder) => folder === this.project,
      told: (path, assigned) => runs.told(path, assigned),
    })
    if (this.listedNow(space).includes(id) || !said.includes('attached conversation')) throw new Error(`Unexpected connection result: ${said}`)
    this.legacy(space, title, false)
    running.splice(running.findIndex((one) => one.session === id), 1)
  }

  protected async checkHandoffConflict(from: string, to: string, tools: {
    folder: string
    chmodSync(path: string, mode: number): void
    disk(): R
    follow(project: string, from: string, to: string): Write
    passToken(project: string, from: string, to: string): { ok: true; value: R } | { ok: false; error: string }
    byToken(record: R, token: string): { id: string } | null
    make(next: string): {
      know(project: string): void
      recovered(project: string): Promise<unknown>
      open(request: { what: 'session'; projectPath: string; session: string; cols: number; rows: number; place: Place },
        viewer: { say(message: object): void; output(): void; close(): void }): Promise<object>
    }
  }): Promise<void> {
    const { folder, chmodSync, follow, passToken, byToken, disk } = tools
    const old = this.id(from)
    const next = this.id(to)
    const token = 'session-change-test-key-123456'
    const runs = tools.make(next)
    runs.know(this.project)
    await runs.recovered(this.project)
    this.must(this.attachment.change(this.project, (places) => { places.sessions[old]!.token = token }, true))
    const before = JSON.stringify(disk())
    const unassigned = this.conversation('Not yet attached')
    chmodSync(folder, 0o500)
    try {
      if (follow(this.project, old, unassigned).ok || JSON.stringify(disk()) !== before) throw new Error('Failed handoff changed the record')
    } finally {
      chmodSync(folder, 0o700)
    }
    if (follow(this.project, old, next).ok) throw new Error('Cross-space continuation accepted')
    const passed = passToken(this.project, old, next)
    if ((passed.ok && byToken(passed.value, token)?.id !== old) || JSON.stringify(disk()) !== before) {
      throw new Error('A cross-space switch moved the original token')
    }
    const seen: string[] = []
    const result = await runs.open({ what: 'session', projectPath: this.project, place: this.place('Auth'), session: old, cols: 120, rows: 40 },
      { say(message) { if ('session' in message && typeof message.session === 'string') seen.push(message.session) }, output() {}, close() {} })
    if (!('code' in result) || seen.includes(next) || JSON.stringify(disk()) !== before) throw new Error('Refused continuation reached the viewer')
  }

  protected async checkFailedStart(space: string, tools: {
    blocked?: string
    project: string
    folder: string
    join(...paths: string[]): string
    readFileSync(path: string, encoding: 'utf8'): string
    chmodSync(path: string, mode: number): void
    make(spawn: () => never): {
      open(request: { what: 'session'; projectPath: string; session: null; cols: number; rows: number; place: Place },
        viewer: { say(): void; output(): void; close(): void }): Promise<object | { code: number; why: string }>
    }
  }): Promise<void> {
    const { blocked, project, folder, join, readFileSync, chmodSync } = tools
    const place = this.place(space)
    const key = this.key(space)
    const file = join(folder, 'places.json')
    const calls: boolean[] = []
    const runs = tools.make(() => {
      calls.push(Boolean(JSON.parse(readFileSync(file, 'utf8')).starting?.[key]?.handle))
      throw new Error('simulated spawn failure')
    })
    const open = (projectPath = project) => runs.open({ what: 'session', projectPath, place, session: null, cols: 120, rows: 40 }, { say() {}, output() {}, close() {} })
    if (blocked && (!('code' in await open(blocked)) || calls.length || readFileSync(join(blocked, '.kehikot'), 'utf8') !== 'not a directory')) {
      throw new Error('Blocked record path allowed a launch or changed the file')
    }
    chmodSync(folder, 0o500)
    try {
      const first = await open()
      if (!('code' in first) || calls.length || !('why' in first) || typeof first.why !== 'string' || !first.why.includes('save')) throw new Error('A failed write must refuse the start before spawn')
    } finally {
      chmodSync(folder, 0o700)
    }
    await Promise.all([open(), open()])
    if (JSON.stringify(calls) !== '[true]') throw new Error(`Expected one reserved launch, got ${JSON.stringify(calls)}`)
    if (JSON.parse(readFileSync(file, 'utf8')).starting?.[key]) throw new Error('Failed spawn left a reservation')
    await open()
    if (JSON.stringify(calls) !== '[true,true]') throw new Error('Failed launch prevented a retry')
  }

  protected legacy(space: string, title: string, task: boolean): void {
    this.must(this.attachment.change(this.project, (places) => {
      const key = this.key(space)
      const id = this.id(title)
      places.places[key]!.sessions.push(id)
      places.sessions[id] = { added: new Date().toISOString(), lastActive: null, label: title, home: key, ...(task ? { task: true as const } : {}) }
    }))
  }

  async disconnectStale(space: string): Promise<void> {
    const id = this.listedNow(space)[0]!
    this.must(this.adapter.markSession(this.project, id, entry => {
      entry.stated = { state: 'needs-you', since: 1 }
      return true
    }))
    await this.reopenTogether(space)
    const key = this.key(space)
    const detach = () => this.adapter.answer('POST', '/api/detach', new URLSearchParams(), { projectPath: this.project, key, session: id }, this.adapter.ticket)
    // A failed restore does not resolve a saved question.
    const refused = await detach()
    const before = this.attachment.readPlaces(this.project)
    if ((refused?.body as { ok?: boolean } | undefined)?.ok !== false || !before.ok ||
        this.attachment.homeOf(before.value, id) !== key || !this.listedNow(space).includes(id)) {
      throw new Error('Failed restore did not protect the waiting conversation')
    }
    this.must(this.adapter.markSession(this.project, id, entry => {
      entry.stated = { state: 'finished', since: Date.now() }
      return true
    }))
    const result = await detach()
    const read = this.attachment.readPlaces(this.project)
    if (!(result?.body as { ok?: boolean } | undefined)?.ok || !read.ok || !read.value.sessions[id]?.detached ||
        this.attachment.homeOf(read.value, id) || this.listedNow(space).includes(id) || (await this.listing(space)).attached?.length) {
      throw new Error('Stale conversation was not disconnected with its record retained')
    }
  }

  async staleDetach(space: string): Promise<void> {
    const id = this.listedNow(space)[0]!
    this.must(this.attachment.assign(this.project, this.place('Elsewhere'), id, { own: true }))
    const result = await this.adapter.answer('POST', '/api/detach', new URLSearchParams(), { projectPath: this.project, key: this.key(space), session: id }, this.adapter.ticket)
    if (!result) throw new Error('No detach response')
    if ((result.body as { ok: boolean }).ok) throw new Error('Historical listing disconnected the current owner')
    const read = this.attachment.readPlaces(this.project)
    if (!read.ok || this.attachment.homeOf(read.value, id) !== this.key('Elsewhere') || !this.attachment.placeEntryFor(read.value, id)) throw new Error('Lost current attachment')
  }

  async scopedReplacement(space: string): Promise<void> {
    const historical = this.conversation('Legacy')
    const key = this.key(space)
    const other = this.key('Elsewhere')
    const old = this.listedNow(space)[0]!
    this.must(this.attachment.change(this.project, (places) => {
      places.sessions[historical] = { added: new Date().toISOString(), lastActive: null, label: 'Legacy' }
      places.places[key]!.sessions.push(historical)
      places.places[other] = { ...this.place('Elsewhere'), kehikko: null, sessions: [historical], current: historical }
    }))
    const before = await this.listing(space)
    if (before.attached?.length !== 1 || before.attached[0] !== old) throw new Error('Legacy history counted as attached')
    const id = this.conversation('New owner')
    const place = this.place(space)
    if (this.attachment.assign(this.project, place, id, { own: true, replace: [old, historical] }).ok) throw new Error('Cross-space replacement accepted')
    this.must(this.attachment.assign(this.project, place, id, { own: true, replace: [old] }))
    const read = this.attachment.readPlaces(this.project)
    if (!read.ok) throw new Error(read.error)
    const record = read.value
    if (record.sessions[historical]?.detached || !record.places[other]?.sessions.includes(historical) ||
        !record.places[key]?.sessions.includes(historical) || this.attachment.homeOf(record, historical) || this.attachment.placeEntryFor(record, historical) ||
        this.attachment.placeEntryFor(record, old) || !this.attachment.placeEntryFor(record, id)) throw new Error('Unsafe historical membership after replacement')
  }

  async reopenTogether(space: string): Promise<void> {
    const attempts: string[] = []
    const runs = this.attachment.withMissingTranscript(async (_project, id) => {
      attempts.push(id)
      return null
    })
    const open = (key: string) => runs.open({
      what: 'session', projectPath: this.project, session: null, cols: 120, rows: 40,
      place: { ...this.place(space), kehikko: { key } },
    }, { say() {}, output() {}, close() {} })
    const expected = this.listedNow(space)[0]
    const results = await Promise.all([open('k1a2b3c4'), open('k9a8b7c6')])
    if (attempts.length !== 1 || attempts[0] !== expected || !results.every((result) => 'code' in result)) {
      throw new Error(`Expected one resume and no fallback, got ${JSON.stringify(attempts)} for ${expected}`)
    }
    await open('k9a8b7c6')
    if (attempts.at(1) !== expected) throw new Error('A failed start must allow a retry by the same id')
  }

  async choose(space: string, title: string): Promise<void> {
    const replace = (await this.listing(space)).attached
    if (replace?.length !== 2) throw new Error('Expected both full ids')
    const assign = async (session: string) => {
      const result = await this.adapter.answer('POST', '/api/assign', new URLSearchParams(), { projectPath: this.project, key: this.key(space), session, own: true, replace }, this.adapter.ticket)
      if (!result) throw new Error('No assign response')
      return (result.body as { ok: boolean }).ok
    }
    const id = this.id(title)
    const other = replace.find((one) => one !== id)!
    if (!await assign(id) || await assign(other)) throw new Error('The confirmed selection must only succeed once')
    const read = this.attachment.readPlaces(this.project)
    if (!read.ok || !read.value.sessions[other]?.detached || read.value.sessions[other]?.home) throw new Error('Old owner still attached')
  }

  protected listedNow(space: string): string[] {
    const read = this.attachment.readPlaces(this.project)
    if (!read.ok) throw new Error(read.error)
    return read.value.places[this.key(space)]?.sessions ?? []
  }
}

export function attachmentSteps<W extends {
  scopedReplacement(space: string): Promise<void>
  disconnectStale(space: string): Promise<void>
  staleDetach(space: string): Promise<void>
  failedStart(space: string): Promise<void>
  reopenTogether(space: string): Promise<void>
  choose(space: string, title: string): Promise<void>
}>() {
  return defineSteps<W>(define => {
    define('the person replaces the owner of {string} beside a multi-space history', (w, space) => w.scopedReplacement(String(space)))
    define('the person disconnects the stale conversation in {string}', (w, space) => w.disconnectStale(String(space)))
    define('an old window tries to disconnect the moved chat from {string}', (w, space) => w.staleDetach(String(space)))
    define('two windows retry {string} after a storage failure and a failed launch', (w, space) => w.failedStart(String(space)))
    define('two windows reopen {string} together after a restart', (w, space) => w.reopenTogether(String(space)))
    define('the person keeps {string} in {string}', (w, title, space) => w.choose(String(space), String(title)))
  })
}

export function handoffSteps<W extends {
  switchOnly(from: string, to: string): Promise<void>
  handoff(from: string, to: string, space: string): Promise<void>
  conflictingHandoff(from: string, to: string): Promise<void>
}>() {
  return defineSteps<W>(define => {
    define('the terminal switches from {string} to {string} without a handoff', (w, from, to) => w.switchOnly(String(from), String(to)))
    define('the program carries {string} on as {string} in {string}', (w, from, to, space) => w.handoff(String(from), String(to), String(space)))
    define('the program tries to carry {string} on as {string} across spaces', (w, from, to) => w.conflictingHandoff(String(from), String(to)))
  })
}

type HandoffTools<R extends HistoryRecord> = Parameters<AttachmentWorld<SessionListing, R>['checkHandoffConflict']>[2]
type StartTools = Parameters<AttachmentWorld<SessionListing, HistoryRecord>['checkFailedStart']>[1]

/** Modules with a live terminal that can change session exercise replacement and failed writes on disk. */
export abstract class HandoffWorld<Listing extends SessionListing, R extends HistoryRecord> extends AttachmentWorld<Listing, R> {
  constructor(adapter: PlaceAdapter<Listing>, attachment: AttachmentAdapter<R>, protected readonly tools:
    Omit<HandoffTools<R>, 'folder'> & Pick<StartTools, 'readFileSync'> & {
      moduleFolder: string
      start: StartTools['make']
      writeFileSync(path: string, text: string): void
      mkdirSync(path: string, options: { recursive: true }): unknown
      assign(project: string, place: Place, id: string): Write
      inbox(project: string): Promise<readonly { id: string; label: string; detail: string }[]>
    }) { super(adapter, attachment) }

  protected checkOwner(disk: R, space: string, old: string, next: string, token: string) {
    const { homeOf, placeEntryFor } = this.attachment
    const { byToken } = this.tools
    const key = this.key(space)
    if (homeOf(disk, old) || homeOf(disk, next) !== key || disk.places[key]?.own !== next ||
        disk.places[key]?.current !== next || byToken(disk, token)?.id !== next ||
        !(disk.sessions[old] as Turn | undefined)?.turned || !placeEntryFor(disk, next) || placeEntryFor(disk, old)) {
      throw new Error('Continuation did not commit the new owner, token and preserved history together')
    }
  }

  protected async switchViewer<Run extends { id: string; token?: string | null; settled: string | null; pty: { pid: number } }>(
    old: string, to: string, token: string,
    running: { length: number; splice(start: number, count: number, value: {
      session: string; kind: 'interactive'; called: 'interactive'; handle: null; pid: number; cwd: string; startedAt: number; name: string
    }): unknown },
    runs: {
      open(request: { what: 'session'; projectPath: string; place: Place; session: string; cols: number; rows: number },
        viewer: { say(message: { session?: unknown }): void; output(): void; close(): void }): Promise<Run | { code: unknown; why: string }>
      deliverySessions(): readonly { own?: boolean; token?: string | null }[]
      track(run: Run): Promise<unknown>
      sessionOf(id: string): unknown
      find(id: string): unknown
    },
  ) {
    const seen: string[] = []
    const run = await runs.open({ what: 'session', projectPath: this.project, place: this.place('Auth'), session: old, cols: 120, rows: 40 },
      { say(message) { if (typeof message.session === 'string') seen.push(message.session) }, output() {}, close() {} })
    if ('code' in run) throw new Error(run.why)
    // Supply the fake process's token without installing a terminal configuration.
    run.token = token
    const owns = () => runs.deliverySessions().some((one) => one.own && one.token === token)
    if (!owns()) throw new Error('Original session did not own delivery')
    const switchTo = async (id: string) => {
      running.splice(0, running.length, { session: id, kind: 'interactive', called: 'interactive', handle: null, pid: run.pty.pid, cwd: this.project, startedAt: 1, name: to })
      await runs.track(run)
      if (run.settled !== old || runs.sessionOf(old) !== old || (id !== old && (runs.find(id) === run || seen.includes(id)))) {
        throw new Error('A terminal switch changed the original viewer or session address')
      }
    }
    return { run, owns, switchTo }
  }

  protected async checkSwitched(owns: () => boolean, runs: { recordedPlace(token: string, project: string): Promise<{ place: unknown }> }, token: string, old: string) {
    if (owns() || (await runs.recordedPlace(token, this.project)).place ||
        this.tools.byToken(this.tools.disk(), token)?.id !== old) throw new Error('Switched terminal inherited authority')
  }

  protected async restoreDelivery(old: string, extra: string, owns: () => boolean, switchTo: (id: string) => Promise<void>) {
    const { assign } = this.attachment
    await switchTo(old)
    if (!owns()) throw new Error('Returning to the original conversation did not restore delivery')
    this.must(assign(this.project, this.place('Auth'), extra, { own: true, replace: [old] }))
    if (owns()) throw new Error('Replaced chat kept delivery')
    this.must(assign(this.project, this.place('Auth'), old, { own: true, replace: [extra] }))
  }


  async conflictingHandoff(from: string, to: string): Promise<void> {
    const folder = this.adapter.folders.join(this.project, '.kehikot', this.tools.moduleFolder)
    await this.checkHandoffConflict(from, to, { ...this.tools, folder })
  }

  async failedStart(space: string): Promise<void> {
    const { join } = this.adapter.folders
    const { writeFileSync, mkdirSync, chmodSync, readFileSync, assign } = this.tools
    const blocked = this.dir('blocked')
    writeFileSync(join(blocked, '.kehikot'), 'not a directory')
    if (assign(blocked, this.place(space), this.id('Plan the login')).ok) throw new Error('Assigned through a blocked record path')
    const replacement = this.attachment.assign(blocked, this.place(space), this.id('Plan the login'), { own: true, replace: [] })
    if (replacement.ok || this.attachment.readPlaces(blocked).ok) throw new Error('Blocked path looked like a free space')
    const project = this.dir('fresh')
    const folder = join(project, '.kehikot', this.tools.moduleFolder)
    mkdirSync(folder, { recursive: true })

    await this.checkFailedStart(space, {
      blocked, project, folder, join, readFileSync, chmodSync, make: this.tools.start,
    })
  }

  async leftAsLastOpen(space: string, title: string): Promise<void> {
    const { join } = this.adapter.folders
    const { readFileSync, writeFileSync } = this.tools
    /* The file as a release before this one wrote it: the conversation the place last had open, named as such. */
    const file = join(this.project, '.kehikot', this.tools.moduleFolder, 'places.json')
    const raw = JSON.parse(readFileSync(file, 'utf8')) as { places: Record<string, { current?: string }> }
    raw.places[this.key(space)]!.current = this.id(title)
    writeFileSync(file, JSON.stringify(raw, null, 2))
  }

  async othersItems(): Promise<{ label: string; detail: string }[]> {
    /* The module's own Inbox lines, once it has asked the program what it calls the conversations they name. */
    return (await this.tools.inbox(this.project))
      .filter((row) => row.id.startsWith('others-here:'))
      .map((row) => ({ label: row.label, detail: row.detail }))
  }
}


/** These stand-in runs never spawn a real process. The failed launch injects the scenario's throwing spawn. */
function handoffPrograms<Program extends { supports(file: string): Promise<object> }, Runs>(
  get: () => Program,
  create: (options: { program: Program; spawn(): never; every: null; watchEvery: null }) => Runs,
) {
  function run(program: Program, spawn = (): never => { throw new Error('unexpected spawn') }) {
    return create({ program, spawn, every: null, watchEvery: null })
  }
  return {
    withMissingTranscript: (settled: (project: string, id: string) => Promise<null>) => run({ ...get(), settled }),
    make: (next: string) => run({ ...get(), topOf: async () => ({ id: next }) }),
    start: (spawn: () => never) => run({
      ...get(), settled: async () => null,
      supports: async (file: string) => ({ ...await get().supports(file), backgrounds: false, tells: false, plugins: false, configures: false }),
    }, spawn),
    switching: () => ({
      ...get(), supports: async (file: string) => ({ ...await get().supports(file), backgrounds: false, lists: true, plugins: false, configures: false }),
    }),
    registry: () => run(get(), () => { throw new Error('nothing is started here') }),
  }
}

type Interactive = Parameters<AttachmentWorld<SessionListing, HistoryRecord>['connectExternal']>[2]
type Registry<Showing> = {
  feeds(page: string): unknown
  show(page: string, shown: { projectPath: string; key: string; place: Place; onScreen: true }): unknown
  showingIn(path: string): Showing
  told(path: string, assigned?: { key: string; session: string }): void
  inboxOf(project: string): Promise<readonly { id: string; label: string; detail: string }[]>
} & ReturnType<HandoffTools<HistoryRecord>['make']> & ReturnType<StartTools['make']>

/** The same live registry backs external connections and Inbox listings. Re-read the durable record before queued writes flush. */
export abstract class TerminalWorld<Listing extends SessionListing, R extends HistoryRecord,
  Program extends { supports(file: string): Promise<object> }, Showing> extends HandoffWorld<Listing, R> {
  readonly program: string
  protected readonly running: Interactive = []
  protected readonly switching: () => Program
  private readonly registry: Registry<Showing>
  private readonly external: (space: string, title: string) => Promise<void>
  private readonly finish: () => Promise<void>
  private readonly stored: (project: string, id: string) => Promise<boolean>

  constructor(
    adapter: Omit<PlaceAdapter<Listing>, 'folders'> & { label: string },
    record: Omit<AttachmentAdapter<R>, 'withMissingTranscript'> & Pick<HandoffTools<R>, 'follow' | 'passToken' | 'byToken'> & {
      assign(project: string, place: Place, id: string): Write
      tidy(raw: unknown): R
    },
    driver: {
      folders: Folders
      flushRecord?(): unknown
      files: Pick<HandoffTools<R>, 'chmodSync'> & Pick<StartTools, 'readFileSync'> & {
        moduleFolder: string
        writeFileSync(path: string, text: string): void
        mkdirSync(path: string, options: { recursive: true }): unknown
        existsSync(path: string): boolean
      }
      program: Program
      create(options: { program: Program; spawn(): never; every: null; watchEvery: null }): Registry<Showing>
      here(id: string, text: string, needs: {
        program: Program
        showingIn(path: string): Showing
        knownProjects(): string[]
        hostHas(folder: string): Promise<boolean>
        told(path: string, assigned?: { key: string; session: string }): void
      }): Promise<string>
      install: Parameters<PlaceWorld<Listing>['installStandIn']>
      stored(project: string, id: string): Promise<boolean>
    },
  ) {
    const { files, folders } = driver
    const program = { ...driver.program, active: async () => ({ known: true, active: this.running }) }
    const programs = handoffPrograms(() => program, driver.create)
    super({ ...adapter, folders }, { ...record, withMissingTranscript: programs.withMissingTranscript }, {
      ...files, ...record, make: programs.make, start: programs.start,
      disk: () => record.tidy(JSON.parse(files.readFileSync(folders.join(this.project, '.kehikot', files.moduleFolder, 'places.json'), 'utf8'))),
      inbox: project => this.registry.inboxOf(project),
    })
    this.program = adapter.label
    this.installStandIn(...driver.install)
    this.stored = driver.stored
    this.registry = programs.registry()
    this.switching = programs.switching
    this.external = (space, title) => this.connectExternal(space, title, this.running, this.registry,
      (id, needs) => driver.here(id, '', { ...needs, program }))
    this.finish = async () => {
      if (driver.flushRecord) await driver.flushRecord()
      for (const one of this.undo.reverse()) one()
      this.removeFolders(files.existsSync)
    }
  }

  connectsHere(space: string, title: string) { return this.external(space, title) }
  protected onDisk() { return this.tools.disk() }
  async end() { await this.finish() }

  programHas(title: string) { return this.stored(this.project, this.id(title)) }

  protected continuation(from: string, to: string, decisions?: Turn['decisions']) {
    const old = this.id(from)
    const next = this.conversation(to)
    const token = 'session-change-test-key-123456'
    this.must(this.adapter.markSession(this.project, old, entry => {
      entry.token = token
      entry.turned = true
      if (decisions) entry.decisions = decisions
      return true
    }))
    return { old, next, token }
  }
  protected terminalSwitch(from: string, to: string) {
    return { old: this.id(from), next: this.id(to), token: 'session-change-test-key-123456' }
  }
}
