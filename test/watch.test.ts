import { describe, expect, test } from 'bun:test'

import type { CorePort } from '../src/run/core.ts'
import type { ActivityRow } from '../src/run/rows.ts'
import { CUTOFF_EVERY, ENGAGED_GRACE, WATCH_MOST, Watch, type CutOff, type Edit, type Running, type Stated, type State, type Unviewed, type WatchActive, type WatchPlace, type WatchPort, type WatchRecord, type WatchSession, type WatchedRun } from '../src/run/watch.ts'

/*
 * The background watch of the Runs core and what it recovers after a restart, moved from each agent module's
 * `Runs` with the cases its tests held (a restart's cut-off, the background sessions, the Inbox lines that end
 * once the person is in the conversation). Driven here through a fake port: a record in memory, a program that
 * says what is running, transcripts as text, a clock and a schedule that run only when told.
 */

const MINUTE = 60_000
const A = 'aaaaaaaa-0000-4000-8000-000000000001'
const C = 'cccccccc-0000-4000-8000-000000000003'
const HERE: WatchPlace = { epic: 'thesis', parts: ['methods'], kehikko: { key: '4072c9e5', name: 'writing' }, sessions: [] }

interface Run extends WatchedRun {
  joined: WatchActive | null
}
type Record_ = WatchRecord & { places: Record<string, WatchPlace>; sessions: Record<string, WatchSession> }

/** What a transcript says, by its file: the end of it, its size and when it last grew. */
interface Transcript {
  text: string
  mtimeMs: number
}

/** The program's machine and this project's record: what survives every `Watch` (a module process) made over them. */
function machine() {
  const records = new Map<string, Record_>()
  const running = new Map<string, WatchActive>()
  const held = new Set<string>()
  const transcripts = new Map<string, Transcript>()
  let resumes = true
  const recordOf = (projectPath: string): Record_ => {
    if (!records.has(projectPath)) records.set(projectPath, { places: {}, sessions: {} })
    return records.get(projectPath)!
  }
  return {
    records,
    running,
    held,
    transcripts,
    resumesOff: () => {
      resumes = false
    },
    born(projectPath: string, id: string, label = '') {
      const record = recordOf(projectPath)
      record.places.here ??= { ...HERE, sessions: [] }
      record.places.here.sessions.push(id)
      record.places.here.current = id
      record.sessions[id] = { label }
      held.add(id)
    },
    entry: (projectPath: string, id: string) => recordOf(projectPath).sessions[id],
    module(clock: { at: number } = { at: Date.now() }) {
      const logged: string[] = []
      const woken: { projectPath: string; id: string; at: WatchPlace }[] = []
      const said: Stated[] = []
      const noticed: Unviewed[] = []
      const became: [Run, State | null][] = []
      const scheduled: { run: () => void; ms: number; cancelled: boolean }[] = []
      const runs: Run[] = []
      const stated = new Map<string, { state: State; since: number }>()
      let followers = 0
      let asking: Running = { known: true, active: [] }
      let every: number | null = null
      const port: WatchPort<Run, Record_> = {
        get every() {
          return every
        },
        setting: 'Resume conversations cut off by a restart',
        now: () => clock.at,
        log: (line) => logged.push(line),
        schedule: (run, ms) => {
          const one = { run, ms, cancelled: false }
          scheduled.push(one)
          return () => {
            one.cancelled = true
          }
        },
        runs: () => runs,
        find: (id) => runs.find((run) => run.id === id || run.settled === id) ?? null,
        followed: () => followers,
        say: (one) => said.push(one),
        changed: () => {},
        noticeOf: (one) => noticed.push(one),
        placed: () => {},
        become: (run, state) => became.push([run, state]),
        entered: (_projectPath, id, state) => {
          const kept = stated.get(id)
          if (kept?.state === state) return kept.since
          stated.set(id, { state, since: clock.at })
          return clock.at
        },
        statedOf: (id) => stated.get(id),
        moveTo: async (run, session) => {
          run.settled = session
        },
        wake: async (projectPath, id, at) => {
          woken.push({ projectPath, id, at })
          return { code: 4000, why: 'test' }
        },
        located: () => '/fake/bin/program',
        running: async () => (asking.known ? { known: true, active: [...asking.active, ...running.values()] } : asking),
        settled: async (_projectPath, id) => (held.has(id) ? id : null),
        heads: async (_projectPath, ids) => new Map(ids.map((id) => [id, id])),
        read: (projectPath) => ({ ok: true, value: recordOf(projectPath) }),
        mark: (projectPath, id, edit) => {
          const one = recordOf(projectPath).sessions[id]
          if (one) edit(one)
          return { ok: true }
        },
        markAll: (projectPath, edits: Map<string, Edit>) => {
          for (const [id, edit] of edits) {
            const one = recordOf(projectPath).sessions[id]
            if (one) edit(one)
          }
          return { ok: true }
        },
        resumes: () => resumes,
        entryOf: (record, id) => Object.values(record.places).find((place) => place.sessions.includes(id)) ?? null,
        idsOf: (record) => Object.keys(record.sessions),
        rows: (record, projectPath, now) =>
          Object.entries(record.sessions).flatMap(([id, one]): ActivityRow[] => [
            ...(one.cutOff?.open.length ? [row(`cut-off:${id}`, projectPath, one.cutOff.open.at(-1)!.at)] : []),
            ...(one.resumed && !one.resumed.told ? [row(`resumed:${id}`, projectPath, now)] : []),
            ...(one.decision ? [row(`${id}:decision`, projectPath, one.decision.at)] : []),
          ]),
        transcript: async (_projectPath, id) => (transcripts.has(id) ? id : null),
        stat: async (file) => {
          const one = transcripts.get(file)
          if (!one) throw new Error('ENOENT')
          return { size: one.text.length, mtimeMs: one.mtimeMs }
        },
        tail: async (file) => transcripts.get(file)?.text ?? '',
        cutOffs: (tail) => tail.split('\n').flatMap((line): CutOff[] => (line.startsWith('failed ') ? [{ at: Number(line.slice(7)), kind: 'failed', summary: 'A task failed', tasks: 1 }] : [])),
        lastPrompt: (tail) => Math.max(Number.NEGATIVE_INFINITY, ...tail.split('\n').flatMap((line) => (line.startsWith('typed ') ? [Number(line.slice(6))] : []))),
        midTurn: (tail) => !tail.trimEnd().endsWith('ended'),
      }
      const projects = new Set<string>()
      const unviewed = new Map<string, Unviewed>()
      const extras = new Map<string, ActivityRow[]>()
      /* Typed only: a watch's port is a `CorePort` as it stands, so the classes after the watch take the same one. */
      port satisfies CorePort<Run, Record_>
      const watch = new Watch(port, { projects, unviewed, extras })
      return {
        watch,
        logged,
        woken,
        said,
        noticed,
        became,
        scheduled,
        runs,
        unviewed,
        extras,
        follow: (count = 1) => {
          followers = count
        },
        clockEvery: (ms: number | null) => {
          every = ms
        },
        failAsking: (why: 'too-old' | 'failed' | null) => {
          asking = why ? { known: false, why } : { known: true, active: [] }
        },
        hasRow: (projectPath: string, id: string) => (extras.get(projectPath) ?? []).some((one) => one.id === id),
      }
    },
  }
}

const row = (id: string, project: string, since: number): ActivityRow => ({ id, state: 'attention', label: id, since, project }) as ActivityRow
const job = (dir: string, id: string, state: State | null): WatchActive => ({ session: id, kind: 'background', handle: id.slice(0, 8), pid: 4242, name: 'stand-in', state, ...({ cwd: dir } as object) })
const wasWorking = (m: ReturnType<typeof machine>, dir: string, id: string) => {
  m.entry(dir, id)!.working = new Date().toISOString()
}
const settle = () => new Promise((done) => setTimeout(done, 5))

describe('a conversation a restart cut off mid-turn', () => {
  test('is woken with nobody opening its place, once: the mark goes first, and the line is kept for its next open', async () => {
    const m = machine()
    const dir = '/p/one'
    m.born(dir, A, 'tighten the methods')
    wasWorking(m, dir, A)
    const second = m.module()
    second.watch.know(dir)
    await second.watch.recovered(dir)
    await settle()
    expect(m.entry(dir, A)?.working).toBeUndefined()
    expect(m.entry(dir, A)?.resumeLine).toBe(true)
    expect(m.entry(dir, A)?.cutOff?.open.map((one) => one.summary)).toEqual(['Its turn was cut off when Kehikot restarted'])
    expect(second.woken.map((one) => [one.projectPath, one.id, one.at.epic])).toEqual([[dir, A, 'thesis']])
    expect(second.logged).toContain(`${A} was working when it was cut off by a restart, and could not be woken now — test; it is told so when its place is next opened`)

    /* Once: the next start does not wake it again. */
    const third = m.module()
    third.watch.know(dir)
    await third.watch.recovered(dir)
    await settle()
    expect(third.woken).toEqual([])
  })

  test('not woken when the person turned the setting off: the Inbox line says it', async () => {
    const m = machine()
    const dir = '/p/two'
    m.born(dir, A)
    wasWorking(m, dir, A)
    m.resumesOff()
    const second = m.module()
    second.watch.know(dir)
    await second.watch.recovered(dir)
    expect(m.entry(dir, A)?.working).toBeUndefined()
    expect(m.entry(dir, A)?.resumeLine).toBeUndefined()
    expect(second.woken).toEqual([])
    expect(second.hasRow(dir, `cut-off:${A}`)).toBe(true)
    expect(second.logged).toEqual([`${A} was working when it was cut off by a restart; not resumed — "Resume conversations cut off by a restart" is off in ${dir}`])
  })

  test('never one the person ended, nor one still open in a process, nor one a run here holds', async () => {
    const m = machine()
    const dir = '/p/three'
    m.born(dir, A)
    m.born(dir, C)
    m.born(dir, 'held')
    /* A was ended: no mark. C is still running in a process of its own. */
    wasWorking(m, dir, C)
    wasWorking(m, dir, 'held')
    m.running.set(C, { ...job(dir, C, null), kind: 'interactive' })
    const second = m.module()
    second.runs.push({ what: 'session', id: 'held', settled: 'held', projectPath: dir, ended: false, joined: null, typedAt: 0, state: null, stateSince: 0, looking: new Set(), pty: { pid: 1 } })
    second.watch.know(dir)
    await second.watch.recovered(dir)
    expect(second.woken).toEqual([])
    expect(m.entry(dir, C)?.resumeLine).toBeUndefined()
    expect(second.hasRow(dir, `cut-off:${A}`) || second.hasRow(dir, `cut-off:${C}`)).toBe(false)
  })

  test('one recorded before the mark is judged by its transcript: a turn under way was cut off, an ended one was not', async () => {
    const m = machine()
    const dir = '/p/four'
    const now = Date.now()
    m.born(dir, A)
    m.born(dir, C)
    m.transcripts.set(A, { text: `typed ${now - MINUTE}\n`, mtimeMs: now - 1_000 })
    m.transcripts.set(C, { text: `typed ${now - MINUTE}\nended\n`, mtimeMs: now - 1_000 })
    const one = m.module({ at: now })
    one.watch.know(dir)
    await one.watch.recovered(dir)
    await settle()
    expect(one.woken.map((each) => each.id)).toEqual([A])
    expect(m.entry(dir, C)?.resumeLine).toBeUndefined()
  })

  test('one recorded before the mark that last grew longer ago than the window is not read', async () => {
    const m = machine()
    const dir = '/p/five'
    const now = Date.now()
    m.born(dir, A)
    m.transcripts.set(A, { text: `typed ${now - 2 * 60 * MINUTE}\n`, mtimeMs: now - 2 * 60 * MINUTE })
    const one = m.module({ at: now })
    one.watch.know(dir)
    await one.watch.recovered(dir)
    expect(one.woken).toEqual([])
  })
})

describe('a restart ends only what this module held', () => {
  test('a conversation running in another process, seen working, keeps no mark, and is not cut off when it is not listed at the next start', async () => {
    const m = machine()
    const dir = '/p/six'
    m.born(dir, C, 'elsewhere')
    m.running.set(C, job(dir, C, 'working'))
    const one = m.module()
    one.watch.know(dir)
    await one.watch.watch()
    expect(one.unviewed.get(C)).toMatchObject({ state: 'working', label: 'stand-in', at: { epic: 'thesis', kehikkoName: 'writing' } })
    expect(m.entry(dir, C)?.working).toBeUndefined()

    m.running.delete(C)
    const second = m.module()
    second.watch.know(dir)
    await second.watch.recovered(dir)
    expect(second.hasRow(dir, `cut-off:${C}`)).toBe(false)
    expect(second.woken).toEqual([])
  })

  test('a "working" mark kept for a background conversation is let go, not taken for a cut-off', async () => {
    const m = machine()
    const dir = '/p/seven'
    m.born(dir, A)
    m.entry(dir, A)!.background = true
    wasWorking(m, dir, A)
    const second = m.module()
    second.watch.know(dir)
    await second.watch.recovered(dir)
    expect(m.entry(dir, A)?.working).toBeUndefined()
    expect(second.hasRow(dir, `cut-off:${A}`)).toBe(false)
  })
})

describe('an Inbox line about a conversation ends once the person is in it', () => {
  const cut = async (clock: { at: number }, dir: string) => {
    const m = machine()
    m.born(dir, A, 'tighten the methods')
    wasWorking(m, dir, A)
    /* Resuming off: the line is left for the person. */
    m.resumesOff()
    const first = m.module(clock)
    first.watch.know(dir)
    await first.watch.recovered(dir)
    expect(first.hasRow(dir, `cut-off:${A}`)).toBe(true)
    return { m, first, since: m.entry(dir, A)!.cutOff!.open[0]!.at }
  }

  test('a cut-off line goes at the next start when the conversation has gone to work since, as its record says', async () => {
    const clock = { at: Date.now() }
    const dir = '/p/eight'
    const { m, since } = await cut(clock, dir)
    m.entry(dir, A)!.stated = { state: 'working', since: since + 10 * MINUTE }
    clock.at += 20 * MINUTE
    const second = m.module(clock)
    second.watch.know(dir)
    await second.watch.recovered(dir)
    expect(second.hasRow(dir, `cut-off:${A}`)).toBe(false)
    expect(m.entry(dir, A)?.cutOff?.open).toEqual([])
    expect(second.logged).toContain(`${A} was taken up by the person since it was cut off; its Inbox line goes`)
  })

  test('not when it went to work within moments of the line', async () => {
    const clock = { at: Date.now() }
    const dir = '/p/nine'
    const { m, since } = await cut(clock, dir)
    m.entry(dir, A)!.stated = { state: 'working', since: since + ENGAGED_GRACE - 1 }
    const second = m.module(clock)
    second.watch.know(dir)
    await second.watch.recovered(dir)
    expect(second.hasRow(dir, `cut-off:${A}`)).toBe(true)
  })

  test('it goes when the conversation is seen working in another process later', async () => {
    const clock = { at: Date.now() }
    const dir = '/p/ten'
    const { m, first } = await cut(clock, dir)
    clock.at += 5 * MINUTE
    m.running.set(A, job(dir, A, 'working'))
    await first.watch.watch()
    await first.watch.readCutOffs(dir, true)
    expect(first.hasRow(dir, `cut-off:${A}`)).toBe(false)
  })

  test('every watched project is read on the clock, not only the first one asked', async () => {
    const clock = { at: Date.now() }
    const dir = '/p/eleven'
    const { m, since } = await cut(clock, dir)
    const one = m.module(clock)
    for (const projectPath of ['/p/other', dir]) {
      one.watch.know(projectPath)
      await one.watch.recovered(projectPath)
    }
    expect(one.hasRow(dir, `cut-off:${A}`)).toBe(true)
    m.entry(dir, A)!.stated = { state: 'working', since: since + 10 * MINUTE }
    clock.at += 20 * MINUTE
    await one.watch.watch()
    expect(one.hasRow(dir, `cut-off:${A}`)).toBe(false)
  })

  test('it goes when the conversation’s record has a prompt typed after it, wherever it was typed', async () => {
    const clock = { at: Date.now() }
    const dir = '/p/twelve'
    const m = machine()
    m.born(dir, A, 'tighten the methods')
    m.transcripts.set(A, { text: `typed ${clock.at - 10 * MINUTE}\nended\n`, mtimeMs: clock.at - 10 * MINUTE })
    wasWorking(m, dir, A)
    m.resumesOff()
    const one = m.module(clock)
    one.watch.know(dir)
    await one.watch.recovered(dir)
    expect(one.hasRow(dir, `cut-off:${A}`)).toBe(true)
    /* Read again only when the transcript has grown. */
    m.transcripts.set(A, { text: `${m.transcripts.get(A)!.text}typed ${clock.at + MINUTE}\n`, mtimeMs: clock.at + MINUTE })
    await one.watch.readCutOffs(dir, true)
    expect(one.hasRow(dir, `cut-off:${A}`)).toBe(false)
  })

  test('a "resumed after a restart" line goes once the person has the conversation on screen', async () => {
    const m = machine()
    const dir = '/p/thirteen'
    m.born(dir, A)
    m.entry(dir, A)!.resumed = { at: new Date().toISOString() }
    const one = m.module()
    one.watch.know(dir)
    await one.watch.recovered(dir)
    expect(one.hasRow(dir, `resumed:${A}`)).toBe(true)
    const run: Run = { what: 'session', id: A, settled: A, projectPath: dir, ended: false, joined: null, typedAt: 0, state: null, stateSince: 0, looking: new Set(), pty: { pid: 1 } }
    one.watch.toldResumed(run)
    expect(one.hasRow(dir, `resumed:${A}`)).toBe(true)
    run.looking = new Set([{}])
    one.watch.toldResumed(run)
    expect(m.entry(dir, A)?.resumed?.told).toBe(true)
    expect(one.hasRow(dir, `resumed:${A}`)).toBe(false)
  })
})

describe('a question kept in the record', () => {
  test('a conversation the program no longer has asks nothing; one that is there again does', async () => {
    const m = machine()
    const dir = '/p/fourteen'
    m.born(dir, A)
    m.entry(dir, A)!.decision = { at: 7 }
    m.held.delete(A)
    const again = m.module()
    again.watch.know(dir)
    await again.watch.recovered(dir)
    expect(again.hasRow(dir, `${A}:decision`)).toBe(false)
    m.held.add(A)
    await again.watch.readCutOffs(dir, true)
    expect(again.hasRow(dir, `${A}:decision`)).toBe(true)
  })

  test('answered once the record has a prompt the person sent after it, not one at the same moment', async () => {
    const m = machine()
    const dir = '/p/fifteen'
    m.born(dir, A)
    m.entry(dir, A)!.decision = { at: 1_000 }
    const one = m.module()
    one.watch.know(dir)
    await one.watch.recovered(dir)
    one.watch.heardPrompt(A, 1_000)
    expect(one.watch.engagedAfter(dir, A, 1_000, false, true)).toBe(false)
    one.watch.heardPrompt(A, 999)
    one.watch.heardPrompt(A, 1_001)
    expect(one.watch.engagedAfter(dir, A, 1_000, false, true)).toBe(true)
    await one.watch.readCutOffs(dir, true)
    expect(m.entry(dir, A)?.decision).toBeUndefined()
    expect(one.hasRow(dir, `${A}:decision`)).toBe(false)
  })

  test('typing into a run here counts unless only what was sent does; working counts only past the grace', () => {
    const m = machine()
    const dir = '/p/sixteen'
    m.born(dir, A)
    const one = m.module()
    const run: Run = { what: 'session', id: 'opened', settled: A, projectPath: dir, ended: false, joined: null, typedAt: 50, state: 'working', stateSince: 100 + ENGAGED_GRACE, looking: new Set(), pty: { pid: 1 } }
    one.runs.push(run)
    expect(one.watch.engagedAfter(dir, A, 49, false)).toBe(true)
    expect(one.watch.engagedAfter(dir, A, 49, false, true)).toBe(false)
    expect(one.watch.engagedAfter(dir, A, 100, false)).toBe(false)
    expect(one.watch.engagedAfter(dir, A, 100, true)).toBe(false)
    run.stateSince += 1
    expect(one.watch.engagedAfter(dir, A, 100, true)).toBe(true)
  })
})

describe('the working mark', () => {
  test('set when a held conversation works, kept while it waits on its own background work, gone when its turn ends; never for one held elsewhere', () => {
    const m = machine()
    const dir = '/p/seventeen'
    m.born(dir, A)
    const one = m.module()
    one.watch.markWorking(dir, A, 'working')
    expect(m.entry(dir, A)).toMatchObject({ turned: true, working: expect.any(String) })
    one.watch.markWorking(dir, A, 'finished', true, 1)
    expect(m.entry(dir, A)?.working).toBeDefined()
    one.watch.markWorking(dir, A, 'finished')
    expect(m.entry(dir, A)?.working).toBeUndefined()
    one.watch.markWorking(dir, A, 'working', false)
    expect(m.entry(dir, A)?.working).toBeUndefined()
  })

  test('a question looked at stays looked at until the conversation moves on', () => {
    const m = machine()
    const dir = '/p/eighteen'
    m.born(dir, A)
    m.entry(dir, A)!.looked = 'x'
    const one = m.module()
    one.watch.markWorking(dir, A, 'needs-you')
    expect(m.entry(dir, A)?.looked).toBe('x')
    one.watch.markWorking(dir, A, 'finished')
    expect(m.entry(dir, A)?.looked).toBeUndefined()
  })
})

describe('background sessions nobody has a view of', () => {
  test('a change of state is said to every follower, and noticed only when it was seen before; one that goes is said as no state', async () => {
    const clock = { at: 2_000_000 }
    const m = machine()
    const dir = '/p/nineteen'
    m.born(dir, A, 'tighten the methods')
    m.running.set(A, job(dir, A, 'finished'))
    const one = m.module(clock)
    one.watch.know(dir)
    await one.watch.watch()
    expect(one.said).toEqual([{ session: A, state: 'finished', since: clock.at }])
    expect(one.noticed).toEqual([])
    const since = clock.at

    clock.at += 60_000
    await one.watch.watch()
    expect(one.said).toHaveLength(1)
    m.running.set(A, job(dir, A, 'working'))
    await one.watch.watch()
    clock.at += 60_000
    m.running.set(A, job(dir, A, 'finished'))
    await one.watch.watch()
    expect(one.said.at(-1)).toEqual({ session: A, state: 'finished', since: clock.at })
    expect(one.noticed.map((each) => each.state)).toEqual(['working', 'finished'])
    expect(since).toBeLessThan(clock.at)

    m.running.delete(A)
    await one.watch.watch()
    expect(one.said.at(-1)).toEqual({ session: A, state: null, since: clock.at })
    expect(one.unviewed.size).toBe(0)
  })

  test('a waiting one with no process behind it holds no question; a run here is never listed', async () => {
    const m = machine()
    const dir = '/p/twenty'
    m.born(dir, A)
    m.born(dir, C)
    m.running.set(A, { ...job(dir, A, 'needs-you'), pid: null })
    m.running.set(C, job(dir, C, 'working'))
    const one = m.module()
    one.runs.push({ what: 'session', id: C, settled: C, projectPath: dir, ended: false, joined: null, typedAt: 0, state: null, stateSince: 0, looking: new Set(), pty: { pid: 9 } })
    one.watch.know(dir)
    await one.watch.watch()
    expect(one.unviewed.get(A)?.state).toBeNull()
    expect(one.unviewed.has(C)).toBe(false)
  })

  test('a view whose job is on a new conversation is moved to it, and becomes what the program says', async () => {
    const m = machine()
    const dir = '/p/twentyone'
    m.born(dir, A)
    m.held.add(C)
    const one = m.module()
    const run: Run = { what: 'session', id: A, settled: A, projectPath: dir, ended: false, joined: { ...job(dir, A, null), handle: 'h1' }, typedAt: 0, state: null, stateSince: 0, looking: new Set(), pty: { pid: 3 } }
    one.runs.push(run)
    m.running.set(C, { ...job(dir, C, 'working'), handle: 'h1' })
    await one.watch.watch()
    expect(run.joined?.session).toBe(C)
    expect(run.settled).toBe(C)
    expect(one.became.map(([, state]) => state)).toEqual(['working'])
  })
})

describe('the clock', () => {
  test('nothing is asked while nothing is due; a follower and a known project start it, on the module’s schedule', async () => {
    const m = machine()
    const one = m.module()
    one.clockEvery(7_000)
    one.watch.keepWatching()
    expect(one.scheduled).toEqual([])
    expect(one.watch.watching).toBe(false)
    one.follow()
    one.watch.know('/p/twentytwo')
    await settle()
    expect(one.scheduled.map((each) => each.ms)).toEqual([7_000])
    expect(one.watch.watching).toBe(true)
    /* Asked now: the one due is cancelled and another is due after it. */
    one.watch.kick()
    await settle()
    expect(one.scheduled.map((each) => [each.ms, each.cancelled])).toEqual([[7_000, true], [7_000, false]])
  })

  test('a failed asking is logged once, and the wait doubles up to the longest', async () => {
    const m = machine()
    const one = m.module()
    one.clockEvery(7_000)
    one.follow()
    one.failAsking('failed')
    one.watch.know('/p/twentythree')
    await settle()
    for (let i = 0; i < 6; i++) {
      one.scheduled.at(-1)!.run()
      await settle()
    }
    expect(one.scheduled.map((each) => each.ms)).toEqual([14_000, 28_000, 56_000, WATCH_MOST, WATCH_MOST, WATCH_MOST, WATCH_MOST])
    expect(one.logged).toEqual(['could not ask what the background sessions are doing (the asking failed) — asking less often until it works'])
    one.failAsking(null)
    one.scheduled.at(-1)!.run()
    await settle()
    expect(one.logged.at(-1)).toBe('asking what the background sessions are doing works again')
    expect(one.scheduled.at(-1)!.ms).toBe(7_000)
  })

  test('no clock at all when the module says none', async () => {
    const m = machine()
    const one = m.module()
    one.follow()
    one.watch.know('/p/twentyfour')
    await settle()
    expect(one.scheduled).toEqual([])
    expect(one.watch.knownProjects()).toEqual(['/p/twentyfour'])
  })

  test('the transcripts are read on the clock no more often than CUTOFF_EVERY', async () => {
    const clock = { at: 1_000_000 }
    const m = machine()
    const dir = '/p/twentyfive'
    m.born(dir, A)
    m.transcripts.set(A, { text: 'ended\n', mtimeMs: clock.at })
    const one = m.module(clock)
    one.watch.know(dir)
    await one.watch.recovered(dir)
    m.transcripts.set(A, { text: `failed ${clock.at + 1}\nended\n`, mtimeMs: clock.at + 1 })
    await one.watch.readCutOffs(dir)
    expect(m.entry(dir, A)?.cutOff?.open).toHaveLength(1)
    m.transcripts.set(A, { text: `failed ${clock.at + 1}\nfailed ${clock.at + 2}\nended\n`, mtimeMs: clock.at + 2 })
    clock.at += CUTOFF_EVERY - 1
    await one.watch.readCutOffs(dir)
    expect(m.entry(dir, A)?.cutOff?.open).toHaveLength(1)
    clock.at += 1
    await one.watch.readCutOffs(dir)
    expect(m.entry(dir, A)?.cutOff?.open).toHaveLength(2)
  })
})
