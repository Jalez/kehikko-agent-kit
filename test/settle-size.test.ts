import { describe, expect, test } from 'bun:test'

import { SETTLE_MS, settleSize, type Size, type Timers } from 'kehikot-agent-kit/page/settle-size'

/** A container that moves, held still by hand: `rest` is the wait running out. */
function stage(sizes: (Size | null)[]) {
  let armed: { run: () => void; ms: number } | null = null
  const timers: Timers = {
    set: (run, ms) => (armed = { run, ms }),
    clear: (handle) => {
      if (armed === handle) armed = null
    },
  }
  const sent: Size[] = []
  let fits = 0
  const settler = settleSize(
    () => {
      fits += 1
      return sizes.shift() ?? null
    },
    (size) => sent.push(size),
    undefined,
    timers,
  )
  return {
    settler,
    sent,
    fits: () => fits,
    waiting: () => armed?.ms ?? null,
    rest: () => {
      const due = armed
      armed = null
      due?.run()
    },
  }
}

describe('one resize for a container that is still moving', () => {
  test('a burst of observations is fitted once and sent once, after the wait', () => {
    const at = stage([{ cols: 90, rows: 20 }])
    for (let frame = 0; frame < 9; frame += 1) at.settler.observe()
    expect(at.fits()).toBe(0)
    expect(at.waiting()).toBe(SETTLE_MS)
    at.rest()
    expect(at.fits()).toBe(1)
    expect(at.sent).toEqual([{ cols: 90, rows: 20 }])
  })

  test('the size the pty already has is not sent again', () => {
    const at = stage([{ cols: 80, rows: 24 }, { cols: 80, rows: 25 }, { cols: 80, rows: 25 }])
    at.settler.known({ cols: 80, rows: 24 })
    at.settler.observe()
    at.rest()
    expect(at.sent).toEqual([])
    for (let time = 0; time < 2; time += 1) {
      at.settler.observe()
      at.rest()
    }
    expect(at.sent).toEqual([{ cols: 80, rows: 25 }])
  })

  test('nothing to measure (hidden, folded) sends nothing, and the next size still goes', () => {
    const at = stage([null, { cols: 70, rows: 10 }])
    at.settler.observe()
    at.rest()
    expect(at.sent).toEqual([])
    at.settler.observe()
    at.rest()
    expect(at.sent).toEqual([{ cols: 70, rows: 10 }])
  })

  test('a view that is going waits for nothing', () => {
    const at = stage([{ cols: 70, rows: 10 }])
    at.settler.observe()
    at.settler.dispose()
    expect(at.waiting()).toBeNull()
    at.rest()
    expect(at.sent).toEqual([])
  })

  test('the wait is longer than the 200ms the host animates a container for', () => {
    expect(SETTLE_MS).toBeGreaterThan(200)
  })
})
