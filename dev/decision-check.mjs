// Replay the shipped kit with an in-memory session, terminal and transcript.
import 'kehikot-module-protocol/testing/setup'
import assert from 'node:assert/strict'
import { Viewers } from '../dist/run/viewers.js'
import { Watch } from '../dist/run/watch.js'
import { itemSession, asksLive } from '../dist/page/conversations.js'
import { readDecisions, pendingDecisions, decisionItem, keepDecision, closeDecision } from '../dist/run/decisions.js'

const question = { at: 1, text: 'Which?', choices: ['A', 'B'] }
let entry = { decision: question }
const pending = () => pendingDecisions(entry).map(one => one.id)
const [legacy] = pending()
const extras = new Map()
const port = {
  now: () => 10, readiness: () => null, escapedEnter: () => false,
  become: (run, state) => { run.state = state },
  mark: (_, id, edit) => { assert.equal(id, 's'); edit(entry); return { ok: true } },
  markAll: (_, edits) => { edits.get('s')?.(entry); return { ok: true } },
  read: () => ({ ok: true, value: { sessions: { s: entry } } }),
  settled: () => 's', entryOf: () => entry, transcript: () => 'fixture',
  stat: () => ({ size: 40, mtimeMs: 9 }), tail: () => 'Another task', lastPrompt: () => 9,
  cutOffs: () => [], rows: () => pending().map(id => ({ id: decisionItem('s', id) })),
  recount() {}, changed() {},
}
const viewers = new Viewers(port, {})
const keys = []
const run = {
  what: 'session', projectPath: 'p', settled: 's', state: 'working',
  prompt: { chars: 0, sentAt: 0 }, pty: { write: key => keys.push(key) },
}
for (const id of ['one', 'two']) {
  run.decision = { id, at: 1, asks: question }
  viewers.keepDecision('p', 's', run.decision)
}
viewers.type(run, 'Another task')
viewers.type(run, '\r')
viewers.answered(run)
viewers.keepDecision('p', 's', null)
assert.equal(run.decision.id, 'two')
assert.deepEqual(pending(), [legacy, 'one', 'two'])

// A real permission still takes a key, even with outstanding decisions.
port.answersWithoutEnter = true
run.state = 'needs-you'
viewers.type(run, '\x1b')
assert.equal(run.state, 'needs-you')
viewers.type(run, 'y')
assert.equal(run.state, 'working')
assert.equal(keys.at(-1), 'y')
assert.equal(run.prompt.chars, 0)

const restart = () => { entry = readDecisions(JSON.parse(JSON.stringify(entry))) }
restart()
const watch = new Watch(port, { extras })
await watch.readCutOffs('p', true)
assert.deepEqual(pending(), [legacy, 'one', 'two'])
// A later background turn writes a notice, with no newer person prompt.
port.stat = () => ({ size: 90, mtimeMs: 10 })
port.tail = () => 'Background job finished'
port.lastPrompt = () => Number.NaN
entry.stated = { state: 'finished', since: 10 }
await watch.readCutOffs('p', true)
assert.deepEqual(pending(), [legacy, 'one', 'two'])
assert.equal(extras.get('p').length, 3)
for (const { id } of [...extras.get('p'), { id: 's:decision' }]) {
  assert.equal(itemSession(id), 's')
  assert.equal(asksLive(id), false)
}
assert.equal(asksLive('s'), true)
const answer = { kind: 'answered', answer: 'B', at: 11 }
assert.equal(closeDecision(entry, 'unknown', answer), false)
assert.equal(closeDecision(entry, 'two', answer), true)
assert.equal(entry.decision.id, 'one')
assert.equal(closeDecision(entry, 'two', answer), false)
assert.equal(keepDecision(entry, { ...question, id: 'two' }), false)
const replacement = { kind: 'superseded', by: 'one', at: 12, confirmed: true }
assert.equal(closeDecision(entry, legacy, { ...replacement, confirmed: false }), false)
assert.equal(closeDecision(entry, legacy, { ...replacement, by: 'two' }), false)
assert.equal(closeDecision(entry, legacy, replacement), true)
const cancel = { kind: 'cancelled', at: 13 }
assert.equal(closeDecision(entry, 'one', cancel), true)
assert.equal(entry.decision, undefined)
entry.decision = question // stale compatibility mirror
restart()
assert.deepEqual(pending(), [])
assert.deepEqual(entry.decisions.map(one => one.closed), [replacement, cancel, answer])
