import { expect, test } from 'bun:test'
import { foregroundLaunch, openedTurn, sessionDoors, launchFolder, RunLifecycle, SessionLaunches } from '../src/run/lifecycle.ts'
import type { Pty, Screen, Viewer } from '../src/run/pty.ts'

test('a second process requires consent on each resume and cannot replace the recorded folder', async () => {
  const active = { kind: 'interactive' as const, called: 'tool', pid: 7, cwd: '/old', startedAt: 1, name: 'tool' }
  const checks: string[] = []
  const port = {
    name: 'tool', closed: { elsewhere: 1, refused: 2 },
    running: async () => ({ known: true as const }), others: () => ({ open: active }),
    folderFor: () => '/old', log() {},
    checkFolder: () => (folder: string) => {
      checks.push(folder)
      return { ok: false as const, why: 'gone' }
    },
  }
  const resume = (copy: boolean) => launchFolder('/project', 'one', 'tool', { copy, folder: '/new' }, port)
  expect(await resume(false)).toMatchObject({ code: 1, elsewhere: { pid: 7 } })
  expect(await resume(true)).toMatchObject({ code: 2 })
  expect(await resume(false)).toMatchObject({ code: 1 })
  expect(checks).toEqual(['/old'])
})

function terminal() {
  const events: string[] = []
  let data!: (chunk: string) => void
  let exit!: (event: { exitCode: number }) => void
  const pty: Pty = {
    pid: 0, write() {}, resize() {}, kill() {},
    onData(fn) { data = fn }, onExit(fn) { exit = fn },
  }
  const screen: Screen = {
    write(chunk) { events.push(chunk) }, resize() {}, serialize: () => '', dispose() { events.push('disposed') },
  }
  const viewer: Viewer = {
    say() {}, output(chunk) { events.push('out ' + chunk) }, close(code, why) { events.push(code + ' ' + why) },
  }
  const lifecycle = new RunLifecycle({
    now: () => 10_000, runs: new Map(), log() {},
    closed: { installed: 1, notInstalled: 2, failed: 3, moved: 4, rested: 5, ended: 6 },
    program: () => ({
      find: () => ({ file: null }), supports: async () => ({ ok: false }), install: () => ({ line: 'setup' }),
      explain: (output, code, line) => [line, code, output.length].join(' '),
    }),
    home: () => '/home', environment: () => ({}), screen: () => screen,
    spawn: () => { events.push('spawn'); return pty },
    create: initial => initial, attach(run, v) { run.viewers.add(v) },
    async settle() { events.push('settle') }, async track() {},
    cleanup() { events.push('cleanup') }, forget() { events.push('forget') }, tell() {},
    release() { events.push('release') }, background: async () => true,
  }, 4)
  return { lifecycle, viewer, events, pty, screen, data: (chunk: string) => data(chunk), exit: () => exit({ exitCode: 8 }) }
}

test('installer reuses a running terminal and retains only the diagnostic tail', async () => {
  const { lifecycle, viewer, events, data, exit } = terminal()
  const install = () => lifecycle.install({ cols: 80, rows: 24 }, viewer)
  const first = await install()
  expect(await install()).toBe(first)
  data('a'.repeat(17000))
  exit()
  await Promise.resolve()
  expect(events.filter(e => e === 'spawn')).toHaveLength(1)
  expect(events.slice(-3)).toEqual(['cleanup', '2 setup 8 16000', 'disposed'])
})

test('output reaches joining viewers and an unsettled start releases only after final settlement', async () => {
  const { lifecycle, viewer, pty, screen, events, data, exit } = terminal()
  const run = { ...lifecycle.session(pty, screen), id: 'one', joined: null, settled: null }
  const pending: string[] = []
  run.joining.set(viewer, pending)
  lifecycle.follow(run)
  data('a')
  data('b')
  expect(pending).toEqual(['a', 'b'])
  exit()
  await Promise.resolve()
  await Promise.resolve()
  expect(events).toEqual(['a', 'settle', 'b', 'cleanup', 'forget', 'settle', 'release', '6 the session ended (8)', 'disposed'])
  expect(run.joining.size).toBe(0)
})

test('closing a joined view checks background activity without releasing the session', async () => {
  const { lifecycle, viewer, pty, screen, events, exit } = terminal()
  const run = { ...lifecycle.session(pty, screen), id: 'one', joined: {}, settled: 'one' }
  run.viewers.add(viewer)
  lifecycle.follow(run)
  exit()
  await Promise.resolve()
  expect(events).toEqual(['cleanup', 'forget', '6 this view closed; the session is still running in the background', 'disposed'])
})

test('concurrent starts share one reservation and relinquish it on a thrown launch', async () => {
  const starts = new SessionLaunches()
  const record = { sessions: {}, places: {} }
  let count = 0
  const start = () => starts.start('/project', 'place', 'handle', null, false, async token => {
    count++
    expect(token).toBe('reserved')
    throw new Error('spawn failed')
  }, {
    runs: new Map(), refused: 1, freshToken: () => 'reserved',
    read: () => ({ ok: true, value: record }),
    change(_, edit) { edit(record); return { ok: true } },
  })
  const results = await Promise.allSettled([start(), start()])
  expect(results.map(result => result.status)).toEqual(['rejected', 'rejected'])
  expect(count).toBe(1)
  expect(record).toMatchObject({ starting: {} })
})

test('doors issue the reservation once for a fresh launch, never on a resume or a disabled launch', async () => {
  const events: string[] = []
  const open = (id: string | null, enabled = true) => sessionDoors(enabled, '/p', 'p', id, 'reserved', {
    tokenFor: (_, id) => id === 'known' ? 'recorded' : null,
    freshToken: () => 'fresh',
    issue: token => events.push('issue ' + token),
    kehikko: () => null,
    host: () => null,
    hostPlace: async ({ token }) => { events.push('place ' + token); return null },
    hostDoors: async () => null,
    withOwnDoor: () => null,
    options: {}, log() {},
  })
  expect((await open(null, false)).token).toBeNull()
  expect((await open(null)).token).toBe('reserved')
  expect((await open('known')).token).toBe('recorded')
  expect((await open('unknown')).token).toBe('fresh')
  expect(events).toEqual(['issue reserved', 'place reserved', 'issue recorded', 'place recorded', 'issue fresh', 'place fresh'])
})

test('repair refusal stops launch before process checks and unsupported read-only resumes fail closed', async () => {
  const events: string[] = []
  const open = (repair: boolean | null, settled: string | null = 'new', exact = false) => foregroundLaunch('/p', 'old', { session: 'old', exact }, {
    program: {
      name: 'tool', find: () => ({ file: 'bin' }),
      settled: async () => { events.push('settled'); return settled },
      supports: async () => ({ reads: false }),
    },
    runs: {
      recovered: async () => { events.push('recover') },
      running: async () => { events.push('running'); return { known: true as const } },
      others: () => ({ open: null }), folderFor: () => null,
    },
    closed: { missing: 1, refused: 2, elsewhere: 3, failed: 4 },
    checkFolder: () => () => ({ ok: false, why: 'gone' }),
    log() {}, repair: repair === null ? undefined : id => {
      events.push('repair ' + id)
      return repair ? undefined : { code: 2, why: 'conflict' }
    },
    readsOnly: () => false, readOnlyIds: new Set(['new']), missingMode: 'no sandbox',
  })
  expect(await open(null)).toMatchObject({ code: 2 })
  expect(events.splice(0)).toEqual(['recover', 'settled'])
  expect(await open(true, null)).toMatchObject({ code: 2 })
  expect(events.splice(0)).toEqual(['recover', 'settled'])
  expect(await open(true, 'new', true)).toMatchObject({ code: 2 })
  expect(events.splice(0)).toEqual(['recover', 'settled'])
  expect(await open(false)).toEqual({ code: 2, why: 'conflict' })
  expect(events).toEqual(['recover', 'settled', 'repair new'])
  expect(await open(true)).toMatchObject({ code: 4 })
  expect(events.at(-1)).toBe('running')
})

test('opening consumes only turns and records delivery only when the provider can prompt', () => {
  for (const canSend of [false, true]) {
    const entry: { resumeLine?: true; resumed?: { at: string; told: boolean }; cutOff: { through: number; open: { kind: string }[] } } = { resumeLine: true, cutOff: { through: 1, open: [{ kind: 'turn' }, { kind: 'task' }] } }
    const line = openedTurn('/p', 'id', () => ({ ok: true, value: { sessions: { id: entry } } }),
      (_, __, edit) => edit(entry), () => 0, () => canSend ? 'resume' : undefined)
    expect(line).toBe(canSend ? 'resume' : undefined)
    expect(entry).toEqual({
      cutOff: { through: 1, open: [{ kind: 'task' }] },
      ...(canSend ? { resumed: { at: new Date(0).toISOString(), told: true } } : {}),
    })
  }
})

test('failed terminal setup unwinds a reservation once and cannot spawn', async () => {
  const { lifecycle, events } = terminal()
  const result = await lifecycle.spawnSession('tool', [], { cols: 80, rows: 24 }, {
    cwd: '/p', projectPath: '/p', name: 'Tool',
    environment() { throw new Error('environment unavailable') },
    rollback() { events.push('release', 'cleanup') },
  })
  expect(result).toEqual({ code: 3, why: 'Tool could not be started on this machine.' })
  expect(events).toEqual(['release', 'cleanup'])
})

test('resume a task from its recorded space beside the personal attachment', async () => {
  const starts = new SessionLaunches()
  const record = {
    sessions: { task: { task: true as const, home: 'space' }, personal: { home: 'space' } },
    places: { space: { epic: null, parts: [], kehikko: null, own: 'personal', current: 'personal', sessions: ['personal', 'task'] } },
  }
  const before = structuredClone(record)
  let launched = 0
  const open = (id: string) => starts.start('/project', 'space', id, id, false, async () => {
    launched++
    return { code: 2, why: 'synthetic launch' }
  }, {
    runs: new Map(), refused: 1, freshToken() { throw Error('resume reserved a new session') },
    read: () => ({ ok: true, value: record }),
    change() { throw Error('resume changed attachments') },
  })
  expect(await open('task')).toEqual({ code: 2, why: 'synthetic launch' })
  record.sessions.task.home = 'elsewhere'
  expect(await open('task')).toMatchObject({ code: 1 })
  record.sessions.task.home = 'space'
  expect(launched).toBe(1)
  expect(record).toEqual(before)
})
