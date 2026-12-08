import { describe, expect, test } from 'bun:test'
import { BETWEEN_TOOLS_EVERY_MS, betweenTools } from '../src/serve/between-tools.ts'

describe('when a session asks between its tool calls (between-tools.ts)', () => {
  const at = (start = 1_000_000) => {
    let clock = start
    return { now: () => clock, step: (ms: number) => (clock += ms) }
  }

  test('a session not told in this process asks at once', () => {
    const t = at()
    expect(betweenTools({ now: t.now }).due('tok', '/p')).toBe(true)
  })

  test('after it was told, only a knock for its project or the minute makes it ask again', () => {
    const t = at()
    const kit = betweenTools({ now: t.now })
    kit.told('tok')
    t.step(1_000)
    expect(kit.due('tok', '/p')).toBe(false)
    kit.knocked('/other')
    expect(kit.due('tok', '/p')).toBe(false)
    kit.knocked('/p')
    expect(kit.due('tok', '/p')).toBe(true)
    kit.told('tok')
    t.step(BETWEEN_TOOLS_EVERY_MS - 1)
    expect(kit.due('tok', '/p')).toBe(false)
    t.step(1)
    expect(kit.due('tok', '/p')).toBe(true)
  })

  test('in the same millisecond, a knock after the telling asks and one before it does not', () => {
    const t = at()
    const kit = betweenTools({ now: t.now })
    kit.told('tok')
    kit.knocked('/p')
    expect(kit.due('tok', '/p')).toBe(true)
    kit.told('tok')
    expect(kit.due('tok', '/p')).toBe(false)
  })

  test('every session of a knocked project asks, each once', () => {
    const t = at()
    const kit = betweenTools({ now: t.now })
    kit.told('a')
    kit.told('b')
    t.step(5)
    kit.knocked('/p')
    t.step(5)
    expect([kit.due('a', '/p'), kit.due('b', '/p')]).toEqual([true, true])
    kit.told('a')
    expect([kit.due('a', '/p'), kit.due('b', '/p')]).toEqual([false, true])
  })
})
