import { describe, expect, test } from 'bun:test'

import type { Pty, Viewer } from '../src/run/pty.ts'
import { Restarts, type RestartedRun, type RestartsPort } from '../src/run/restarts.ts'
import type { Running, WatchActive } from '../src/run/watch.ts'

/*
 * The restarts of the Runs core, moved from each agent module's `Runs` with the cases its tests held: the folders
 * and doors a running session would be given now, a restart on a person's press, and the program's list beside it.
 * Driven through a fake port.
 */

const A = 'aaaaaaaa-0000-4000-8000-000000000001'
const DIR = '/p/one'
const flush = () => new Promise((done) => setTimeout(done, 0))

type Run = RestartedRun & { killed: () => number; said: Record<string, unknown>[] }
type Door = { name: string }

function run(over: Partial<RestartedRun> = {}): Run {
  let killed = 0
  const said: Record<string, unknown>[] = []
  const pty: Pty = { pid: 7, write: () => {}, resize: () => {}, kill: () => void (killed += 1), onData: () => {}, onExit: () => {} }
  const viewer: Viewer = { output: () => {}, say: (message) => void said.push(message), close: () => {} }
  return { what: 'session', id: A, settled: A, token: 'tok', ended: false, projectPath: DIR, projectId: null, cwd: DIR, joined: null, folders: ['/x'], doors: [{ name: 'one' }, { name: 'gone' }], at: { epic: null, parts: [], kehikko: { key: 'k1' } }, state: null, restarting: false, viewers: new Set([viewer]), pty, killed: () => killed, said, ...over }
}

function world(over: Partial<RestartsPort<Run, null, Door, WatchActive>> = {}) {
  const runs: Run[] = []
  const logged: string[] = []
  let folders = ['/x']
  const asked: (string | null)[] = []
  const port: RestartsPort<Run, null, Door, WatchActive> = {
    now: () => 0,
    log: (line) => void logged.push(line),
    schedule: () => () => {},
    runs: () => runs,
    find: (id) => runs.find((one) => one.id === id) ?? null,
    changed: () => {},
    become: () => {},
    read: () => ({ ok: false, error: 'none' }),
    mark: () => ({ ok: true }),
    markAll: () => ({ ok: true }),
    folders: () => folders,
    doorsAt: async (_run, kehikko) => (asked.push(kehikko), [{ name: 'one' }, { name: 'new' }]),
    withOwn: (doors) => [...doors, { name: 'own' }],
    listing: { located: () => '/bin/program', supports: async () => ({ lists: true }), active: async () => ({ known: true, active: [] }) },
    ...over,
  }
  return { restarts: new Restarts(port), runs, logged, asked, fold: (to: string[]) => void (folders = to) }
}

describe('what a running session would be given now', () => {
  test('folders: changed or the same, never for a view of one started elsewhere', () => {
    const w = world()
    const one = run()
    w.runs.push(one)
    expect(w.restarts.foldersChanged(one)).toBe(false)
    w.fold(['/x', '/y'])
    expect(w.restarts.foldersChanged(one)).toBe(true)
    w.restarts.settingsSaved(DIR)
    expect(one.said).toEqual([{ session: A, folders: 'changed' }])
    expect(w.restarts.foldersChanged(run({ joined: { session: A, kind: 'background', handle: 'h', pid: 1, name: '' } }))).toBe(false)
    expect(w.restarts.foldersChanged(run({ joined: { session: A, kind: 'background', handle: 'h', pid: 1, name: '' }, owned: true }))).toBe(true)
  })

  test('doors: added and removed, with its own, asked for its kehikko', async () => {
    const w = world()
    w.runs.push(run())
    expect(await w.restarts.doorsChanged(A)).toEqual({ added: ['new', 'own'], removed: ['gone'] })
    expect(w.asked).toEqual(['k1'])
    expect(await world({ doorsAt: async () => null }).restarts.doorsChanged(A)).toBeNull()
    const failing = world({ doorsAt: async () => Promise.reject(new Error('away')) })
    failing.runs.push(run())
    expect(await failing.restarts.doorsChanged(A)).toBeNull()
  })
})

describe('a restart on a person’s press', () => {
  test('refused when not running, already home, working, or the module says no', () => {
    const w = world({ refuses: (one, why) => (one.token === 'no' && why === 'doors' ? 'Not that one.' : null) })
    expect(w.restarts.restartIn(A)).toBe('That session is not running.')
    w.runs.push(run())
    expect(w.restarts.restartIn(A)).toBe('That session already runs in its project’s folder.')
    w.runs[0]!.state = 'working'
    expect(w.restarts.restartIn(A, 'doors')).toBe('It is working. Restart it when it is idle.')
    w.runs[0]!.token = 'no'
    expect(w.restarts.restartIn(A, 'doors')).toBe('Not that one.')
  })

  test('ends the process, or stops it first another way', async () => {
    const w = world()
    const one = run({ cwd: '/old' })
    w.runs.push(one)
    expect(w.restarts.restartIn(A)).toBe(true)
    expect(one.restarting).toBe(true)
    expect(one.killed()).toBe(1)
    expect(w.logged).toEqual([`${A} is ended by a person to be resumed in ${DIR}`])
    let stop: () => void = () => {}
    const stopped = world({ stops: () => new Promise<void>((done) => (stop = done)) })
    const two = run()
    stopped.runs.push(two)
    expect(stopped.restarts.restartIn(A, 'folders')).toBe(true)
    expect(two.killed()).toBe(0)
    stop()
    await flush()
    expect(two.killed()).toBe(1)
  })
})

describe('what the program says is running', () => {
  test('not asked where it cannot answer', async () => {
    expect(await world({ listing: { located: () => null, supports: async () => ({ lists: true }), active: async () => ({ known: true, active: [] }) } }).restarts.running()).toEqual({ known: false, why: 'failed' })
    expect(await world({ listing: { located: () => '/bin/p', supports: async () => ({ lists: false }), active: async () => ({ known: true, active: [] }) } }).restarts.running()).toEqual({ known: false, why: 'too-old' })
    expect(await world({ listing: { located: () => '/bin/p', supports: async () => ({ lists: true }), active: async () => Promise.reject(new Error('x')) } }).restarts.running('/bin/p')).toEqual({ known: false, why: 'failed' })
  })

  test('the others holding a session: the background one to take, and one in a terminal of its own', () => {
    const w = world()
    w.runs.push(run())
    const listed: Running = {
      known: true,
      active: [
        { session: A, kind: 'terminal' as never, handle: null, pid: 7, name: 'mine' },
        { session: A, kind: 'terminal' as never, handle: null, pid: 8, name: 'open' },
        { session: A, kind: 'background', handle: 'h', pid: 9, name: 'bg' },
      ],
    }
    expect(w.restarts.others(listed, A)).toEqual({ background: listed.active[2]!, open: listed.active[1]! })
    expect(w.restarts.others({ known: false, why: 'failed' }, A)).toEqual({ background: null, open: null })
  })
})
