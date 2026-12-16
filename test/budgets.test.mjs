import { describe, expect, test } from 'bun:test'

import { judge, loadBudgets, ratchet } from '../dev/scoreboard/budgets.mjs'

/* The kit's budgets only go down; a budget whose number moves with the runner is retired, never raised or removed. */
const head = loadBudgets()
const copy = () => structuredClone(head)
const retired = () => head.budgets.find((one) => one.retired)

describe('the budgets only go down', () => {
  test('the list as it is holds against itself', () => {
    expect(ratchet(head, head)).toEqual([])
  })

  test('a retired budget is not judged, and the budget it names is', () => {
    const { rows } = judge(head, 'paint-bench', {})
    expect(rows.map((row) => row.id)).not.toContain(retired().id)
    expect(rows.map((row) => row.id)).toContain(retired().retired.replacedBy)
  })

  test('a retired budget does not come back, still never rises, and names a budget that is held', () => {
    const back = copy()
    delete back.budgets.find((one) => one.retired).retired
    expect(ratchet(head, back).join()).toContain('does not come back')

    const raised = copy()
    const one = raised.budgets.find((budget) => budget.retired)
    one.max += 10
    one.history.push({ on: '2026-12-16', max: one.max, why: 'no' })
    expect(ratchet(head, raised).join()).toContain('only goes down')

    const orphan = copy()
    orphan.budgets.find((budget) => budget.retired).retired.replacedBy = 'nothing-held'
    expect(ratchet(head, orphan).join()).toContain('not a budget held')

    const unsaid = copy()
    delete unsaid.budgets.find((budget) => budget.retired).retired.by
    expect(ratchet(head, unsaid).join()).toContain('without saying')
  })

  test('removing a budget, retired or not, is refused', () => {
    for (const id of head.budgets.map((one) => one.id)) {
      const less = copy()
      less.budgets = less.budgets.filter((one) => one.id !== id)
      expect(ratchet(head, less).join()).toContain('never removed')
    }
  })
})
