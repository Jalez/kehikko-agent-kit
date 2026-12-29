import { expect, test } from 'bun:test'
import { retainedRecord, sessionDeletion } from '../src/serve/session-deletion.ts'
import { deleteExtra } from '../src/serve/delete-extra.ts'
import type { SessionEntry } from '../src/record/model.ts'
import { chatDecision, decisionRows, inboxDecisions } from '../src/run/decision-commands.ts'
import { decisionItem, keepDecision, pendingDecisions } from '../src/run/decisions.ts'

const saved = (): SessionEntry => ({ label: 'saved', added: '', lastActive: null })

test('preview never forgets and confirmation rechecks pending decisions and activity', async () => {
  const entry = saved()
  const actions: string[] = []
  let live: { state: string; label: string } | undefined
  const port = sessionDeletion({
    program: 'Test',
    readPlaces: () => ({ ok: true, value: { sessions: { extra: entry } } }),
    sessionsAt: () => ['extra'], ownOf: () => null,
    find: () => live, sessions: async () => [],
    disconnect() { actions.push('disconnect'); return { ok: true } },
    wouldForget: () => ({ removed: [], left: ['file'] }),
    async forget() { actions.push('forget'); return { removed: [], left: ['file'] } },
  })
  const ask = (confirm = false) => deleteExtra(port, { projectPath: '/', key: 'p', session: 'extra', confirm })
  entry.stated = { state: 'needs-you', since: 1 }
  expect((await ask()).outcome).toBe('ask')
  live = { state: 'needs-you', label: 'prompt' }
  expect((await ask(true)).outcome).toBe('refused')
  live = undefined
  keepDecision(entry, { id: 'question', at: 1, text: 'Keep?', choices: [] })
  expect((await ask(true)).outcome).toBe('refused')
  delete entry.decision
  expect((await ask(true)).outcome).toBe('refused')
  chatDecision(entry, 'cancel question', 2)
  entry.working = 'yesterday'
  expect((await ask(true)).outcome).toBe('refused')
  expect(actions).toEqual([])
  live = { state: 'idle', label: 'current' }
  expect(await port.title('/', 'extra')).toBe('current')
  entry.customName = 'Edited'
  expect(await port.title('/', 'extra')).toBe('Edited')
  expect((await ask(true)).outcome).toBe('deleted')
  expect(actions).toEqual(['disconnect', 'forget'])
})

test('closed IDs disambiguate stale replies and a stamped answer closes only its target', () => {
  const entry = saved()
  const add = (id: string) => keepDecision(entry, { id, at: 1, text: 'Same?', choices: [] })
  add('12345678-a')
  expect(chatDecision(entry, 'reply 12345678 yes', 2)).toBeTruthy()
  add('12345678-b')
  add('separate')
  expect(chatDecision(entry, 'reply 12345678 stale', 3)).toBeNull()
  const answer = (id: string) => inboxDecisions('m', entry, 's', [{
    from: { person: true, session: null }, to: { session: { module: 'm', session: 's' } },
    answerItem: { module: 'm', id: decisionItem('s', id) }, body: 'ok',
  } as Parameters<typeof inboxDecisions>[3][number]], 4)
  expect(answer('12345678-a')).toBe(false)
  expect(answer('12345678-b')).toBe(true)
  expect(pendingDecisions(entry).map(one => one.id)).toEqual(['separate'])
  expect(decisionRows('m', entry, '/', 's', undefined, 5).map(row => row.state)).toEqual(['done', 'done', 'attention'])
})

test('retained files are resolved again after disconnect', async () => {
  let file = 'first'
  const port = retainedRecord(async (path, id) => [path + id + '/' + file])
  expect(await port.wouldForget('/', 'extra')).toEqual({ removed: [], left: ['/extra/first'] })
  file = 'second'
  expect(await port.forget('/', 'extra')).toEqual({ removed: [], left: ['/extra/second'] })
})

for (const change of ['moved', 'own', 'decision'] as const) {
  test(`confirmed deletion refuses a conversation changed during title lookup (${change})`, async () => {
    const actions: string[] = []
    let changed = false
    const result = await deleteExtra({
      program: 'Test',
      place: () => changed && change === 'moved' ? null : {
        sessions: ['extra'], own: changed && change === 'own' ? 'extra' : null,
      },
      async title() { changed = true; return 'Extra' },
      doing: () => null,
      decisionWaiting: () => changed && change === 'decision',
      wouldForget: () => ({ removed: [], left: [] }),
      disconnect() { actions.push('disconnect'); return { ok: true } },
      async forget() { actions.push('forget'); return { removed: [], left: [] } },
    }, { projectPath: '/', key: 'p', session: 'extra', confirm: true })
    expect(result.outcome).toBe('refused')
    expect(actions).toEqual([])
  })
}
