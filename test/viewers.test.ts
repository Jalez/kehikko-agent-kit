import { describe, expect, test } from 'bun:test'

import type { Prompt } from '../src/page/input.ts'
import type { CorePort } from '../src/run/core.ts'
import type { Pty, Screen, Viewer } from '../src/run/pty.ts'
import type { ActivityRow } from '../src/run/rows.ts'
import { SHOWING_PAGES, Viewers, type ShownPlace, type ViewedRun, type ViewersFollower, type ViewersPort } from '../src/run/viewers.ts'
import type { Edit, Stated, State, Unviewed, WatchPlace, WatchRecord, WatchSession } from '../src/run/watch.ts'

/*
 * The viewers of the Runs core, moved from each agent module's `Runs` with the cases its tests held: a viewer put
 * on a run and taken off, an untouched run let go, what a person types, the notices held for a page, putting away
 * what is done. Driven here through a fake port: a record in memory, a clock and a schedule that run only when told.
 */

const MINUTE = 60_000
const flush = () => new Promise((done) => setTimeout(done, 0))
const A = 'aaaaaaaa-0000-4000-8000-000000000001'
const DIR = '/p/one'

interface Notice {
  session: string
  state: 'needs-you' | 'finished'
  asks?: string
}
interface Follower extends ViewersFollower<Notice> {
  said: Stated[]
  told: Notice[]
  rows: ActivityRow[][]
}
interface Run extends ViewedRun {
  briefed?: boolean
  refused?: boolean
}
interface Shown extends ShownPlace {
  name: string
}
type Record_ = WatchRecord & { places: Record<string, WatchPlace>; sessions: Record<string, WatchSession> }

function pty() {
  const written: string[] = []
  const sized: [number, number][] = []
  let killed = 0
  const one: Pty = {
    pid: 0,
    write: (data) => void written.push(data),
    resize: (cols, rows) => void sized.push([cols, rows]),
    kill: () => void (killed += 1),
    onData: () => {},
    onExit: () => {},
  }
  return { one, written, sized, killed: () => killed }
}

function screen(text = 'SCREEN'): Screen {
  return { write: (_data, done) => done?.(), resize: () => {}, serialize: () => text, dispose: () => {} }
}

function viewer() {
  const said: Record<string, unknown>[] = []
  const output: string[] = []
  const one: Viewer = { output: (data) => void output.push(data), say: (message) => void said.push(message), close: () => {} }
  return { one, said, output }
}

function follower(project: string | null = DIR, notices = true): Follower {
  const said: Stated[] = []
  const told: Notice[] = []
  const rows: ActivityRow[][] = []
  return { notices, project, said, told, rows, state: (one) => void said.push(one), notice: (one) => void told.push(one), activity: (one) => void rows.push(one) }
}

function run(over: Partial<Run> = {}): Run & { tty: ReturnType<typeof pty> } {
  const tty = pty()
  return {
    what: 'session',
    id: A,
    settled: null,
    projectPath: DIR,
    projectId: null,
    cwd: DIR,
    label: '',
    ended: false,
    rested: false,
    touched: false,
    state: null,
    stateSince: 0,
    seen: false,
    stirredAt: 0,
    printedAt: 0,
    attendedAt: 0,
    typedAt: 0,
    background: 0,
    idle: null,
    joined: null,
    copyOf: null,
    unchecked: null,
    found: [],
    decision: null,
    prompt: { chars: 0, sentAt: 0 } as Prompt,
    pty: tty.one,
    screen: screen(),
    viewers: new Set(),
    joining: new Map(),
    looking: new Set(),
    tty,
    ...over,
  }
}

function module(options: { answersWithoutEnter?: boolean; heldWait?: number; extra?: Partial<ViewersPort<Run, Record_, Notice>> } = {}) {
  const clock = { at: 10 * MINUTE }
  const record: Record_ = { places: {}, sessions: {} }
  const logged: string[] = []
  const scheduled: { run: () => void; ms: number; cancelled: boolean }[] = []
  const became: [Run, State | null][] = []
  const runs: Run[] = []
  const recounted: string[] = []
  const resumed: Run[] = []
  let changed = 0
  const port: ViewersPort<Run, Record_, Notice> = {
    grace: MINUTE,
    quiet: 30 * MINUTE,
    stale: 2 * MINUTE,
    heldWait: options.heldWait ?? 0,
    escapedEnter: () => false,
    answersWithoutEnter: options.answersWithoutEnter ?? true,
    now: () => clock.at,
    log: (line) => void logged.push(line),
    schedule: (one, ms) => {
      const due = { run: one, ms, cancelled: false }
      scheduled.push(due)
      return () => {
        due.cancelled = true
      }
    },
    runs: () => runs,
    find: (id) => runs.find((one) => one.id === id || one.settled === id) ?? null,
    changed: () => void (changed += 1),
    become: (one, state) => {
      became.push([one, state])
      one.state = state
    },
    /* A read is the record as it stood then, as a module's parsed file is. */
    read: () => ({ ok: true, value: structuredClone(record) }),
    mark: (_projectPath, id, edit: Edit) => {
      const one = record.sessions[id]
      if (one) edit(one)
      return { ok: true }
    },
    markAll: () => ({ ok: true }),
    isId: (id) => id.length === 36,
    sameProject: (one, root) => one.projectPath === root || one.cwd === root || root === '/p/renamed',
    sessions: () => runs.filter((one) => one.what === 'session'),
    activity: () => [],
    meter: async () => {},
    readiness: () => null,
    settle: async () => {},
    foldersChanged: () => false,
    holds: (one) => Boolean(one.briefed),
    keeps: (one) => Boolean(one.briefed),
    know: () => {},
    kick: () => {},
    keepWatching: () => {},
    recount: (projectPath) => void recounted.push(projectPath),
    toldResumed: (one) => void resumed.push(one),
    root: (projectPath) => ({ ok: true, value: projectPath }),
    sight: (_projectPath, id, _via, _now, label) => {
      record.sessions[id] ??= { label }
      return { ok: true, value: record }
    },
    ...options.extra,
  }
  port satisfies CorePort<Run, Record_>
  const followers = new Set<Follower>()
  const held: Notice[] = []
  const stated = new Map<string, { state: State; since: number }>()
  const showing = new Map<string, Shown>()
  const feeding = new Map<string, number>()
  const projects = new Set<string>()
  const unviewed = new Map<string, Unviewed>()
  const viewers = new Viewers<Run, Record_, Follower, Notice, Shown>(port, { followers, activityIs: new Map(), held, stated, showing, feeding, projects, unviewed })
  return { viewers, clock, record, logged, scheduled, became, runs, recounted, resumed, held, stated, projects, changed: () => changed }
}

describe('a viewer put on a run', () => {
  test('is told what the run is, sent the screen and then what was said since, and sizes the pty', () => {
    const m = module()
    const one = run({ settled: A, label: 'tighten', state: 'finished', stateSince: 5 })
    const cancelled: number[] = []
    one.idle = () => void cancelled.push(1)
    const v = viewer()
    m.viewers.attach(one, v.one, 120, 40, 'resumed')
    expect(cancelled).toEqual([1])
    expect(one.idle).toBeNull()
    expect(v.said[0]).toEqual({ opened: 'resumed', session: A, label: 'tighten', exists: true, state: 'finished', since: 5 })
    expect(v.output).toEqual(['SCREEN'])
    expect(one.viewers.has(v.one)).toBe(true)
    expect(one.tty.sized).toEqual([[120, 40]])
    expect(one.looking.has(v.one)).toBe(true)
    expect(m.resumed).toEqual([one])
  })

  test('behind another view is not somebody looking; looking away last stirs it', () => {
    const m = module()
    const one = run()
    const v = viewer()
    m.viewers.attach(one, v.one, 80, 24, 'new', false)
    expect(one.looking.size).toBe(0)
    m.viewers.look(one, v.one, true)
    m.clock.at += 1_000
    m.viewers.look(one, v.one, false)
    expect(one.stirredAt).toBe(m.clock.at)
    expect(one.attendedAt).toBe(m.clock.at)
  })

  test('a waiting conversation looked at is written as looked once, and its line goes', () => {
    const m = module()
    m.record.sessions[A] = { label: '' }
    const one = run({ settled: A, state: 'needs-you' })
    m.viewers.look(one, viewer().one, true)
    expect(m.record.sessions[A]!.looked).toBe(new Date(m.clock.at).toISOString())
    expect(one.seen).toBe(true)
    expect(m.viewers.lookedAt(DIR, A)).toBe(true)
    expect(m.changed()).toBe(1)
  })
})

describe('an untouched run nobody is watching', () => {
  test('is let go after the grace, on the port’s schedule', async () => {
    const m = module()
    const one = run()
    const v = viewer()
    m.viewers.attach(one, v.one, 80, 24, 'new')
    m.viewers.detach(one, v.one)
    expect(m.scheduled.map((due) => due.ms)).toEqual([MINUTE])
    expect(typeof one.idle).toBe('function')
    m.scheduled[0]!.run()
    await flush()
    expect(one.tty.killed()).toBe(1)
    expect(m.logged).toEqual([`ended ${A}, which nobody had typed into and nobody was looking at`])
  })

  test('a viewer arriving in the grace cancels it; one that holds what it was started with is never let go', () => {
    const m = module()
    const one = run()
    const v = viewer()
    m.viewers.detach(one, v.one)
    m.viewers.attach(one, v.one, 80, 24, 'new')
    expect(m.scheduled[0]!.cancelled).toBe(true)
    const briefed = run({ briefed: true })
    m.viewers.detach(briefed, viewer().one)
    expect(m.scheduled.length).toBe(1)
  })

  test('is let go the module’s way when it has one, with where the program is', async () => {
    const gone: [Run, string | null][] = []
    const m = module({ extra: { whereNow: async () => ({ file: '/bin/program' }), letGo: (one, file) => void gone.push([one, file]) } })
    const one = run()
    m.viewers.detach(one, viewer().one)
    m.scheduled[0]!.run()
    await flush()
    expect(gone).toEqual([[one, '/bin/program']])
    expect(one.tty.killed()).toBe(0)
  })
})

describe('what a person types', () => {
  test('is the answer to a question on screen; a lone Esc is not', () => {
    const m = module()
    const one = run({ state: 'needs-you' })
    m.viewers.type(one, '\x1b')
    expect(m.became).toEqual([])
    m.viewers.type(one, 'y')
    expect(m.became.map(([, state]) => state)).toEqual(['working'])
    expect(one.prompt).toEqual({ chars: 0, sentAt: m.clock.at })
    expect(one.touched).toBe(true)
    expect(one.tty.written).toEqual(['\x1b', 'y'])
  })

  test('sent to the prompt answers the decision it waited on, here and in the record', () => {
    const typed: number[] = []
    const cleared: Run[] = []
    const m = module({ extra: { typed: (_one, at) => void typed.push(at), cleared: (one) => void cleared.push(one) } })
    m.record.sessions[A] = { label: '', decision: { at: 1 } }
    const one = run({ settled: A, state: 'finished', decision: { at: 1, asks: { text: 'Merge it?', choices: ['yes'] } } })
    m.viewers.type(one, 'go\r')
    expect(one.decision).toBeNull()
    expect(m.record.sessions[A]!.decision).toBeUndefined()
    expect(m.recounted).toEqual([DIR])
    expect(typed).toEqual([m.clock.at])
    expect(cleared).toEqual([one])
  })

  test('where a question takes Enter, nothing sent while it needs the person answers a decision', () => {
    const m = module({ answersWithoutEnter: false })
    const one = run({ state: 'needs-you', decision: { at: 1 } })
    m.viewers.type(one, 'y\r')
    expect(m.became.map(([, state]) => state)).toEqual(['working'])
    expect(one.prompt.sent).toBe(true)
    expect(one.decision).toEqual({ at: 1 })
  })

  test('waits while Kehikot types its own line; the emulator’s own replies are not a person', () => {
    const m = module()
    const one = run({ holding: [] })
    m.viewers.type(one, 'x')
    expect(one.holding).toEqual(['x'])
    expect(one.tty.written).toEqual([])
    one.holding = null
    m.viewers.type(one, '\x1b[I')
    expect(one.touched).toBe(false)
    expect(one.tty.written).toEqual(['\x1b[I'])
  })
})

describe('a page following along', () => {
  test('is handed the notices nobody was there for, after the wait, only while still true', () => {
    const m = module({ heldWait: 500 })
    const waiting = run({ settled: A, state: 'needs-you' })
    m.runs.push(waiting)
    m.held.push({ session: A, state: 'needs-you' }, { session: 'gone', state: 'finished' })
    const f = follower()
    m.viewers.subscribe(f)
    expect(f.said).toEqual([{ session: A, state: 'needs-you', since: 0 }])
    expect(f.told).toEqual([])
    expect(m.scheduled.map((due) => due.ms)).toEqual([500])
    m.scheduled[0]!.run()
    expect(f.told).toEqual([{ session: A, state: 'needs-you' }])
    expect(m.held).toEqual([])
  })

  test('a notice the module says is still true is handed though the state moved on', () => {
    const m = module({ extra: { stillTrue: (one, notice) => notice.state === 'needs-you' && Boolean(notice.asks) && Boolean(one.refused) } })
    m.runs.push(run({ settled: A, state: 'working', refused: true }))
    m.held.push({ session: A, state: 'needs-you', asks: 'Allow it?' })
    const f = follower()
    m.viewers.subscribe(f)
    expect(f.told.map((one) => one.asks)).toEqual(['Allow it?'])
  })

  test('a framed page’s place is kept only while its feed is open, the latest first, one per place', () => {
    const m = module()
    const place = { projectPath: DIR, key: 'k', onScreen: true, name: 'methods' }
    expect(m.viewers.show('page-1', place)).toBe(false)
    const close = m.viewers.feeds('page-1')
    const again = m.viewers.feeds('page-1')
    expect(m.viewers.show('page-1', place)).toBe(true)
    m.viewers.feeds('page-2')
    m.clock.at += 1
    m.viewers.show('page-2', { ...place, name: 'later' })
    expect(m.viewers.showingIn(DIR).map((one) => one.name)).toEqual(['later'])
    close()
    close()
    expect(m.viewers.showingIn(DIR).length).toBe(1)
    again()
    m.viewers.unshow('page-2')
    expect(m.viewers.showingIn(DIR)).toEqual([])
    expect(SHOWING_PAGES).toBe(32)
  })

  test('a conversation reported started is listed once, and the project’s pages read again', () => {
    const m = module()
    const f = follower()
    const read: string[] = []
    f.sessions = (project) => void read.push(project)
    m.viewers.subscribe(f)
    expect(m.viewers.sighted(DIR, A, 'hook', 'from a terminal')).toBe(true)
    expect(m.viewers.sighted(DIR, A, 'hook', 'from a terminal')).toBe(false)
    expect(m.viewers.sighted(DIR, 'short', 'agents')).toBe(false)
    expect(read).toEqual([DIR])
    expect(m.projects.has(DIR)).toBe(true)
  })
})

describe('a state’s since', () => {
  test('is kept while the state stays, read from the record after a restart, and written', () => {
    const m = module()
    m.record.sessions[A] = { label: '', stated: { state: 'finished', since: 7 } }
    expect(m.viewers.entered(DIR, A, 'finished')).toBe(7)
    m.clock.at += 1
    expect(m.viewers.entered(DIR, A, 'working')).toBe(m.clock.at)
    expect(m.record.sessions[A]!.stated).toEqual({ state: 'working', since: m.clock.at })
    expect(m.viewers.entered(DIR, null, 'working')).toBe(m.clock.at)
  })
})

describe('a run whose project moved', () => {
  test('follows it there and tells its viewers the program is still in the old folder', () => {
    const m = module()
    const one = run()
    const v = viewer()
    one.viewers.add(v.one)
    expect(m.viewers.claim(one, '/p/renamed', 'id-1')).toBe(true)
    expect(one.projectPath).toBe('/p/renamed')
    expect(one.projectId).toBe('id-1')
    expect(v.said).toEqual([{ session: A, moved: '/p/renamed', cwd: DIR }])
    expect(m.viewers.claim(run({ what: 'install' }), DIR)).toBe(false)
  })
})

describe('putting away what is done', () => {
  test('a finished run nobody looked at for the whole time; not one with background work, nor one the module keeps', () => {
    const m = module()
    const done = run({ state: 'finished', stateSince: 0 })
    const busy = run({ id: 'b', state: 'finished', background: 1 })
    const kept = run({ id: 'k', state: 'finished', briefed: true })
    const fresh = run({ id: 'f', state: 'finished', stateSince: 20 * MINUTE })
    m.runs.push(done, busy, kept, fresh)
    m.clock.at = 40 * MINUTE
    expect(m.viewers.rest()).toEqual([done])
    expect(done.rested).toBe(true)
    expect(done.tty.killed()).toBe(1)
  })

  test('a working run that printed nothing for too long is no longer known to be working', () => {
    const m = module()
    const one = run({ state: 'working', printedAt: 0 })
    m.runs.push(one)
    m.viewers.rest()
    expect(m.became.map(([, state]) => state)).toEqual([null])
    expect(m.logged[0]).toBe(`${A} was working and has printed nothing for 10 min — its state is no longer known`)
  })
})
