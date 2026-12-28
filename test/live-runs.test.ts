import { expect, test } from 'bun:test'
import { turnReminder } from 'kehikot-module-protocol'
import { announceSession, foregroundSession, type ForegroundRun } from '../src/run/lifecycle.ts'
import { ForegroundRuns, type Notice, type WatchSetup } from '../src/run/live.ts'
import type { ShownPlace, ViewersFollower } from '../src/run/viewers.ts'
import type { Active, Running } from '../src/run/program-types.ts'
import type { State, WatchRecord } from '../src/run/watch.ts'

interface Run extends ForegroundRun<State, unknown, unknown, Active, unknown> {
  unsaid: boolean
}

class Sessions extends ForegroundRuns<Run, WatchRecord, ViewersFollower<Notice>, ShownPlace, null> {
  constructor(readonly record: WatchRecord, now: number) {
    super({ now: () => now, watchEvery: null }, {
      prefix: 'test', name: 'Test', quiet: 100, saidName: one => one.id, noticeAsks: () => 'decision',
    })
  }
  readonly program = {
    find: () => ({ file: null }), supports: async () => ({ ok: false }),
    install: () => ({ line: '' }), explain: () => '', sessions: async () => [],
    isId: (id: string) => Boolean(id), settled: async (_project: string, id: string) => id,
  }
  readonly viewed = this.followSessions({
    sameProject: () => true, root: value => ({ ok: true, value }),
    sight: () => ({ ok: true, value: this.record }), took: run => run.turned,
  })
  watchSetup(): WatchSetup<Run, WatchRecord> {
    return {
      setting: 'resume', headOf: id => id, recordRows: () => [],
      read: () => ({ ok: true, value: this.record }),
      mark: (_, id, edit) => {
        edit(this.record.sessions[id] ??= { label: '' })
        return { ok: true }
      },
      markAll: () => ({ ok: true }), wake: async () => { throw Error('unexpected wake') },
      resumes: () => false, entryOf: () => null, idsOf: () => [], transcript: async () => null,
      stat: async () => ({ size: 0, mtimeMs: 0 }), tail: async () => '',
      cutOffs: () => [], lastPrompt: () => 0, midTurn: () => false,
    }
  }
  open(): Run {
    const pty = { pid: 7, write() {}, resize() {}, kill() {}, onData() {}, onExit() {} }
    const screen = { write() {}, resize() {}, serialize: () => '', dispose() {} }
    const lifecycle = this.terminal({
      closed: { installed: 1, notInstalled: 2, failed: 3, moved: 4, rested: 5, ended: 6 },
      home: () => '/', environment: () => ({}), screen: () => screen, spawn: () => pty,
      cleanup() {}, release() {}, create() { throw Error('unexpected installer') },
    })
    const run: Run = {
      ...lifecycle.session(pty, screen),
      ...foregroundSession<Active>({
        id: 'one', settled: 'one', projectPath: '/project', projectId: null, where: { cwd: '/project' },
        place: null, at: null, key: null, secret: 'report', copyOf: null, unchecked: null,
        token: 'original', doors: [], folders: [], refused: [], plugin: null,
      }),
      unsaid: true, reminder: turnReminder(),
    }
    announceSession(run, {
      readPlaces: () => ({ ok: true, value: this.record }), watch() {}, log() {}, file: 'test',
      uncheckedLine: () => '', refusedLine: () => '',
    })
    this.runs.set(run.id, run)
    return run
  }
  notices() { return this.held }
  say(run: Run, state: State | null) { this.become(run, state) }
  activity() { return [] }
  offerMoves() {}
  async settle() {}
  sessions() { return [...this.runs.values()] }
  find(id: string) { return this.runs.get(id) ?? null }
  placed() {}
  standing() { return { state: 'idle' as const, why: '' } }
  type() {}
  foldersChanged() { return false }
  async contextOf() { return null }
  others() { return { open: null, background: null } }
  async running(): Promise<Running> {
    return { known: true, active: [{ pid: 7, called: 'tool', cwd: '/', startedAt: 0, session: 'two', kind: 'interactive', handle: null, name: '' }] }
  }
  async moveTo(run: Run, id: string) { run.switchedTo = id }
}

test('restart restores a looked-at question and its original time only for the recorded session', () => {
  const first = new Sessions({ places: {}, sessions: {} }, 100)
  const run = first.open()
  first.say(run, 'needs-you')
  expect(run.state).toBeNull()
  first.say(run, 'working')
  first.say(run, 'needs-you')
  expect(first.notices()).toHaveLength(1)
  first.record.sessions.one!.looked = 'seen'
  const second = new Sessions(first.record, 200)
  const resumed = second.open()
  second.say(resumed, 'needs-you')
  expect(resumed).toMatchObject({ state: 'needs-you', turned: true, seen: true, stateSince: 100 })
  second.say(resumed, 'working')
  expect(first.record.sessions.one?.looked).toBeUndefined()
  expect(resumed.stateSince).toBe(200)
  expect(first.notices()).toHaveLength(1)
  const unrelated = new Sessions({ places: {}, sessions: {} }, 300)
  const empty = unrelated.open()
  unrelated.say(empty, 'needs-you')
  expect(empty.state).toBeNull()
})

test('tracking a terminal switch suspends transitions without moving the original token or record', async () => {
  const sessions = new Sessions({ places: {}, sessions: {} }, 100)
  const run = sessions.open()
  await sessions.track(run)
  expect(run.switchedTo).toBe('two')
  sessions.say(run, 'finished')
  expect(run).toMatchObject({ state: null, token: 'original', settled: 'one', turned: false })
  expect(sessions.record.sessions).toEqual({})
  expect(sessions.notices()).toHaveLength(0)
  expect(sessions.find('two')).toBeNull()
  const ended = sessions.open()
  const tracking = sessions.track(ended)
  ended.ended = true
  await tracking
  expect(ended.switchedTo).toBeUndefined()
})

test('only the viewer of the original session receives a transition and duplicate reports are silent', () => {
  const first = new Sessions({ places: {}, sessions: {} }, 100)
  const other = new Sessions({ places: {}, sessions: {} }, 100)
  const run = first.open()
  const seen: unknown[] = []
  const viewer = { say(message: unknown) { seen.push(message) }, output() {}, close() {} }
  run.viewers.add(viewer)
  run.looking.add(viewer)
  other.open().viewers.add({ ...viewer, say() { throw Error('unrelated viewer') } })
  first.say(run, 'finished')
  first.say(run, 'finished')
  expect(seen).toEqual([{ session: 'one', state: 'finished', since: 100 }])
  expect(first.notices()).toEqual([])
  expect(other.record.sessions).toEqual({})
  first.say(run, null)
  expect(run.state).toBeNull()
  expect(run.seen).toBe(true)
})
