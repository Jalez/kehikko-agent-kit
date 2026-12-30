import { expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { conversationActions, type RowPress } from '../src/page/conversation-actions.ts'
import { DISCONNECT, NEW, VIEW, viewHeader } from '../src/page/conversations.ts'
import { verifiedOption } from '../src/serve/session-doors.ts'

const rows = ['current', 'old', 'busy'].map(id => ({
  id, label: 'Same title', lastActive: null, running: id !== 'old',
  state: id === 'busy' ? 'working' as const : 'finished' as const,
}))
const at = { projectPath: '/project', key: 'space' }
const nonce = createHash('sha256').update(JSON.stringify([at.projectPath, at.key])).digest('hex') + '-random'
function fixture() {
  const calls: unknown[] = []
  const actions = conversationActions({
    at, rows, refresh: () => calls.push('refresh'),
    api: { async rename(...args) { calls.push(args) } },
    async detach(...args) { calls.push(args) },
  }, { current: false }, nonce)
  const item = viewHeader({ rows, own: 'current', viewing: 'current', now: 0, optionAction: actions.option })[0]
  if (item?.kind !== 'switch') throw Error('chooser missing')
  const press = (value: string): RowPress => ({
    item: VIEW, value, optionAction: 'delete', pass: 'pass', token: item.options.find(one => one.id === value)?.token,
  })
  return { calls, actions, item, press }
}

test('real rows have inline controls, no disconnect-current or action on New', () => {
  const { item } = fixture()
  expect(item.value).toBe('current')
  expect(item.options.map(one => one.id)).toEqual(['current', 'old', 'busy', NEW])
  expect(item.options.some(one => one.id === DISCONNECT)).toBe(false)
  for (const row of item.options.slice(0, 2)) {
    expect(row.edit?.text).toBe('Same title')
    expect(row.remove?.confirm).toContain('history will be kept')
  }
  expect(item.options[2]?.remove).toBeUndefined()
  expect(item.options[3]?.token).toBeUndefined()
})

test('delete targets only the historical id, refuses duplicate and stale presses', async () => {
  const { actions, calls, press } = fixture()
  const old = press('old')
  expect(actions.handles({ item: VIEW, value: 'old' })).toBe(false)
  for (const p of [press('busy'), press(NEW), { ...old, value: 'current' }, { ...old, pass: undefined }, { ...old, token: 'stale' }]) {
    expect(actions.handles(p)).toBe(true)
    expect(await actions.press(p)).not.toBe(true)
  }
  expect(calls).toEqual([])
  const pending = actions.press(old)
  expect(await actions.press(press('current'))).not.toBe(true)
  expect(await pending).toBe(true)
  expect(await actions.press(old)).not.toBe(true)
  expect(calls).toEqual([['old', { pass: 'pass', token: old.token }]])
})

test('rename validates text and propagates the exact place, id and pass', async () => {
  const { actions, calls, press } = fixture()
  const edit = { ...press('current'), optionAction: 'edit' as const }
  for (const text of [' ', 'a\nb', 'a'.repeat(201)]) expect(await actions.press({ ...edit, text })).not.toBe(true)
  expect(await actions.press({ ...edit, text: 'Name' })).toBe(true)
  expect(calls).toEqual([['/project', 'space', 'current', 'Name', { pass: 'pass', token: edit.token }], 'refresh'])
})

test('a person’s one-time option proof binds module, place, action, id and name', async () => {
  const { press } = fixture()
  const proof = { ...press('old'), module: 'test', person: true, optionAction: 'edit', text: 'Name' }
  const body = { ...at, session: 'old', label: 'Name', token: proof.token }
  expect(await verifiedOption(proof, 'test', 'edit', body)).toBe(true)
  for (const change of [{ person: false }, { module: 'wrong' }, { item: 'other' }, { value: 'current' }, { text: 'changed' }, { optionAction: 'delete' }]) {
    expect(await verifiedOption({ ...proof, ...change }, 'test', 'edit', body)).toBe(false)
  }
  for (const change of [{ projectPath: '/other' }, { key: 'elsewhere' }, { token: 'changed' }]) {
    expect(await verifiedOption(proof, 'test', 'edit', { ...body, ...change })).toBe(false)
  }
})

test('active Delete leaves the owner and most recent survivor for explicit selection', async () => {
  const { afterDetach } = await import('../src/page/sessions-core.ts')
  const { openStep } = await import('../src/page/open-step.ts')
  const { actions, calls, press } = fixture()
  const current = press('current')
  expect(await actions.press(current)).toBe(true)
  expect(calls).toEqual([['current', { pass: 'pass', token: current.token }]])
  const listing = { sessions: rows.slice(1), program: { found: true, lacks: false } }
  expect(openStep({ ...listing, own: null }).do).toBe('unavailable')
  for (const place of [{ attached: ['old'], own: 'old' }, { own: 'old' }]) {
    const step = openStep({ ...listing, ...place })
    expect(afterDetach(step, false)).toEqual({ do: 'open', session: 'old' })
    expect(afterDetach(step, true)).toBeNull()
  }
  expect(afterDetach(openStep({ ...listing, sessions: [] }), true)).toEqual({ do: 'open', session: null })
})

test('no terminal selected offers New and surviving rows without opening either', async () => {
  const { headerPress } = await import('../src/page/sessions-press.ts')
  const { NOT_CONNECTED } = await import('../src/page/conversations.ts')
  const survivors = rows.slice(1)
  const item = viewHeader({ rows: survivors, own: 'old', viewing: null, choosing: true, now: 0 })[0]
  if (item?.kind !== 'switch') throw Error('chooser missing')
  expect(item.value).toBe(NOT_CONNECTED)
  expect(item.options.map(one => one.id)).toEqual(['old', 'busy', NOT_CONNECTED, NEW])
  const opened: string[] = []
  const choose = (value: string, closed = false) => headerPress(VIEW, value, {
    ids: { view: VIEW, fresh: NEW, disconnect: DISCONNECT, notConnected: NOT_CONNECTED, told: 'told', makeOwn: 'own' },
    session: null, rows: survivors, placed: closed, closed, at: true, toggles: [],
    canSet: false, canTell: false, canAssign: false,
    open: id => opened.push(id), openNew: () => opened.push(NEW),
    disconnect() {}, set() {}, tell() {}, makeOwn() {},
  })
  choose(item.value)
  choose('current')
  expect(opened).toEqual([])
  choose('old')
  choose(NEW)
  choose(NEW, true)
  expect(opened).toEqual(['old', NEW, NEW])
})

test('cancel sends no press and leaves the same row available for edit', async () => {
  const { item, actions, calls, press } = fixture()
  expect(item.options[1]?.remove?.confirm).toBeTruthy()
  expect(calls).toEqual([])
  const edit = { ...press('old'), optionAction: 'edit' as const, text: 'Updated' }
  expect(await actions.press(edit)).toBe(true)
  expect(await actions.press(press('old'))).not.toBe(true)
  expect(calls).toEqual([['/project', 'space', 'old', 'Updated', { pass: 'pass', token: edit.token }], 'refresh'])
})
