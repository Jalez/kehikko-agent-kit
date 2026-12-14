import { describe, expect, test } from 'bun:test'

import { fenced, sayable } from '../src/run/fence.ts'
import { placeName, placeOf, readPlace, size } from '../src/run/place.ts'
import { elsewhereOf, movedWord, runHome, sameProject } from '../src/run/project.ts'
import { ACTIVITY_LABEL, clip, endOf, needsYou } from '../src/run/rows.ts'
import { kill, type Pty } from '../src/run/pty.ts'
import { STALLED_EVENT } from 'kehikot-module-protocol'

/*
 * The pure pieces of the Runs core, moved from each agent module's `live.ts` with their tests (the fence, the
 * place off the wire, the renamed project, the moved word). The rest of what they are tested by — `opening`,
 * `Runs` — is still each module's, and still tested there through these.
 */

const PORT = 8100
const OK = { origin: `http://127.0.0.1:${PORT}`, host: `127.0.0.1:${PORT}` }

describe('who may open a session', () => {
  test('this module’s own page, on either spelling of loopback', () => {
    expect(fenced(OK, PORT).ok).toBe(true)
    expect(fenced({ origin: `http://localhost:${PORT}`, host: `localhost:${PORT}` }, PORT).ok).toBe(true)
  })

  test('another origin, no origin, a rebound host and another port are all refused', () => {
    expect(fenced({ origin: 'https://evil.example', host: OK.host }, PORT).ok).toBe(false)
    expect(fenced({ host: OK.host }, PORT).ok).toBe(false)
    expect(fenced({ origin: OK.origin, host: 'evil.example' }, PORT).ok).toBe(false)
    expect(fenced({ origin: 'http://127.0.0.1:7920', host: OK.host }, PORT).ok).toBe(false)
  })

  test('a close reason is cut by bytes, on a character boundary', () => {
    const long = 'That did not carry this module’s ticket — '.repeat(6)
    expect(Buffer.byteLength(sayable(long))).toBeLessThanOrEqual(123)
    expect(sayable(long)).not.toContain('�')
    expect(sayable('short')).toBe('short')
  })
})

describe('a place off the wire', () => {
  test('sizes are clamped rather than trusted, and the parts arrive as a set', () => {
    expect(size(1, 20, 500, 80)).toBe(20)
    expect(size(100000, 5, 200, 24)).toBe(200)
    expect(size('x', 20, 500, 80)).toBe(80)
    expect(size(null, 5, 200, 24)).toBe(24)
    expect(readPlace({ epic: 'thesis', parts: ['results', 'methods', 'results'], kehikko: { id: 3 } })?.parts).toEqual(['methods', 'results'])
  })

  test('the kehikko arrives by its key or by its row number, told apart by the field and never by its looks', () => {
    const place = (kehikko: unknown, more: Record<string, unknown> = {}) => readPlace({ epic: 'thesis', parts: [], kehikko, ...more })
    expect(place({ key: '4072c9e5' })?.kehikko).toEqual({ key: '4072c9e5' })
    expect(place({ id: 3 })?.kehikko).toEqual({ id: 3 })
    /* As a page older than the key sent it. */
    expect(place(3)?.kehikko).toEqual({ id: 3 })
    expect(place(null)?.kehikko).toBeNull()
    /* An all-digit key is a key; a string is never read as a number. */
    expect(place({ key: '12345678' })?.kehikko).toEqual({ key: '12345678' })
    for (const not of ['4072c9e5', '3', 3.5, Number.MAX_SAFE_INTEGER + 1, {}, { key: 'Not A Key' }, { key: 'a' }, { key: 3 }, { id: '3' }, { key: '4072c9e5', id: 3 }, { key: 'x;kehikko=1' }, []]) {
      expect(place(not)).toBeNull()
    }
    /* The row number rides beside a key as a note, and only beside a key. */
    expect(place({ key: '4072c9e5' }, { kehikkoId: 28, kehikkoName: 'writing' })).toEqual({ epic: 'thesis', parts: [], kehikko: { key: '4072c9e5' }, kehikkoName: 'writing', kehikkoId: 28 })
    expect(place({ id: 3 }, { kehikkoId: 28 })).not.toHaveProperty('kehikkoId')
    expect(place({ key: '4072c9e5' }, { kehikkoId: '28' })).not.toHaveProperty('kehikkoId')
  })

  test('an epic or a part that is not a slug is no place', () => {
    expect(readPlace({ epic: 'Thesis', parts: [], kehikko: { id: 3 } })).toBeNull()
    expect(readPlace({ epic: 'thesis', parts: ['a;b'], kehikko: { id: 3 } })).toBeNull()
    expect(readPlace(null)).toBeNull()
  })

  test('the parts’ names are labels: by id, bounded, and only from an object', () => {
    expect(readPlace({ epic: 'thesis', parts: ['b', 'a'], kehikko: { id: 3 }, partNames: { a: 'Alpha', zzz: 'not a part', b: 7 } })?.partNames).toEqual(['Alpha', ''])
    expect(readPlace({ epic: 'thesis', parts: ['a'], kehikko: { id: 3 }, partNames: ['Alpha'] })).not.toHaveProperty('partNames')
    expect(readPlace({ epic: 'thesis', parts: ['a'], kehikko: { id: 3 }, partNames: { a: 'x'.repeat(500) } })?.partNames?.[0]?.length).toBe(120)
  })

  test('a place as the record holds it, and its name in the program’s lists', () => {
    expect(placeOf({ epic: 'thesis', parts: ['methods'], kehikko: { key: '4072c9e5', name: 'writing' } })).toEqual({ epic: 'thesis', parts: ['methods'], kehikko: { key: '4072c9e5' }, kehikkoName: 'writing' })
    expect(placeOf({ epic: null, parts: [], kehikko: null })).toEqual({ epic: null, parts: [], kehikko: null })
    expect(placeName('/work/thesis', null)).toBe(placeName('/work/thesis', null))
    /* A host before spaces named only its one part: that heading names the second step. */
    const old = placeName('/work/thesis', { epic: 'thesis', parts: ['methods'], kehikko: null, partNames: ['Methods'] })
    expect(old).toContain('Methods')
  })
})

describe('a project whose folder is renamed while its session runs', () => {
  const ID = 'p-1111'
  const OTHER = 'p-2222'

  test('ids decide when both are known, whatever the paths say', () => {
    expect(sameProject({ projectPath: '/here', projectId: ID }, '/here', OTHER, () => null, () => true)).toBe(false)
    expect(sameProject({ projectPath: '/gone', projectId: ID }, '/new', ID, () => null, () => true)).toBe(true)
  })

  test('with no id asked: the same folder, or a gone folder whose new one names the run’s id', () => {
    expect(sameProject({ projectPath: '/p', projectId: null }, '/p', null, () => null, () => true)).toBe(true)
    expect(sameProject({ projectPath: '/gone', projectId: ID }, '/new', null, () => ID, () => false)).toBe(true)
    expect(sameProject({ projectPath: '/still', projectId: ID }, '/new', null, () => ID, () => true)).toBe(false)
    expect(sameProject({ projectPath: '/gone', projectId: null }, '/new', null, () => ID, () => false)).toBe(false)
  })

  test('a run in its worktree has not moved; one whose project was renamed has', () => {
    expect(movedWord({ projectPath: '/p', cwd: '/p-wt', folder: '/p-wt' }).moved).toBeNull()
    expect(movedWord({ projectPath: '/q', cwd: '/p', folder: null }).moved).toBe('/q')
    expect(runHome({ projectPath: '/p', folder: '/p-wt' })).toBe('/p-wt')
    expect(runHome({ projectPath: '/p' })).toBe('/p')
  })

  test('where a session runs that this module did not start, as the program said it', () => {
    expect(elsewhereOf({ kind: 'interactive', called: 'terminal', pid: 7, cwd: '/p', startedAt: 5, name: 'x' })).toEqual({ kind: 'interactive', called: 'terminal', pid: 7, cwd: '/p', since: 5, name: 'x' })
  })
})

describe('the Inbox rows', () => {
  test('a label is clipped with an ellipsis, never past its limit', () => {
    expect(clip('short', ACTIVITY_LABEL)).toBe('short')
    expect(clip('x'.repeat(200), ACTIVITY_LABEL)).toHaveLength(ACTIVITY_LABEL)
    expect(clip('x'.repeat(200), ACTIVITY_LABEL).endsWith('…')).toBe(true)
  })

  test('a finished turn: a stall the person saw is the plain item; background work is said', () => {
    const stalled = { state: 'attention' as const, event: STALLED_EVENT, label: 'x', detail: 'stalled', asks: null }
    expect(endOf({ turnEnd: null, seen: false, looking: new Set(), background: 0 }).detail).toBe('turn ended')
    expect(endOf({ turnEnd: null, seen: false, looking: new Set(), background: 2 }).detail).toBe('turn ended; 2 background tasks still running')
    expect(endOf({ turnEnd: stalled as never, seen: true, looking: new Set(), background: 0 }).event).toBeNull()
  })

  test('needs you only after a turn, and only while nobody has seen it', () => {
    const run = { state: 'needs-you', turned: true, settled: 'a', seen: false, looking: new Set() }
    expect(needsYou(run)).toBe(true)
    expect(needsYou({ ...run, seen: true })).toBe(false)
    expect(needsYou({ ...run, looking: new Set([1]) })).toBe(false)
    expect(needsYou({ ...run, turned: false, settled: null })).toBe(false)
    expect(needsYou({ ...run, state: 'working' })).toBe(false)
  })
})

describe('a pty is ended with everything it started', () => {
  test('its group is signalled, then the pty itself; neither throwing stops the other', () => {
    let killed = 0
    const pty: Pty = { pid: 0, write() {}, resize() {}, kill: () => void (killed += 1), onData() {}, onExit() {} }
    kill(pty)
    expect(killed).toBe(1)
    kill({ ...pty, kill: () => { throw new Error('gone') } })
  })
})
