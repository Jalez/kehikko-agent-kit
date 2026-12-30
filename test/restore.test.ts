import { expect, test } from 'bun:test'
import { openStep } from '../src/page/open-step.ts'

const program = { found: 'bin', lacks: null }
const row = { id: 'old', lastActive: null }
const missing = { ...row, missing: true }
const extra = { id: 'other', lastActive: 123 }

test('a restart never substitutes a fresh chat or a recent extra for an unavailable owner', () => {
  for (const sessions of [[], [missing], [missing, extra]]) {
    expect(openStep({ program, sessions, own: row.id }).do).toBe('unavailable')
  }
  expect(openStep({ program, sessions: [], attached: [] }, row.id).do).toBe('unavailable')
  expect(openStep({ program, sessions: [missing], attached: [] }).do).toBe('unavailable')
  expect(openStep({ program, sessions: [extra], attached: [] }).do).toBe('unavailable')
})

test('authority comes from the record, never a remembered id or task', () => {
  expect(openStep({ program, sessions: [row, extra], attached: [row.id] }, extra.id)).toEqual({ do: 'open', session: row.id })
  expect(openStep({ program, sessions: [], attached: [] })).toEqual({ do: 'open', session: null })
  expect(openStep({ program, sessions: [{ ...row, task: true }], attached: [] })).toEqual({ do: 'open', session: null })
})

test('a missing or ambiguous attachment never asks for a fresh terminal', () => {
  for (const attached of [['old'], ['old', 'other']]) {
    expect(openStep({ program, sessions: [missing, extra], attached }, extra.id).do).toBe('unavailable')
  }
})

test('legacy lists require a choice among multiple histories, even with a recent extra', () => {
  const listing = { program, sessions: [row, extra] }
  expect(openStep(listing).do).toBe('unavailable')
  expect(openStep(listing, row.id)).toEqual({ do: 'open', session: row.id })
  expect(openStep({ ...listing, sessions: [{ ...row, task: true }, extra], attached: [row.id] }).do).toBe('unavailable')
})
