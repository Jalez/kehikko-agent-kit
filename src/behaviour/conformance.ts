import { runFeatures, type GherkinWorld, type Runner, type StepDefinition } from './gherkin.js'
import type { AgentConformanceOptions, AgentTasksConformance, AgentFolderConformance, AgentPrepareConformance, FakeHost } from 'kehikot-module-protocol/testing'
import type { DeliverySession } from 'kehikot-module-protocol/serve'

type Environment = Record<string, string | undefined>
interface RepositoryTools {
  join(...paths: string[]): string
  realpathSync(path: string): string
  rmSync(path: string, options: { recursive: true; force: true }): void
  run(command: string[], options: { cwd: string; env: Environment }): { exitCode: number; stderr: { toString(): string } }
  env: Environment
}

export function repositoryFixtures({ join, realpathSync, rmSync, run, env }: RepositoryTools) {
  /** git in the test project only: no config of the person's, a test's own name. */
  const GIT_ENV = { ...env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid' }
  function git(cwd: string, ...args: string[]): void {
    const done = run(['git', ...args], { cwd, env: GIT_ENV })
    if (done.exitCode !== 0) throw new Error(`git ${args.join(' ')}: ${done.stderr.toString()}`)
  }

  function conformanceRepository(dir: () => string) {
    const project = dir()
    /* A repository, for the worktrees a task is sent to (protocol 2.117.0). */
    git(project, 'init', '-q', '-b', 'main')
    git(project, 'commit', '-q', '--allow-empty', '-m', 'start')
    let worktrees = 0
    return {
      project,
      worktree: async (where: 'inside' | 'beside') => {
        worktrees += 1
        const branch = `space-${worktrees}`
        const folder = where === 'inside' ? join(project, `wt-${worktrees}`) : join(dir(), `wt-${worktrees}`)
        git(project, 'worktree', 'add', '-q', '-b', branch, folder)
        const real = realpathSync(folder)
        /* Asked more than once (and after the folder is put back empty): its files go, and git forgets it. */
        const remove = () => {
          rmSync(real, { recursive: true, force: true })
          git(project, 'worktree', 'prune')
        }
        return { folder: real, branch, remove }
      }
    }
  }

  function guardRepository(project: string, parent: string, branch: string) {
    git(project, 'init', '-q', '-b', 'main')
    git(project, 'commit', '-q', '--allow-empty', '-m', 'start')
    const folder = join(parent, branch)
    git(project, 'worktree', 'add', '-q', '-b', branch, folder)
    return realpathSync(folder)
  }

  return { conformanceRepository, guardRepository }
}

/** A discovered interactive session that was launched outside the host. */
export function outsideProgram(project: string, session: string, file: string) {
  const running = [{ session, kind: 'interactive' as const, called: 'interactive' as const, handle: null, pid: 4242, cwd: project, startedAt: 1, name: '' }]
  return {
    find: () => ({ file, looked: ['/fake/bin'], usual: [] }),
    supports: async () => ({ ok: true as const, missing: null, tells: false, lists: true, names: false, configures: false, plugins: false }),
    active: async () => ({ known: true as const, active: running }),
  }
}

export function standInProgram(
  tools: {
    runtime?: string
    env: Environment
    delimiter: string
    join(...paths: string[]): string
    chmodSync(path: string, mode: number): void
    copyFileSync(from: string, to: string): void
  },
  source: string, bin: string, executable: string, RUNS: string, WHERE: string,
  behaviour: { bootMs: number; fails?: boolean }, end: () => void,
): () => void {
  const { env, delimiter, join, chmodSync, copyFileSync } = tools
  for (const name of [executable, executable + '.ts']) {
    copyFileSync(join(source, name), join(bin, name))
    chmodSync(join(bin, name), 0o755)
  }
  if (tools.runtime) copyFileSync(tools.runtime, join(bin, 'runtime.js'))
  const had = { PATH: env.PATH, STANDIN_BOOT_MS: env.STANDIN_BOOT_MS, STANDIN_BOOT_FAILS: env.STANDIN_BOOT_FAILS, STANDIN_RUNS: env.STANDIN_RUNS, STANDIN_WHERE: env.STANDIN_WHERE }
  env.PATH = `${bin}${delimiter}${env.PATH ?? ''}`
  env.STANDIN_RUNS = RUNS
  env.STANDIN_WHERE = WHERE
  env.STANDIN_BOOT_MS = String(behaviour.bootMs)
  if (behaviour.fails) env.STANDIN_BOOT_FAILS = '1'
  else delete env.STANDIN_BOOT_FAILS
  return () => {
    for (const [name, value] of Object.entries(had)) {
      if (value === undefined) delete env[name]
      else env[name] = value
    }
    end()
  }
}

export const writingPlace = { epic: 'thesis', parts: [], kehikko: { key: 'k1a2b3c4' }, kehikkoName: 'writing' }

/** Use the real placement record and delivery loop. The host should hear only the initial lookup. */
export function conformanceSessions(options: {
  project: string
  module: string
  launched: string
  assign(project: string, place: typeof writingPlace, session: string, options: { own: false }): { ok: true } | { ok: false; error: string }
  token(session: string): string
  delivery(sessions: () => DeliverySession[]): { look(): Promise<unknown>; start(): void; stop(): void }
  pause?(): () => void
}) {
  const { project, module } = options
  function issue(host: FakeHost, id: string, epic: string) {
    const placed = options.assign(project, { ...writingPlace, epic }, id, { own: false })
    if (!placed.ok) throw new Error(placed.error)
    const token = options.token(id)
    host.issued.set(token, { module, project })
    return token
  }
  return {
    launched: async (host: FakeHost) => ({ token: issue(host, options.launched, 'launched') }),
    idle: async (host: FakeHost) => {
      const resume = options.pause?.()
      try {
        const id = '66666666-6666-4666-8666-666666666666'
        const token = issue(host, id, 'idle')
        const delivery = options.delivery(() => [{ key: id, token, own: true, state: 'idle', wake: true, act: false }])
        await delivery.look()
        delivery.start()
        return () => {
          delivery.stop()
          resume?.()
        }
      } catch (error) {
        resume?.()
        throw error
      }
    },
  }
}

/** Show a real page in the project and expose the placement callbacks the external session will use. */
export function shownProject<Program, Showing>(
  project: string, program: Program, key: string, runs: {
    feeds(page: string): unknown
    show(page: string, shown: { projectPath: string; key: string; place: typeof writingPlace; onScreen: true }): unknown
    showingIn(path: string): Showing
    told(path: string, assigned?: { key: string; session: string }): void
  },
) {
  runs.feeds('page-conformance')
  runs.show('page-conformance', { projectPath: project, key, place: writingPlace, onScreen: true })
  return {
    program,
    showingIn: (path: string) => runs.showingIn(path),
    knownProjects: () => [project],
    hostHas: async (folder: string) => folder === project,
    told: (path: string, assigned?: { key: string; session: string }) => runs.told(path, assigned),
  }
}

interface FixtureServer {
  listen(port: number, hostname: string, ready: () => void): unknown
  address(): { port: number } | string | null
  close(): unknown
}

export function hookServer(
  before: (start: () => Promise<void>) => unknown, after: (stop: () => void) => unknown,
  create: () => FixtureServer, runs: () => { port: () => number | null },
) {
  let server: FixtureServer
  before(async () => {
    server = create()
    await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('No loopback port for the hook server')
    runs().port = () => address.port
  })
  after(() => {
    runs().port = () => null
    server.close()
  })
}

export function taskDoor(path: string, dispatch: (request: Request, url: URL) => Promise<Response | null | undefined> | Response | null | undefined) {
  return async (body: unknown, headers: Record<string, string>) => {
    const url = new URL(`http://127.0.0.1:1${path}`)
    const said = await dispatch(new Request(url, { method: 'POST', headers, body: JSON.stringify(body) }), url)
    if (!said) return { status: 404, body: null }
    return { status: said.status, body: await said.json().catch(() => null) }
  }
}

/** The task checks must inspect both the initial process and the resumed one. */
export function conformanceOptions(
  options: Parameters<typeof conformanceSessions>[0] & {
    manifest: AgentConformanceOptions['manifest']
    answer(method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null, ticket: null): ReturnType<AgentConformanceOptions['door']>
    outside: string
    adopt(): Promise<string>
    start: AgentTasksConformance['start']
    program: AgentTasksConformance['program']
    held: AgentPrepareConformance['held']
    resume: AgentPrepareConformance['resume']
    worktree: AgentFolderConformance['worktree']
    ran: AgentFolderConformance['ran']
    reportWithinMs?: number
  },
): AgentConformanceOptions {
  const { manifest, project, answer, outside, start, program, held, resume, worktree, ran } = options
  return {
    manifest, project,
    door: (method, path, query, body) => answer(method, path, query, body, null),
    adopt: async () => ({ said: await options.adopt(), conversation: outside }),
    ...conformanceSessions(options),
    tasks: {
      start, program,
      prepare: { held, resume },
      folder: { worktree, ran, resume },
    },
    ...(options.reportWithinMs === undefined ? {} : { reportWithinMs: options.reportWithinMs }),
  }
}

/** Remember the last running session even if a subsequent resume is refused. */
export function resumeSession<Live extends {
  find(id: string): { ended: unknown; id: string; projectPath: string; at?: unknown; place?: unknown; settled?: string | null } | null | undefined
  end(id: string): unknown
}>(runs: () => Live, sleep: (ms: number) => Promise<unknown>, ready?: (live: Live, project: string, id: string) => Promise<void>): AgentPrepareConformance['resume'] {
  const last = new Map<string, NonNullable<ReturnType<Live['find']>>>()
  return async conversation => {
    const live = runs()
    const found = live.find(conversation)
    if (found && !found.ended) last.set(conversation, found as NonNullable<ReturnType<Live['find']>>)
    const run = last.get(conversation)
    if (!run) return { ok: false, why: 'This module runs no such conversation.' }
    const { projectPath } = run
    const place = run.at ?? run.place ?? { epic: null, parts: [], kehikko: null }
    const id = run.settled ?? conversation
    await ready?.(live, projectPath, id)
    live.end(run.id)
    await sleep(500)
    const again = await (live as unknown as { start(path: string, id: string, asked: unknown): Promise<{ code?: number; why?: string }> }).start(projectPath, id, {
      what: 'session', projectPath, place, session: id, unwatched: true, cols: 80, rows: 24,
    })
    return 'code' in again ? { ok: false, why: again.why ?? 'it would not resume' } : { ok: true }
  }
}

export function hookRequest(answer:
  (method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null, ticket: string) => Promise<{ status: number } | null>) {
  return (request: { url?: string; method?: string; headers: Record<string, unknown>; resume(): unknown },
    response: { writeHead(status: number): { end(): unknown } }) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1')
    request.resume()
    void answer(request.method ?? 'GET', url.pathname, url.searchParams, null, String(request.headers['x-module-ticket'] ?? '')).then(reply => response.writeHead(reply?.status ?? 404).end())
  }
}

/** All feature files share one binding check. The protocol suite has its own hooks and timeout. */
export function moduleFeatures<W extends GherkinWorld, C extends GherkinWorld>(
  runner: Runner, files: string[], read: (name: string) => string, steps: StepDefinition<W>[],
  worlds: { main: new () => W; program: new () => W; security: new () => W },
  protocol: { hooks(): void; feature(): { file: string; text: string }; steps: readonly StepDefinition<C>[]; world: (scenario: string) => Promise<C> },
) {
  const features = files.filter(name => name.endsWith('.feature')).sort().map(name => ({ file: `behaviour/${name}`, text: read(name) }))
  const known = Array.from(read('../docs/use-cases.md').matchAll(/^## (UC-[A-Z0-9-]+) /gm), match => match[1]!)
  runFeatures<W>({
    features, steps, useCases: { known, uncovered: [] }, runner, world: async () => new worlds.main(),
    worlds: { program: async () => new worlds.program(), security: async () => new worlds.security() },
  })
  runner.describe('the agent-module conformance', () => {
    protocol.hooks()
    runFeatures({ features: [protocol.feature()], steps: protocol.steps, world: protocol.world, runner, timeout: 180_000 })
  })
}

type ModuleOptions = Parameters<typeof conformanceOptions>[0]

/** Capture the stand-in's actual command lines and working directories. Each provider evaluates its own read-only flags. */
export function conformanceFixture<Ran>(tools: Parameters<typeof standInProgram>[0] & {
  prefix: string
  source: string
  executable: string
  tmpdir(): string
  realpathSync(path: string): string
  mkdtempSync(path: string): string
  existsSync(path: string): boolean
  readFileSync(path: string, encoding: 'utf8'): string
  rmSync(path: string, options: { recursive: true; force: true }): void
  live(): { sessions(): Iterable<{ id: string }>; end(id: string): unknown }
}) {
  const { join, tmpdir, realpathSync, mkdtempSync, existsSync, readFileSync, live } = tools
  const made: string[] = []
  const dir = () => {
    const one = realpathSync(mkdtempSync(join(tmpdir(), tools.prefix)))
    made.push(one)
    return one
  }
  const commands = join(dir(), 'runs')
  const locations = join(dir(), 'where')
  function lines<T>(file: string): T[] {
    return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line) as T) : []
  }
  return {
    cleanup() { for (const one of made) tools.rmSync(one, { recursive: true, force: true }) },
    options(input: Pick<ModuleOptions, 'answer' | 'manifest' | 'assign' | 'module' | 'start' | 'resume' | 'reportWithinMs'> & {
      sessions?: { outside: string; launched: string }
      repository(dir: () => string): Pick<ModuleOptions, 'project' | 'worktree'>
      heldToReading(command: Ran): boolean
      bind(project: string, outside: string): Pick<ModuleOptions, 'adopt' | 'token' | 'delivery'>
    }) {
      const { project, worktree } = input.repository(dir)
      const { outside, launched } = input.sessions ?? {
        outside: '44444444-4444-4444-8444-444444444444', launched: '55555555-5555-4555-8555-555555555555',
      }
      return conformanceOptions({
        ...input, project, worktree, outside, launched, ...input.bind(project, outside),
        ran: () => lines<{ cwd: string; ceiling: string | null }>(locations),
        held: () => lines<Ran>(commands).map(input.heldToReading),
        program: async behaviour => standInProgram(tools, tools.source, dir(), tools.executable, commands, locations, behaviour,
          () => { for (const run of live().sessions()) live().end(run.id) }),
      })
    },
  }
}

/** Let the host adopt an external conversation and deliver to the same visible run registry. */
export function moduleFixture<Program, Showing, Runs extends Parameters<typeof shownProject<Program, Showing>>[3], Screen>(
  options: {
    program: Program
    executable: string
    folders: Omit<import('./scenario.js').Folders, 'prefix'> & { name: string }
    git: Pick<RepositoryTools, 'run' | 'env'>
    files: {
      chmodSync(path: string, mode: number): void
      readFileSync(path: string, encoding: 'utf8'): string
      writeFileSync(path: string, text: string): void
      mkdirSync(path: string, options: { recursive: true }): unknown
      existsSync(path: string): boolean
    }
    Runs: new (options: { program: Program; screen: Screen; spawn(): never; every: null; watchEvery: null }) => Runs
    screen: Screen
    manifest: ModuleOptions['manifest']
    module: string
    assign: ModuleOptions['assign']
    answer: ModuleOptions['answer']
    placeKey(place: typeof writingPlace): string
    here(id: string, text: string, needs: ReturnType<typeof shownProject<Program, Showing>>): Promise<string>
    freshToken(): string
    tokenFor(project: string, id: string, fresh: () => string): string | null
    deliveryOf(runs: Runs, log: (line: string) => void, sessions: Parameters<ModuleOptions['delivery']>[0]): ReturnType<ModuleOptions['delivery']>
  },
) {
  const { manifest, module, assign, answer, placeKey, tokenFor, freshToken, deliveryOf } = options
  const token = (project: string, id: string) => tokenFor(project, id, freshToken)
  function bind(project: string, outside: string) {
    const program = { ...options.program, ...outsideProgram(project, outside, options.executable) }
    const runs = new options.Runs({ program, screen: options.screen, spawn: () => { throw new Error('nothing is started here') }, every: null, watchEvery: null })
    const needs = shownProject<Program, Showing>(project, program, options.placeKey(writingPlace), runs)
    return {
      adopt: () => options.here(outside, '', needs),
      token: (id: string) => token(project, id)!,
      delivery: (sessions: Parameters<ModuleOptions['delivery']>[0]) => deliveryOf(runs, () => {}, sessions),
    }
  }
  const { conformanceRepository, guardRepository } = repositoryFixtures({ ...options.folders, ...options.git })
  return {
    conformance: { manifest, module, assign, answer, bind, repository: conformanceRepository },
    security: { placeKey, token, guardRepository },
    folders(kind: 'behaviour' | 'security') {
      return { ...options.folders, prefix: 'kehikko-' + options.folders.name + '-' + kind + '-' }
    },
    terminal: {
      folders: { ...options.folders, prefix: 'kehikko-' + options.folders.name + '-behaviour-' },
      files: { ...options.files, moduleFolder: options.folders.name },
      program: options.program, here: options.here,
      create: (setup: { program: Program; spawn(): never; every: null; watchEvery: null }) => new options.Runs({ ...setup, screen: options.screen }),
    },
  }
}
