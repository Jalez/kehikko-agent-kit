import { expect, test } from 'bun:test'
import { QuestionWakes } from '../src/serve/answer-wake.ts'
import { deliverySessions } from '../src/serve/delivery.ts'
import { sessionServers } from '../src/serve/sockets.ts'

test('excluded identities cannot return as sleeping sessions, even with a pending decision', () => {
  const aliases = ['isolated', 'opened', 'settled', 'switched']
  const sessions = Object.fromEntries([...aliases, 'answer'].map(token =>
    [token, { token, added: new Date(0).toISOString(), decision: { at: 1 } }]))
  const answersOnly = new Set(['obsolete'])
  const asleep = new Set(['obsolete'])
  const result = deliverySessions({
    runs: [{ what: 'session', id: 'opened', settled: 'settled', ended: false, rested: false,
      projectPath: '/', token: 'live', owned: true, joined: null }],
    held: new Set(['isolated']),
    reserve: (_, held) => held.add('switched'),
    eligible: () => false,
    state: () => 'idle',
    settings: () => ({ wakeOnMessages: true, actOnMessages: true }),
    projects: ['/'], read: () => ({ ok: true, value: { sessions } }),
    place: () => ({}), asleep, remember: id => asleep.add(id),
    answersOnly, wakes: new QuestionWakes(), unviewed: new Map(), since: () => 2,
  })
  expect(result.map(one => one.key)).toEqual(['answer'])
  expect([...answersOnly]).toEqual(['answer'])
  expect([...asleep]).toEqual(['answer'])
})

test('the built socket binds the actual port without opening a session at startup', () => {
  let opened = false
  const runs = {
    port: () => 0, detach() {}, type() {}, look() {}, command: () => true as const, resize() {},
  }
  const server = sessionServers('test', '/session', () => ({ ok: true }), () => runs,
    () => ({}), async () => { opened = true; return {} })
  const { sockets } = server.sessionSockets(() => 1234, () => {})
  expect(runs.port()).toBe(1234)
  expect(sockets.paths).toEqual(['/session'])
  expect(opened).toBe(false)
})
