import { describe, expect, test } from 'bun:test'

import type { Landed } from '../src/page/land-on.ts'
import { LAND_EVERY_MS, LAND_WITHIN_MS, NOT_OPENED, SESSION_MOST, onOpenedLand, sessionOf, type LandClock, type OpenedByHost } from '../src/page/session-view.ts'

describe('which conversation an address asks to show', () => {
  test('any id the module keeps, decoded, as written', () => {
    expect(sessionOf('?session=0b6c5a1e-9a43-4c1e-8f0a-1d2b3c4d5e6f')).toBe('0b6c5a1e-9a43-4c1e-8f0a-1d2b3c4d5e6f')
    expect(sessionOf('session=ses_01JABC')).toBe('ses_01JABC')
    expect(sessionOf(`?session=${encodeURIComponent('a/b?c=d&e#f ü')}`)).toBe('a/b?c=d&e#f ü')
    expect(sessionOf(new URLSearchParams({ session: 'thread 7' }))).toBe('thread 7')
  })

  test('none, empty, over-long, padded or with a control character is no conversation', () => {
    expect(sessionOf('')).toBeNull()
    expect(sessionOf('?other=1')).toBeNull()
    expect(sessionOf('?session=')).toBeNull()
    expect(sessionOf(`?session=${'x'.repeat(SESSION_MOST + 1)}`)).toBeNull()
    expect(sessionOf(`?session=${'x'.repeat(SESSION_MOST)}`)).toBe('x'.repeat(SESSION_MOST))
    expect(sessionOf('?session=%20a')).toBeNull()
    expect(sessionOf('?session=a%0Ab')).toBeNull()
    expect(sessionOf('?session=a%00')).toBeNull()
    expect(sessionOf('?session=a%7F')).toBeNull()
  })

  test('the first of two is the one; the module’s own spelling is passed in, and one that throws refuses', () => {
    expect(sessionOf('?session=a&session=b')).toBe('a')
    const uuid = (id: string) => /^[0-9a-f-]{36}$/.test(id)
    expect(sessionOf('?session=not-one', uuid)).toBeNull()
    expect(sessionOf('?session=0b6c5a1e-9a43-4c1e-8f0a-1d2b3c4d5e6f', uuid)).toBe('0b6c5a1e-9a43-4c1e-8f0a-1d2b3c4d5e6f')
    expect(
      sessionOf('?session=a', () => {
        throw new Error('no')
      }),
    ).toBeNull()
  })
})

/** A clock a test moves by hand, and what the host was told. */
function fake() {
  let now = 0
  let tick: (() => void) | null = null
  const clock: LandClock = {
    now: () => now,
    every: (run) => {
      tick = run
      return () => {
        tick = null
      }
    },
  }
  const said: unknown[][] = []
  const host = (go: boolean, item = 'item-1'): OpenedByHost => ({ item, ...(go ? { go: true } : {}), land: (...args: unknown[]) => void said.push(args) })
  return {
    clock,
    said,
    host,
    advance(ms: number) {
      now += ms
      tick?.()
    },
    running: () => tick !== null,
  }
}

describe('landing when the host asked', () => {
  test('without go nothing is armed, looked at or said', () => {
    const f = fake()
    let looked = 0
    let armed = 0
    onOpenedLand(f.host(false), () => (looked++, { landed: 'question' }), { clock: f.clock, gate: { arm: () => void armed++ } })
    expect([looked, armed, f.said, f.running()]).toEqual([0, 0, [], false])
  })

  test('on screen at once: landed on the question, said once, no timer left', () => {
    const f = fake()
    let armed = 0
    onOpenedLand(f.host(true), () => ({ landed: 'question' }), { clock: f.clock, gate: { arm: () => void armed++ } })
    expect(armed).toBe(1)
    expect(f.said).toEqual([['question']])
    expect(f.running()).toBe(false)
  })

  test('waits for the conversation to come on screen, then says where, with why for the conversation', () => {
    const f = fake()
    let shown: Landed | null = null
    onOpenedLand(f.host(true), () => shown, { clock: f.clock })
    f.advance(LAND_EVERY_MS)
    expect(f.said).toEqual([])
    shown = { landed: 'conversation', why: 'further up' }
    f.advance(LAND_EVERY_MS)
    expect(f.said).toEqual([['conversation', 'further up']])
    shown = { landed: 'question' }
    f.advance(LAND_EVERY_MS)
    expect(f.said).toHaveLength(1)
  })

  test('not on screen in time is none, in words; a look that throws is “not yet”', () => {
    const f = fake()
    onOpenedLand(
      f.host(true),
      () => {
        throw new Error('no terminal yet')
      },
      { clock: f.clock },
    )
    f.advance(LAND_WITHIN_MS - 1)
    expect(f.said).toEqual([])
    f.advance(1)
    expect(f.said).toEqual([['none', NOT_OPENED]])
    expect(f.running()).toBe(false)
    const g = fake()
    onOpenedLand(g.host(true), () => null, { clock: g.clock, notOpened: 'This program keeps no such conversation.', within: 10 })
    g.advance(10)
    expect(g.said).toEqual([['none', 'This program keeps no such conversation.']])
  })

  test('stopped (the page left, or a newer opened came) says nothing', () => {
    const f = fake()
    let shown: Landed | null = null
    const stop = onOpenedLand(f.host(true), () => shown, { clock: f.clock })
    stop()
    shown = { landed: 'question' }
    f.advance(LAND_WITHIN_MS)
    expect(f.said).toEqual([])
    expect(f.running()).toBe(false)
  })

  test('on the page’s own timers too', async () => {
    const said: unknown[][] = []
    let looks = 0
    onOpenedLand({ item: 'i', go: true, land: (...args: unknown[]) => void said.push(args) }, () => (++looks >= 2 ? { landed: 'question' } : null), { every: 5 })
    await new Promise((done) => setTimeout(done, 40))
    expect(said).toEqual([['question']])
    expect(looks).toBe(2)
  })
})
