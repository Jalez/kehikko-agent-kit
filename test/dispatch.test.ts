import { expect, test } from 'bun:test'
import { dispatch } from '../src/serve/dispatch.ts'

function fixture() {
  const calls: string[] = []
  const unexpected = (): never => { throw Error('unexpected provider call') }
  const { answer, stream } = dispatch({
    ID: 'test', VERSION: '1', WHERE: '', TICKET: 'page', PLACE_TOKEN: /^place$/, DELIVER_PATH: '/api/deliver',
    skillAt: () => null, mcp: unexpected, settings: () => null,
    isId: id => id === 'id', readPlaceKey: () => ({ epic: null, parts: [], kehikko: null }),
    projectRoot: () => ({ ok: true, value: '/project' }),
    assign: unexpected, detach: () => ({ ok: true }), validateReplacement: true, refreshOnDetach: true,
    theRuns: () => ({
      end: unexpected, restartIn: unexpected, show: unexpected, doorsChanged: unexpected,
      restartEnds: unexpected, recordedPlace: unexpected, toldFor: unexpected,
      recorded: () => calls.push('recorded'), told: () => calls.push('told'),
      guard: async (id, ticket) => { calls.push(id + '/' + ticket); return 'unknown' },
      feeds: () => () => calls.push('closed'), subscribe: () => () => calls.push('stopped'),
    }),
    saidVars: () => ({}), listing: unexpected, isKehikkoKey: (key): key is string => typeof key === 'string',
    rekey: unexpected, readSettings: unexpected, here: unexpected, context: unexpected,
    state: ({ ticket }) => ticket === 'secret', deliver: unexpected,
    pageDoor: () => { calls.push('page'); return null },
    deleteConversation: async (_project, _key, _id, confirm, reviewed) => {
      calls.push(String(reviewed))
      return { outcome: confirm ? 'deleted' : 'review' }
    },
  })
  const post = (path: string, ticket: string | null, extra = {}) =>
    answer('POST', '/api/' + path, new URLSearchParams('session=id'), { session: 'id', key: 'key', ...extra }, ticket)
  return { calls, post, stream }
}

test('session secrets, retrying guards and page tickets remain separate', async () => {
  const { post, calls } = fixture()
  expect((await post('state', 'page'))?.status).toBe(403)
  expect((await post('state', 'secret'))?.status).toBe(204)
  expect((await post('guard', 'secret'))?.status).toBe(503)
  for (const path of ['end', 'delete-other', 'assign', 'rename', 'detach', 'settings', 'custom']) {
    expect((await post(path, 'secret'))?.status).toBe(403)
  }
  expect(calls).toEqual(['id/secret'])
  expect((await post('custom', 'page'))?.status).toBe(404)
  expect(calls.at(-1)).toBe('page')
})

test('strict replacement and reviewed deletion notify only after successful changes', async () => {
  const { post, calls } = fixture()
  for (const extra of [{ replace: ['id'] }, { own: true, replace: ['invalid'] }, { own: true, replace: 'id' }]) {
    expect((await post('assign', 'page', extra))?.status).toBe(400)
  }
  expect((await post('rename', 'page', { label: 'No proof' }))?.status).toBe(403)
  expect((await post('detach', 'page', { token: 'unverified' }))?.status).toBe(403)
  await post('detach', 'page')
  await post('delete-other', 'page')
  await post('delete-other', 'page', { confirm: true, reviewed: 'review-token' })
  expect(calls).toEqual(['recorded', 'undefined', 'review-token', 'told'])
})

test('feed prefers the header and releases both subscriptions', () => {
  const { stream, calls } = fixture()
  const open = (ticket: string | null) => stream('GET', '/api/feed', new URLSearchParams('ticket=page&page=one'), () => {}, ticket)
  expect(open('wrong')).toMatchObject({ reply: { status: 403 } })
  const feed = open(null)
  if (!feed || !('close' in feed)) throw Error('feed refused')
  feed.close()
  expect(calls).toEqual(['stopped', 'closed'])
})
