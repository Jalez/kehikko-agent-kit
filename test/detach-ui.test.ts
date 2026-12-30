import { recoveryScope } from '../src/page/recovery.js'
import { expect, test } from 'bun:test'
import { createElement as h, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { AttachmentChoices, DetachRows, detachmentFor } from '../src/page/others-here.js'

const render = (listing: ComponentProps<typeof DetachRows>['listing'], recovery?: ComponentProps<typeof DetachRows>['recovery']) =>
  renderToStaticMarkup(h(DetachRows, {
    listing, recovery,
    Button: ({ title, children }) => h('button', { title }, children),
    detach: async () => {},
  }))

test('an absent or missing attachment can be detached without a terminal', () => {
  for (const sessions of [[], [{ id: 'a', label: 'Lost', missing: true }]]) {
    const html = render({ attached: ['a'], sessions })
    expect(html).toContain('Detach a and keep history')
    expect(html).toContain('unavailable here')
    expect(html).not.toContain('Delete')
  }
})

test('conflicts offer both IDs, stale rows exclude tasks and the healthy attachment', () => {
  const sessions = [{ id: 'a', label: 'Same' }, { id: 'b', label: 'Same' }, { id: 'job', label: '', task: true }]
  for (const attached of [['a', 'b'], []]) {
    const html = render({ sessions, attached })
    expect(html).toContain('Detach a and keep history')
    expect(html).toContain('Detach b and keep history')
    expect(html).not.toContain('job')
  }
  expect(render({ sessions, attached: ['job'] })).toContain('Detach job and keep history')
  const html = render({ sessions, attached: ['a'] })
  expect(html).not.toContain('Detach a and keep history')
  expect(html).toContain('Detach b and keep history')
})

test('row and header detach clear state only after the server accepts the exact place and ID', async () => {
  const cleared: string[] = []
  const detach = detachmentFor({ projectPath: '/project', key: 'space' }, async (...args) => {
    expect(cleared).toEqual([])
    if (args[2] === 'failed') throw new Error('refused')
    expect(args).toEqual(['/project', 'space', 'ok'])
  }, id => cleared.push(id))
  await expect(detach('failed')).rejects.toThrow('refused')
  expect(cleared).toEqual([])
  await detach('ok')
  expect(cleared).toEqual(['ok'])
})

test('a refused or stalled restore offers detach until the exact session is live', () => {
  const listing = { sessions: [{ id: 'a', label: 'Saved' }], attached: ['a'] }
  expect(render(listing, { live: null, stale: null })).toContain('Detach a and keep history')
  expect(render(listing, { live: 'a', stale: null })).not.toContain('Detach a and keep history')
  const stale = render({ sessions: [], attached: [] }, { live: null, stale: { id: 'old', clear() {} } })
  expect(stale).toContain('Clear saved selection')
  expect(stale).not.toContain('Detach old')
})

test('conflict identifies current and own without selecting it or offering unavailable rows', () => {
  const html = renderToStaticMarkup(h(AttachmentChoices, {
    listing: { attached: ['a', 'b', 'gone'], current: 'b', own: 'b',
      sessions: [{ id: 'a', label: 'History', task: true }, { id: 'b', label: 'History' }] },
    keep: () => { throw new Error('No automatic choice') },
  }))
  expect(html).toContain('Current · Own')
  expect(html).toContain('All histories will be kept')
  expect(html.match(/disabled=/g)).toHaveLength(2)
  expect(html.match(/Keep attached/g)).toHaveLength(1)
})

test('three identical labels give one detach per ID and Keep only for usable personal history', () => {
  const attached = ['first', 'second', 'third']
  for (const allTasks of [true, false]) {
    const html = renderToStaticMarkup(h(DetachRows, {
      listing: { attached, sessions: attached.map((id, i) => ({
        id, label: 'Same project', task: allTasks || i === 0, missing: i === 2,
      })) },
      Button: ({ title, children }) => h('button', { title }, children),
      detach: async () => {}, requestDetach() {}, requestKeep() {}, resume() {},
    }))
    for (const id of attached) expect(html.split('Detach ' + id + ' and keep history')).toHaveLength(2)
    expect(html.match(/Keep attached/g) ?? []).toHaveLength(allTasks ? 0 : 1)
    expect(html).not.toContain('Resume')
    expect(html).not.toContain('Choose one conversation')
  }
})

test('reordering preserves confirmation while changes to its target invalidate it', () => {
  const sessions = [{ id: 'a' }, { id: 'b' }]
  const listing = { sessions, attached: ['a', 'b'] }
  const scope = recoveryScope('here', listing)
  expect(recoveryScope('here', { sessions: sessions.slice().reverse(), attached: ['b', 'a'] })).toBe(scope)
  expect(recoveryScope('away', listing)).not.toBe(scope)
  expect(recoveryScope('here', { ...listing, attached: ['a'] })).not.toBe(scope)
  for (const row of [{ id: 'c' }, { id: 'b', missing: true }, { id: 'b', task: true }])
    expect(recoveryScope('here', { ...listing, sessions: [{ id: 'a' }, row] })).not.toBe(scope)
})
