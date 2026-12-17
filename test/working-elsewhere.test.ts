import { describe, expect, test } from 'bun:test'

import { WORKING_ELSEWHERE, workingElsewhere, workingItem, workingLabel, workingPress, workingSignal } from '../src/page/working-elsewhere.ts'

const rows = [
  { id: 'mine', label: 'Fix the login', state: null, lastActive: 100 },
  { id: 'connector', label: 'Write the connector', state: 'working', lastActive: 300 },
  { id: 'docs', label: 'Docs', state: 'working', lastActive: 200 },
  { id: 'done', label: 'Old', state: 'done', lastActive: 400 },
]

describe('working elsewhere (#1083)', () => {
  test('the other conversations of this place that are working, the most recently active first; never the one on screen', () => {
    expect(workingElsewhere(rows, 'mine').map((one) => one.id)).toEqual(['connector', 'docs'])
    expect(workingElsewhere(rows, 'connector').map((one) => one.id)).toEqual(['docs'])
    expect(workingElsewhere(rows, null).map((one) => one.id)).toEqual(['connector', 'docs'])
  })

  test('what the feed said since the list was read wins: one finishes, another starts', () => {
    const live = { connector: { state: 'done', since: 500 }, done: { state: 'working', since: 600 } }
    expect(workingElsewhere(rows, 'mine', live).map((one) => one.id)).toEqual(['done', 'docs'])
    expect(workingElsewhere(rows, 'mine', { connector: { state: null }, docs: { state: 'needs-you' } })).toEqual([])
  })

  test('nothing is declared while no other is working, so the signal goes', () => {
    expect(workingItem(rows.slice(0, 1), 'mine', {}, 'No prompt yet')).toEqual([])
    expect(workingItem(rows, 'mine', { connector: { state: 'done' }, docs: { state: 'done' } }, 'No prompt yet')).toEqual([])
  })

  test('one run with a signal in words, pinned for an older host, which a person presses', () => {
    const [item, ...more] = workingItem(rows, 'mine', {}, 'No prompt yet')
    expect(more).toEqual([])
    expect(item).toEqual({ kind: 'run', id: WORKING_ELSEWHERE, label: 'Switch to “Write the connector”, working', icon: 'activity', signal: { words: '2 others working', short: '2' }, pinned: true })
    expect(item).not.toHaveProperty('agents')
  })

  test('the words fit the protocol: a label of 48 at most, a signal of 24 and its short form of 4', () => {
    expect(workingSignal(1)).toEqual({ words: '1 other working', short: '1' })
    expect(workingSignal(12)).toEqual({ words: '12 others working', short: '12' })
    expect(workingSignal(1234).short).toBe('999+')
    const long = { id: 'x', label: 'A conversation with a title far longer than any header label', state: 'working' }
    const label = workingLabel(long, 'No prompt yet')
    expect(label.length).toBe(48)
    expect(label.startsWith('Switch to “A conversation')).toBe(true)
    expect(label.endsWith('…”, working')).toBe(true)
    expect(workingLabel({ id: 'y', label: '' }, 'No prompt yet')).toBe('Switch to “No prompt yet”, working')
  })

  test('a press opens the one working now, or says why there is none', () => {
    expect(workingPress(rows, 'mine')).toEqual({ open: 'connector' })
    expect(workingPress(rows, 'mine', { connector: { state: 'done' } })).toEqual({ open: 'docs' })
    expect(workingPress(rows.slice(0, 1), 'mine')).toEqual({ why: 'No other conversation here is working now.' })
  })
})
