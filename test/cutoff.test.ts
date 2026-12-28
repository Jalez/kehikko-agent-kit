import { expect, test } from 'bun:test'
import { cutOffWords, promptHistory, midTurn, lastPrompt, movedOn, cutOffs } from '../src/record/cutoff.ts'

test('ignore truncated lines, bad times, excluded words and later rows tied for latest', () => {
  const history = promptHistory<{ timestamp?: unknown; words?: string }>(row => row.words ?? null)
  const row = (day: string, words: string) => JSON.stringify({ timestamp: day, words })
  const text = ['partial', row('2026-03-01', 'first'), row('2026-03-01', 'tie'), row('bad', 'invalid'),
    row('2026-02-01', 'earlier'), row('2026-04-01', 'notice'), '{'].join('\n')
  const at = Date.parse('2026-03-01')
  expect(history.lastPromptSaid(text, ['notice'])).toEqual({ at, words: 'first' })
  expect(history.movedOn(text, at, ['notice'])).toBe(false)
  expect(history.movedOn(text, at)).toBe(true)
  expect(history.lastPrompt('{')).toBe(-Infinity)
})

test('without a transcript the working mark alone can indicate a cut turn', () => {
  const text = '{"type":"task_started"}'
  expect(midTurn(text)).toBe(false)
  expect(lastPrompt(text)).toBe(-Infinity)
  expect(movedOn(text, 0)).toBe(false)
  expect(cutOffs(text)).toEqual([])
  const task = { at: 1, kind: 'failed' as const, tasks: 1, summary: 'failed' }
  expect(cutOffWords([task]).said).toBe('1 background task was cut off or failed')
  expect(cutOffWords([task, task]).detail).toBe('failed; failed')
  expect(cutOffWords([task, { ...task, kind: 'turn' }]).said).toBe('its turn was cut off when Kehikot restarted')
})
