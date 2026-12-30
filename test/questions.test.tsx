import { headerItemsSchema } from 'kehikot-module-protocol'
import { chatControls } from '../src/page/footer.ts'
import { expect, spyOn, test } from 'bun:test'
import * as pageState from '../src/page/sessions-page-state.ts'
import { SessionsPage } from '../src/page/sessions-page.ts'
import { renderToStaticMarkup } from 'react-dom/server'
import { Questions } from '../src/page/questions.tsx'
import { chatDecision, decisionRows } from '../src/run/decision-commands.ts'
import { pendingDecisions, type DecisionRecord } from '../src/run/decisions.ts'

test('only current pending questions appear, with no command or identifier', () => {
  const entry = { decision: { at: Date.now() - 120000, text: 'Which folder?', choices: ['A', 'B'] } }
  const rows = decisionRows('m', entry, '/', 's', undefined, Date.now())
  const items = [...rows, ...decisionRows('m', entry, '/', 'other', undefined, Date.now())]
  const html = renderToStaticMarkup(<Questions session="s" ready items={items} />)
  expect(html).toContain('Questions for you (1)')
  expect(html).toContain('Reply to Which folder?')
  expect(html).toContain('2 min ago')
  expect(html).toContain('out of date')
  expect(html).not.toMatch(/legacy-|In chat|&lt;answer/)
})

test('full reply IDs address just the selected record, including legacy questions', () => {
  for (const id of ['12345678-abcdef', 'legacy-1']) {
    const entry: DecisionRecord = { decisions: [id, 'other'].map(id => ({ id, text: 'Which?', at: 1, choices: [] })) }
    expect(chatDecision(entry, 'reply ' + id + ' custom answer', 2)).toBeTruthy()
    expect(entry.decisions?.[0]?.closed).toEqual({ kind: 'answered', at: 2, answer: 'custom answer' })
    expect(chatDecision(entry, 'reply ' + id + ' again', 3)).toBeNull()
    expect(pendingDecisions(entry).map(one => one.id)).toEqual(['other'])
  }
})

test('opening a pending Inbox decision leaves the chat terminal alone', () => {
  const entry = { decision: { at: 1, text: 'Which folder?', choices: ['A', 'B'] } }
  const doings = decisionRows('m', entry, '/', 's', undefined, Date.now())
  const view = { n: 1, session: 's', at: { parts: [], partNames: {} } }
  const state = spyOn(pageState, 'useSessionsPage').mockReturnValue({
    view, views: [view], terminal: true, drawsFooter: true, doings,
    readies: { 1: null }, standingNow: { at: 'live' },
  } as unknown as ReturnType<typeof pageState.useSessionsPage>)
  try {
    const props = {
      openedItem: doings[0]!.id,
      parts: { components: { TerminalView: () => 'Terminal output' } },
    } as unknown as Parameters<typeof SessionsPage>[0]
    const html = renderToStaticMarkup(<SessionsPage {...props} />)
    expect(html).toContain('Terminal output')
    expect(html).not.toMatch(/Questions for you|Which folder|<section/)
    expect(pendingDecisions(entry)).toHaveLength(1)
  } finally {
    state.mockRestore()
  }
})


test('chat commands retain readiness, confirmation and clipboard guards in the Run menu', () => {
  const { header, footer } = chatControls([
    { kind: 'text', id: 'session', text: 'Working' },
    { kind: 'text', id: 'context', text: 'Context' },
    { kind: 'run', id: 'compact', label: 'Compact', disabled: 'Busy' },
    { kind: 'run', id: 'clear', label: 'Clear', confirm: true },
    { kind: 'run', id: 'copy-here', label: 'Copy command', copy: { plain: 'connect' } },
    { kind: 'run', id: 'resume', label: 'Resume' },
  ])
  expect(headerItemsSchema.parse(header)).toMatchObject([
    { id: 'compact', disabled: 'Busy', agents: false },
    { id: 'clear', confirm: true, agents: false },
    { id: 'copy-here', copy: { plain: 'connect' } },
  ])
  expect(footer.map(one => one.id)).toEqual(['resume'])
})

test('conflicts and context controls appear only on request beside live terminals, with or without a host footer', () => {
  const view = { n: 1, session: 's', at: { parts: [], partNames: {} } }
  const state = spyOn(pageState, 'useSessionsPage')
  try {
    for (const drawsFooter of [false, true]) for (const open of [false, true]) {
      state.mockReturnValue({
        view, views: [view], terminal: true, drawsFooter, manageable: true, makeOwn() {}, menu: { open },
        here: { attached: ['s', 'missing'], sessions: [{ id: 's', label: 'Saved' }] },
        others: [{ id: 'b' }], readies: {}, commanded: {}, extra: {}, contextOf: () => null,
        standingNow: { at: 'live' },
      } as unknown as ReturnType<typeof pageState.useSessionsPage>)
      const props = {
        at: {}, hosted: {}, api: { assign() {} },
        parts: { header: {}, words: {}, placeId: () => 'here', components: {
          TerminalView: () => 'Terminal output', ContextLine: () => 'Context controls', Button: () => null,
        } },
      } as unknown as Parameters<typeof SessionsPage>[0]
      const html = renderToStaticMarkup(<SessionsPage {...props} />)
      expect(html).toContain('Terminal output')
      for (const text of ['Detach conversations', 'Keep attached']) expect(html.includes(text)).toBe(open)
      for (const text of ['Other conversations here', 'Context controls'])
        expect(html.includes(text)).toBe(open)
    }
  } finally {
    state.mockRestore()
  }
})

test('without a terminal, conflicts and missing local transcripts expose recovery only in the menu', () => {
  const state = spyOn(pageState, 'useSessionsPage')
  try {
    for (const prompt of [null, 'Confirm change']) for (const open of [false, true]) for (const attached of [['s', 'missing'], ['missing'], ['s']]) {
      state.mockReturnValue({
        requestDetach() {}, open: () => {}, view: null, views: [], manageable: true, makeOwn() {}, menu: { open },
        here: { attached, sessions: [{ id: 's', label: 'Saved' }] },
        others: [], extra: {}, prompt,
      } as unknown as ReturnType<typeof pageState.useSessionsPage>)
      const props = {
        at: {}, hosted: {}, api: { assign() {} },
        parts: { header: {}, words: {}, placeId: () => 'here', components: { Button: () => null } },
      } as unknown as Parameters<typeof SessionsPage>[0]
      const html = renderToStaticMarkup(<SessionsPage {...props} />)
      expect(html.includes('Confirm change')).toBe(open && Boolean(prompt))
      expect(html.includes('Detach conversations')).toBe(open && !prompt)
      expect(html.includes('Keep attached')).toBe(open && !prompt && attached.length > 1)
      expect(html.includes('unavailable here')).toBe(open && !prompt && attached.includes('missing'))
      expect(html.includes('Resume')).toBe(open && !prompt && attached.length === 1 && attached[0] === 's')
      expect(html.includes('Open Manage conversations')).toBe(!open)
    }
  } finally {
    state.mockRestore()
  }
})

test('closed terminals gate recovery without granting assignment or hiding stale selections', () => {
  const state = spyOn(pageState, 'useSessionsPage')
  try {
    for (const open of [false, true]) for (const conflict of [true, false]) {
      const view = { n: 1, session: null, at: { parts: [], partNames: {} } }
      state.mockReturnValue({
        view, views: [view], terminal: true, drawsFooter: true, manageable: true, makeOwn() {}, menu: { open },
        here: { attached: conflict ? ['a', 'b'] : [], sessions: [] },
        recovery: { stale: conflict ? null : { id: 'old', clear() {} } },
        others: [], extra: {}, ended: { at: 'closed' }, standingNow: { at: 'closed' },
      } as unknown as ReturnType<typeof pageState.useSessionsPage>)
      const props = {
        at: {}, hosted: {}, api: {},
        parts: { header: {}, words: {}, placeId: () => 'here', components: {
          TerminalView: () => 'Closed', Button: ({ children }: { children: string }) => children,
        } },
      } as unknown as Parameters<typeof SessionsPage>[0]
      const html = renderToStaticMarkup(<SessionsPage {...props} />)
      expect(html).toContain('Closed')
      expect(html.includes(conflict ? 'Multiple conversations are attached' : 'Clear saved selection')).toBe(open)
      expect(html).not.toContain('Keep attached')
    }
  } finally {
    state.mockRestore()
  }
})
