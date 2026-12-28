import { expect, test } from 'bun:test'
import { SessionOpener } from '../src/run/open.ts'
import { sessionDoors } from '../src/serve/session-doors.ts'

const place = { epic: null, parts: [], kehikko: null }
const viewer = { say() {}, output() {}, close() {} }
const request = { session: 'one', projectPath: '/project', place, cols: 80, rows: 24 }
const run = { joined: null, owned: true, copyOf: null, settled: 'one' }

test('a concurrent resume shares lookup and launch but attaches both viewers', async () => {
  const opener = new SessionOpener<typeof run>()
  const events: string[] = []
  const port: Parameters<typeof opener.open>[2] = {
    CLOSED: { refused: 1, orphaned: 2 },
    projectRoot: value => ({ ok: true, value }),
    readPlaces: () => ({ ok: false, error: 'unavailable' }),
    placeKey: () => 'here',
    know() {},
    find: () => null,
    topOf: async () => { events.push('lookup'); return null },
    claim: () => true,
    remember() {},
    attach: (_run, _viewer, _cols, _rows, how) => events.push(how),
    newId: () => 'fresh',
    start: async () => { events.push('launch'); return run },
  }
  await Promise.all([opener.open(request, viewer, port), opener.open(request, viewer, port)])
  expect(events).toEqual(['lookup', 'launch', 'resumed', 'attached'])
  const switched = { ...port, find: () => ({ ...run, switchedTo: 'other' }) }
  expect(await opener.open(request, viewer, switched)).toMatchObject({ code: 1 })
  expect(events).toHaveLength(4)
})

test('assignment forwards exactly the reviewed set and refuses a stale change without notifying viewers', async () => {
  const expected = ['one', 'two']
  const result = await sessionDoors('POST', '/api/assign', new URLSearchParams(), {
    session: 'two', key: 'here', projectPath: '/project', own: true, replace: expected,
  }, {
    isId: id => id === 'two',
    readPlaceKey: key => key === 'here' ? place : null,
    projectRoot: () => ({ ok: false }),
    assign: (project, target, id, options) => {
      expect([project, target, id, options]).toEqual(['/project', place, 'two', { own: true, replace: expected }])
      return { ok: false, error: 'stale' }
    },
    detach: () => { throw Error('unexpected detach') },
    theRuns: () => { throw Error('unexpected notification') },
  })
  expect(result).toEqual({ status: 400, body: { ok: false, error: 'stale' } })
})
