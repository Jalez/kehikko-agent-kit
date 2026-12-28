// Run against the compiled package with bun dev/session-check.mjs. No agent or host needed.
import assert from 'node:assert/strict'
import { deliveriesOf, submission } from '../dist/serve/delivery.js'
import { hold } from '../dist/serve/sockets.js'
import { RunDecisions } from '../dist/run/run-decisions.js'
import { keepDecision, pendingDecisions } from '../dist/run/decisions.js'

const loops = deliveriesOf(() => [{key:'a'}, {key:'b'}], key => key, list => ({
  tick: async () => { assert.deepEqual(list(), [{key:'a'}]); return 1 },
  look: async () => list().length,
}))
assert.equal(await loops.tick('a'), 1)
assert.equal(await loops.tick('missing'), 0)
assert.equal(await loops.look(), 2)
assert.equal(await submission(() => false), 'rejected')
assert.equal(await submission(() => { throw Error('disconnected') }), 'unknown')
assert.equal(await submission(report => {
  queueMicrotask(() => { report('submitted'); report('unknown') })
  return true
}), 'submitted')

for (const disconnect of [true, false]) {
  const opening = Promise.withResolvers()
  const typed = []
  let detached = 0
  const socket = hold({open: () => true}, {
    opening: () => ({}), open: () => opening.promise,
    detach: () => detached++, type: (_, text) => typed.push(text),
  }, assert.fail)
  socket.heard('ticket')
  socket.heard('{"d":"early"}')
  if (disconnect) socket.gone()
  opening.resolve({})
  await opening.promise
  socket.heard('raw input')
  socket.heard('{"d":"late"}')
  socket.gone()
  socket.gone()
  assert.equal(detached, 1)
  assert.deepEqual(typed, disconnect ? [] : ['early', 'late'])
}

const record = {}
const run = { projectPath: 'p', settled: null }
const decisions = new RunDecisions({
  module: 'test', now: () => 10, changed() {},
  owner: token => token === 'owner' ? {project:'p', session:'s'} : undefined,
  resolve: (_, session, edit) => { assert.equal(session, 's'); edit(record) },
  keepDecision: (_, session, question) => {
    assert.equal(session, 's')
    assert.ok(keepDecision(record, {id:question.id, at:question.at, ...question.asks}))
  },
})
const ids = ['First?', 'Second?'].map(label => decisions.askDecision(run, {label, state:'attention', event:'needs-decision', detail:'', asks:{text:label, choices:[]}}))
assert.deepEqual(record, {})
run.settled = 's'
decisions.fileQuestions(run)
decisions.fileQuestions(run)
const reply = [{from:{person:true, session:null}, to:{session:{module:'test', session:'s'}},
  answerItem:{module:'test', id:'s:decision:' + ids[0]}, body:'yes'}]
decisions.received('switched', reply)
assert.deepEqual(pendingDecisions(record).map(q => q.id), ids)
decisions.received('owner', reply)
assert.deepEqual(pendingDecisions(record).map(q => q.id), [ids[1]])
decisions.command('p', 's', 'cancel ' + ids[1].slice(0,8))
assert.deepEqual(pendingDecisions(record), [])
