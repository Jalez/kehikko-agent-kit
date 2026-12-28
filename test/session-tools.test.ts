import { expect, test } from 'bun:test'
import { placeKeys } from '../src/page/place.ts'
import type { Places } from '../src/record/model.ts'
import { sessionRecords } from '../src/record/sessions.ts'
import { sessionListing, type SessionRun, type MeterReading, type Transcript } from '../src/serve/session-listing.ts'
import { sessionTools } from '../src/serve/session-tools.ts'

function fixture() {
  const keys = placeKeys('kehikot.test')
  const key = keys.placeKey({ epic: 'work', parts: [] })
  const value: Places = { version: 1, places: {}, sessions: {} }
  const readPlaces = () => ({ ok: true as const, value })
  const unexpected = (): never => { throw Error('unexpected access') }
  const record = {
    ...sessionRecords('kehikot.test', { readPlaces, change: unexpected }),
    readPlaces, projectRoot: () => ({ ok: true as const, value: '/project' }),
  }
  const moved = {
    id: 'initial', settled: 'current', key: 'old', projectPath: '/project', projectId: null,
    label: 'moved', startedAt: 1, state: null, stateSince: 1, joined: null, copyOf: null,
  }
  const told: string[] = []
  const runs = {
    sessions: () => [moved, { ...moved, settled: 'foreign', projectPath: '/other' }],
    know() {}, claim() {}, settle: unexpected, running: async () => ({ known: true as const, active: [] }),
    others: () => ({ background: null, open: null }), sighted: unexpected, contextOf: async () => null,
    tellFinished(token: string) { told.push(token); return 'done' },
    tellAdopted: unexpected, tellVouched: unexpected, toldNothing: unexpected,
    actsOnMessages: () => false, received: unexpected,
  }
  const program = {
    name: 'Test', sessions: async () => [], find: () => ({ file: null, looked: [], usual: [] }),
    supports: unexpected, install: () => ({ line: '', lands: '' }),
  }
  const view = sessionListing<SessionRun, Transcript, MeterReading, typeof runs, typeof program>(
    { theRuns: () => runs, sameProject: (run, root) => run.projectPath === root },
    { home: () => '', headOf: id => id }, record, keys, program, () => '',
    { contextWords: unexpected, costSaid: unexpected, percentOf: unexpected },
    { windowField: 'windowFromTest', keyNow: () => key, title: () => undefined },
  )
  const mcp = sessionTools(view, () => runs, { ID: 'kehikot.test', VERSION: '1' },
    { MANIFEST: {}, ok: body => ({ status: 200, body }) }, 'test', {
      adopt: '', details: '', guard: { scope: 'tools', blocked: token => token === 'switched', message: 'blocked' },
    })
  return { mcp, told, view, key }
}

test('moved conversations follow their current key and settled id only in their project', async () => {
  const { view, key, mcp } = fixture()
  const page = await view.listing('/project', key)
  expect(page.ok && page.sessions.map(row => row.id)).toEqual(['current'])
  const reply = await mcp({ method: 'tools/call', params: { name: 'sessions', arguments: { project: '/project', place: { space: ['work'] } } } })
  expect(JSON.stringify(reply.body)).toContain('current')
  expect(JSON.stringify(reply.body)).not.toContain('foreign')
})

test('the door token takes precedence over an argument and a switched terminal cannot signal completion', async () => {
  const { mcp, told } = fixture()
  const params = { name: 'tell_finished', arguments: { event: 'done', placeToken: 'a'.repeat(32) } }
  expect((await mcp({ method: 'tools/list' }, 'switched')).body).toMatchObject({ result: { tools: [] } })
  expect((await mcp({ method: 'tools/call', params }, 'switched')).body).toMatchObject({ result: { isError: true } })
  expect(told).toEqual([])
  await mcp({ method: 'tools/call', params }, 'original')
  await mcp({ method: 'tools/call', params })
  expect(told).toEqual(['original', 'a'.repeat(32)])
})
