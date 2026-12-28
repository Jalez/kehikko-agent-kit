import { expect, test } from 'bun:test'
import { Viewers } from '../src/run/viewers.ts'

const quiet = 30 * 60_000
function fixture(state: 'working' | 'finished' | null) {
  let now = 1
  let kills = 0
  const run = {
    what: 'session', state, printedAt: now, stirredAt: now, attendedAt: now, stateSince: now,
    looking: new Set(), background: 0, rested: false, settled: 'resume-me',
    pty: { pid: 0, kill() { kills++ } },
  }
  const viewers = new Viewers({
    runs: () => [run], now: () => now, stale: 120_000, quiet, log() {}, keeps: () => false,
    become(r: typeof run, next: null) { r.state = next },
  } as any, {} as any)
  return { run, kills: () => kills, rest(at: number) { now = at; return viewers.rest() } }
}

test('expiry hides working but only completion starts the unattended rest clock', () => {
  const { run, kills, rest } = fixture('working')
  rest(120_001)
  expect(run.state).toBeNull()
  expect(rest(quiet + 1)).toEqual([])
  expect(rest(3 * quiet)).toEqual([])
  expect(kills()).toBe(0)
  run.state = 'finished'
  run.stateSince = 3 * quiet
  expect(rest(4 * quiet - 1)).toEqual([])
  const rested = rest(4 * quiet)
  expect(rested).toHaveLength(1)
  expect(Object.is(rested[0], run)).toBe(true)
  expect(run.rested).toBe(true)
  expect(run.settled).toBe('resume-me')
  expect(rest(5 * quiet)).toEqual([])
  expect(kills()).toBe(1)
})

test('a session without turn reports still rests after the full quiet interval', () => {
  const { run, kills, rest } = fixture(null)
  expect(rest(quiet)).toEqual([])
  const rested = rest(quiet + 1)
  expect(rested).toHaveLength(1)
  expect(Object.is(rested[0], run)).toBe(true)
  expect(kills()).toBe(1)
})
