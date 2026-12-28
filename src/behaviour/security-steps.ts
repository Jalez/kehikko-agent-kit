import { Scenario, type Folders } from './scenario.js'
import { placedGuardsSchema, HOST_CALLER, SERVICE_CALLER_HEADER, SERVICE_PASS_HEADER } from 'kehikot-module-protocol'
import type { AgentBench, AgentConformanceOptions } from 'kehikot-module-protocol/testing'
import { defineSteps, type StepDefinition } from './gherkin.js'

interface SecurityScenario {
  said: { status: number; text: string } | null
  kehikotStartsWithKey(): void
  asksForTools(withKey: boolean): Promise<void>
  unplaced(title: string): void
  placedIn(title: string, space: string): void
  brings(title: string, space: string, as: 'nobody' | 'another module' | 'an unminted pass' | 'Kehikot'): Promise<void>
  finds(as: 'nobody'): Promise<void>
  filedUnder(title: string): string | null | Promise<string | null>
  onScreen(space: string): void
  typesHere(title: string, holds?: boolean): Promise<void>
  launchedIn(title: string, space: string): Promise<void>
  sendsWithKeyOf(title: string, other: string): Promise<void>
  sentAs(): string | null
  repository(worktree: string): void
  guardedBy(why: string): void
  startedIn(title: string, space: string): void
}

const has = (text: string, part: string, what: string) => {
  if (!text.includes(part)) throw new Error(`${what}: expected it to say ${JSON.stringify(part)}, it says ${JSON.stringify(text.slice(0, 400))}`)
}
const status = (w: SecurityScenario, want: number, what: string) => {
  if (w.said?.status !== want) throw new Error(`${what}: expected ${want}, got ${w.said?.status} ${JSON.stringify(w.said?.text.slice(0, 300))}`)
}

export function securityStepsFor<W extends SecurityScenario>(
  command: string, provider: (define: (pattern: string, run: StepDefinition<W>['run']) => void) => void,
) {
  return defineSteps<W>((define) => {
    provider(define)
    /* The launch key */
    define('Kehikot started the module with a launch key', (w) => w.kehikotStartsWithKey())
    define('a program on this computer asks the module for its tools without the key', (w) => w.asksForTools(false))
    define('it asks again with the key', (w) => w.asksForTools(true))
    define('it is refused for want of the key: {string}', (w, words) => {
      status(w, 401, 'the ask without the key')
      has(w.said!.text, String(words), 'the refusal')
    })
    define('the module’s tools are listed', (w) => {
      status(w, 200, 'the ask with the key')
      has(w.said!.text, '"tools"', 'the answer')
    })

    /* Kehikot's services */
    define('a conversation {string} filed under no space', (w, title) => w.unplaced(String(title)))
    define('a conversation {string} filed under {string}', (w, title, space) => w.placedIn(String(title), String(space)))
    define('a caller with no pass from Kehikot asks the module to file {string} under {string}', (w, title, space) => w.brings(String(title), String(space), 'nobody'))
    define('another module asks the module to file {string} under {string}', (w, title, space) => w.brings(String(title), String(space), 'another module'))
    define('a caller with a pass Kehikot did not mint asks the module to file {string} under {string}', (w, title, space) => w.brings(String(title), String(space), 'an unminted pass'))
    define('Kehikot asks the module to file {string} under {string}', (w, title, space) => w.brings(String(title), String(space), 'Kehikot'))
    define('a caller with no pass from Kehikot asks the module which conversations worked on a change', (w) => w.finds('nobody'))
    define('it is refused as forbidden', (w) => status(w, 403, 'the call'))
    define('{string} is filed under {string}', async (w, title, space) => {
      const filed = await w.filedUnder(String(title))
      if (filed !== String(space)) throw new Error(`${title} is filed under ${JSON.stringify(filed)}, not ${space}`)
    })
    define('{string} is filed under no space', async (w, title) => {
      const filed = await w.filedUnder(String(title))
      if (filed !== null) throw new Error(`${title} is filed under ${filed}`)
    })
    define('the module answers that it is elsewhere', (w) => {
      status(w, 200, 'bring')
      const outcome = (JSON.parse(w.said!.text) as { outcome?: string }).outcome
      if (outcome !== 'elsewhere') throw new Error(`bring answered ${JSON.stringify(outcome)}: ${w.said!.text}`)
    })

    /* Placement */
    define('the person has {string} on screen', (w, space) => w.onScreen(String(space)))
    define(`{string} types ${command}`, (w, title) => w.typesHere(String(title)))
    define(`{string} types ${command} in a folder Kehikot does not hold as a project`, (w, title) => w.typesHere(String(title), false))
    define('it is told: {string}', (w, words) => has(w.said!.text, String(words), `what ${command} said`))

    /* Messaging */
    define('{string} and {string}, two conversations the module launched in {string} and {string}', async (w, one, two, space, other) => {
      await w.launchedIn(String(one), String(space))
      await w.launchedIn(String(two), String(other))
    })
    define('{string} sends a message giving the key of {string}', (w, title, other) => w.sendsWithKeyOf(String(title), String(other)))
    define('the message is sent as {string}', (w, title) => {
      const as = w.sentAs()
      if (as !== String(title)) throw new Error(`the message was sent as ${JSON.stringify(as)}: ${w.said?.text}`)
    })

    /* Edit guards */
    define('the project is a git repository with a worktree {string}', (w, name) => w.repository(String(name)))
    define('a module on the kehikko refuses edits in a main checkout: {string}', (w, why) => w.guardedBy(String(why)))
    define('the module started {string} in {string}', (w, title, space) => w.startedIn(String(title), String(space)))
    define('the edit is refused: {string}', (w, words) => {
      status(w, 403, 'the edit')
      has(w.said!.text, String(words), 'the refusal')
    })
    define('the edit goes through', (w) => status(w, 200, 'the edit'))
  })
}

function serviceHeaders(host: { host: Pick<AgentBench['host'], 'mintPass'> }, otherModule: string, as: 'nobody' | 'another module' | 'an unminted pass' | 'Kehikot') {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (as === 'another module') Object.assign(headers, { [SERVICE_CALLER_HEADER]: otherModule, [SERVICE_PASS_HEADER]: host.host.mintPass() })
  if (as === 'an unminted pass') Object.assign(headers, { [SERVICE_CALLER_HEADER]: HOST_CALLER, [SERVICE_PASS_HEADER]: 'q'.repeat(40) })
  if (as === 'Kehikot') Object.assign(headers, { [SERVICE_CALLER_HEADER]: HOST_CALLER, [SERVICE_PASS_HEADER]: host.host.mintPass() })
  return headers
}

/** The door token must win over the other session's token in the message body. */
class ConversationKeys extends Map<string, string> {
  async send(host: Pick<AgentBench, 'call' | 'answer'>, title: string, other: string) {
    await host.call(this.get(title)!, 'send_message', { body: 'hello', placeToken: this.get(other)! })
    return { status: host.answer?.isError ? 400 : 200, text: host.answer?.text ?? '' }
  }

  sentAs(bench: { host: Pick<AgentBench['host'], 'asked'> } | null): string | null {
    const sends = bench?.host.asked.filter((one) => one.method === 'messages.send') ?? []
    const token = sends.at(-1)?.params.token
    for (const [title, key] of this) if (key === token) return title
    return token === undefined ? null : String(token)
  }
}

type NamedPlace = { epic: string; parts: string[]; kehikko: { key: string }; kehikkoName: string }
type Bench = Pick<AgentBench, 'call' | 'answer' | 'host' | 'close'>
interface SecurityFixture {
  before(request: Request, url: URL): Promise<Response | null | undefined> | Response | null | undefined
  here(id: string, holds: boolean): Promise<string>
  doorsFetch: typeof import('kehikot-module-protocol/serve').doorsFetch
  routes: Pick<import('kehikot-module-protocol/serve').DoorsOptions, 'stream' | 'build' | 'page' | 'maxBodyBytes' | 'ours'>

  folders: Folders
  bench: { open(options: AgentConformanceOptions): Promise<Bench> }
  manifest: import('kehikot-module-protocol/serve').DoorsOptions['manifest']
  answer: import('kehikot-module-protocol/serve').Answer
  placeKey(place: NamedPlace): string
  guardModule: string
  otherModule: string
  module: string
  origin: string
  kehikko: { key: string }
  env: Record<string, string | undefined>
  secretName: string
  mintLaunchSecret(): string
  join(...paths: string[]): string
  guardRepository(project: string, parent: string, branch: string): string
  assign(project: string, place: NamedPlace, id: string, options: { own: boolean }): { ok: true } | { ok: false; error: string }
  token(project: string, id: string): string | null | undefined
}

/** The module supplies the real server, transcript writer and host. Each scenario owns its keys and worktrees. */
export abstract class SecurityFixtureWorld extends Scenario {
  protected abstract readonly runs: {
    feeds(page: string): unknown
    show(page: string, shown: { projectPath: string; key: string; place: NamedPlace; onScreen: true }): unknown
  }
  protected abstract readonly running: { push(run: {
    session: string; kind: 'interactive'; called: 'interactive'; handle: null; pid: number; cwd: string; startedAt: number; name: string
  }): unknown }

  protected async server(request: Request): Promise<Response> {
    const before = await this.fixture.before(request.clone(), new URL(request.url))
    if (before) return before
    const { doorsFetch, manifest, answer, routes } = this.fixture
    const doors = doorsFetch({ ...routes, manifest, answer })
    return (await doors(request)) ?? new Response('not found', { status: 404 })
  }

  async typesHere(title: string, holds = true): Promise<void> {
    this.said = { status: 200, text: await this.fixture.here(this.id(title), holds) }
  }

  onScreen(space: string): void {
    this.show(space, this.runs)
  }

  runsIn(title: string, folder: 'the project' | 'elsewhere' = 'the project'): void {
    const id = this.conversation(title)
    const cwd = folder === 'the project' ? this.project : this.dir('elsewhere')
    this.running.push({ session: id, kind: 'interactive', called: 'interactive', handle: null, pid: 4000 + this.n, cwd, startedAt: 1, name: title })
  }

  protected guardNeeds<P, H>(token: string, program: P, host: () => Promise<H>) {
    return {
      program, host,
      startedOf: (asked: string) => asked === token ? { projectPath: this.project, projectId: null, place: this.place('Auth') } : null,
      keptGuards: () => null,
      keepGuards: () => {},
    }
  }

  protected async closeScenario() {
    await this.bench?.close()
    for (const one of this.undo.reverse()) await one()
    this.removeFolders()
  }

  protected abstract conversation(title: string): string
  protected bench: Bench | null = null
  protected guards: ReturnType<typeof placedGuardsSchema.parse> = []

  protected async host() {
    const { manifest, answer, bench } = this.fixture
    return this.bench ??= await bench.open({
      project: this.project, manifest,
      door: async (method, path, query, body) => answer(method, path, query, body, null),
      adopt: async () => { throw new Error('Use the placement command to adopt a security scenario session') },
    })
  }

  protected async headers(as: 'nobody' | 'another module' | 'an unminted pass' | 'Kehikot') {
    return serviceHeaders(await this.host(), this.fixture.otherModule, as)
  }

  guardedBy(why: string) {
    this.guards = placedGuardsSchema.parse([{ module: this.fixture.guardModule, name: 'Worktrees', guard: {
      id: 'main-checkout', tool: 'edit', match: { checkouts: ['main'] }, action: 'deny', why,
    } }])
  }

  protected filed<R>(title: string, exists: (file: string) => boolean,
    readPlaces: (project: string) => { ok: true; value: R } | { ok: false; error: string },
    homeOf: (record: R, id: string) => string | null,
  ) {
    if (!exists(this.fixture.join(this.project, '.kehikot'))) return null
    const read = readPlaces(this.project)
    if (!read.ok) throw new Error(read.error)
    const home = homeOf(read.value, this.id(title))
    if (home === null) return null
    for (const space of ['Auth', 'Docs', 'Billing']) if (this.fixture.placeKey(this.place(space)) === home) return space
    return home
  }

  protected show(space: string, runs: {
    feeds(page: string): unknown
    show(page: string, shown: { projectPath: string; key: string; place: NamedPlace; onScreen: true }): unknown
  }) {
    const page = `page-${++this.n}-security`
    runs.feeds(page)
    runs.show(page, { projectPath: this.project, key: this.fixture.placeKey(this.place(space)), place: this.place(space), onScreen: true })
  }

  protected placement<Program, Showing>(holds: boolean, program: Program, runs: {
    showingIn(path: string): Showing
    told(path: string, assigned?: { key: string; session: string }): void
  }) {
    return {
      program,
      showingIn: (path: string) => runs.showingIn(path),
      knownProjects: () => [this.project],
      hostHas: async (folder: string) => holds && folder === this.project,
      told: (path: string, assigned?: { key: string; session: string }) => runs.told(path, assigned),
    }
  }

  protected readonly undo: (() => unknown)[] = []
  protected readonly ids = new Map<string, string>()
  protected readonly keys = new ConversationKeys()
  protected readonly worktrees = new Map<string, string>()
  protected secret: string | null = null
  said: { status: number; text: string } | null = null

  constructor(protected readonly fixture: SecurityFixture) { super(fixture.folders) }

  protected place(space: string): NamedPlace {
    return { epic: space.toLowerCase(), parts: [], kehikko: this.fixture.kehikko, kehikkoName: 'Development' }
  }

  id(title: string): string {
    const id = this.ids.get(title)
    if (!id) throw new Error(`no conversation is called ${JSON.stringify(title)} here`)
    return id
  }

  kehikotStartsWithKey(): void {
    this.secret = this.fixture.mintLaunchSecret()
    const had = this.fixture.env[this.fixture.secretName]
    this.fixture.env[this.fixture.secretName] = this.secret
    this.undo.push(() => {
      if (had === undefined) delete this.fixture.env[this.fixture.secretName]
      else this.fixture.env[this.fixture.secretName] = had
    })
  }

  async asksForTools(withKey: boolean): Promise<void> {
    const headers: Record<string, string> = { 'content-type': 'application/json', ...(withKey && this.secret ? { authorization: `Bearer ${this.secret}` } : {}) }
    const response = await this.server(new Request(new URL('/mcp', this.fixture.origin), { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) }))
    this.said = { status: response.status, text: await response.text() }
  }

  placedIn(title: string, space: string): void {
    const id = this.conversation(title)
    const written = this.fixture.assign(this.project, this.place(space), id, { own: true })
    if (!written.ok) throw new Error(written.error)
  }

  async launchedIn(title: string, space: string): Promise<void> {
    const host = await this.host()
    const id = this.conversation(title)
    const written = this.fixture.assign(this.project, this.place(space), id, { own: false })
    if (!written.ok) throw new Error(written.error)
    const token = this.fixture.token(this.project, id)
    if (!token) throw new Error('no key was given')
    host.host.issued.set(token, { module: this.fixture.module, project: this.project })
    this.keys.set(title, token)
  }

  async sendsWithKeyOf(title: string, other: string): Promise<void> {
    const host = await this.host()
    this.said = await this.keys.send(host, title, other)
  }

  sentAs(): string | null {
    return this.keys.sentAs(this.bench)
  }

  repository(worktree: string): void {
    this.worktrees.set(worktree, this.fixture.guardRepository(this.project, this.dir('worktrees'), worktree))
  }

  startedIn(title: string, space: string): void {
    const id = this.conversation(title)
    const written = this.fixture.assign(this.project, this.place(space), id, { own: true })
    if (!written.ok) throw new Error(written.error)
    const token = this.fixture.token(this.project, id)
    if (!token) throw new Error('no token was given')
    this.keys.set(title, token)
  }

  protected fileIn(where: string, file: string): string {
    if (where === 'the main checkout') return this.fixture.join(this.project, file)
    if (where === 'outside any checkout') return this.fixture.join(this.dir('scratch'), file)
    const worktree = this.worktrees.get(where.replace(/^the worktree /, '').replace(/^"|"$/g, ''))
    if (!worktree) throw new Error(`no ${where} here`)
    return this.fixture.join(worktree, file)
  }
}

export function securityProgram<Program, Active>(program: Program, file: string, running: Active[]) {
  return {
    ...program,
    find: () => ({ file, looked: ['/fake/bin'], usual: [] }),
    supports: async () => ({ ok: true as const, missing: null, tells: false, lists: true, names: false, configures: false, plugins: false }),
    active: async () => ({ known: true as const, active: running }),
  }
}

/** Programs that write a private JSON file with bearer credentials. */
export abstract class PrivateDoorsWorld extends SecurityFixtureWorld {
  doorsFile: string | null = null
  constructor(fixture: SecurityFixture, private readonly config: {
    readFileSync(path: string, encoding: 'utf8'): string
    statSync(path: string): { mode: number }
  }) { super(fixture) }

  doorsCarryKey(): void {
    const written = JSON.parse(this.config.readFileSync(this.doorsFile!, 'utf8')) as { mcpServers: Record<string, { headers?: Record<string, string> }> }
    const servers = Object.entries(written.mcpServers)
    if (!servers.length) throw new Error('the doors file names no door')
    for (const [name, server] of servers) {
      if (server.headers?.Authorization !== `Bearer ${this.secret}`) throw new Error(`the door ${name} does not carry the launch key: ${JSON.stringify(server.headers ?? null)}`)
    }
  }

  doorsOnlyThePersons(): void {
    const file = this.config.statSync(this.doorsFile!).mode & 0o777
    const folder = this.config.statSync(this.fixture.join(this.doorsFile!, '..')).mode & 0o777
    if (file !== 0o600 || folder !== 0o700) throw new Error(`the doors file is ${file.toString(8)} in a folder ${folder.toString(8)}, not 600 in 700`)
  }
}

/** The host offers one HTTP door with a fresh test ticket, separate from the launch key. */
export function sessionDoor(module: string, name: string, url: (origin: string, module: string, ticket: string) => string) {
  return { module, name, url: url('http://127.0.0.1:4170', module, 't'.repeat(22)), transport: 'http' as const }
}
