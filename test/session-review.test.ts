import { expect, test } from 'bun:test'
import { deletionFor } from '../src/page/others-here.ts'

test('confirmation forwards the exact review and refreshes after stale refusal and deletion', async () => {
  const calls: unknown[] = []
  let refreshes = 0
  let snapshot = '[{"text": "first"}]'
  const ask = deletionFor({ projectPath: '/project', key: 'space' }, async (project, key, session, confirm, reviewed) => {
    calls.push([project, key, session, reviewed])
    if (!confirm) return { outcome: 'ask', lost: 'question', reviewed: snapshot }
    return reviewed === snapshot ? { outcome: 'deleted', said: 'Deleted' } : { outcome: 'refused', why: 'Changed' }
  }, () => refreshes++)
  const first = await ask('other', false)
  if (first.outcome !== 'ask') throw Error('Missing review')
  expect(refreshes).toBe(0)
  snapshot = '[{"text":"new"}]'
  expect((await ask('other', true, first.reviewed)).outcome).toBe('refused')
  expect(calls[1]).toEqual(['/project', 'space', 'other', '[{"text": "first"}]'])
  expect(refreshes).toBe(1)
  const next = await ask('other', false)
  if (next.outcome !== 'ask') throw Error('Missing fresh review')
  expect((await ask('other', true, next.reviewed)).outcome).toBe('deleted')
  expect(refreshes).toBe(2)
})

test('an absent delete capability refuses without refreshing', async () => {
  const ask = deletionFor({ projectPath: '/project', key: 'space' }, undefined, () => { throw Error('unexpected refresh') })
  expect((await ask('other', false)).outcome).toBe('refused')
})
