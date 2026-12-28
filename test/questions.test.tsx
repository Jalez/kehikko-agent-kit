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
