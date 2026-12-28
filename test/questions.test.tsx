import { expect, test } from 'bun:test'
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
