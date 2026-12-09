import { describe, expect, test } from 'bun:test'

import { RecordReads, currentAt, frozen, listedAt } from '../src/record/reads.ts'

type Record = { places: { [key: string]: { sessions: string[]; current?: string } } }

describe('a record read once per event, parsed once per version', () => {
  const clears: (() => void)[] = []
  const reads = new RecordReads<Record>((text) => JSON.parse(text) as Record, (clear) => void clears.push(clear))

  test('one event answers what it read, until it is over or the module changes the record', () => {
    let read = 0
    const ask = () => reads.event('/p', () => ++read)
    expect([ask(), ask(), ask()]).toEqual([1, 1, 1])
    reads.changed()
    expect(ask()).toBe(2)
    for (const clear of clears.splice(0)) clear()
    expect(ask()).toBe(3)
  })

  test('the same text is parsed once, shared and frozen; a copy of one’s own may change', () => {
    const text = JSON.stringify({ places: { a: { sessions: ['x'] } } })
    const one = reads.parsed('/f', text)
    const two = reads.parsed('/f', text)
    expect(two).toBe(one)
    expect(reads.parses).toBe(1)
    expect(Object.isFrozen(one.places.a!.sessions)).toBe(true)
    expect(() => one.places.a!.sessions.push('y')).toThrow()
    const mine = reads.parsed('/f', text, true)
    mine.places.a!.sessions.push('y')
    expect(reads.parsed('/f', text).places.a!.sessions).toEqual(['x'])
    expect(reads.parses).toBe(1)
    reads.parsed('/f', JSON.stringify({ places: {} }))
    expect(reads.parses).toBe(2)
  })
})

describe('which places name a conversation', () => {
  const record = (): Record => ({ places: { b: { sessions: ['x', 'y'], current: 'y' }, a: { sessions: ['x'] }, c: { sessions: [], current: 'x' } } })

  test('the same, in the record’s order, indexed or scanned', () => {
    for (const one of [frozen(record()), record()]) {
      expect(listedAt(one, 'x')).toEqual(['b', 'a'])
      expect(listedAt(one, 'z')).toEqual([])
      expect(currentAt(one, 'x')).toEqual(['c'])
      expect(currentAt(one, 'y')).toEqual(['b'])
    }
  })

  test('a shared record’s places are enumerated once, whatever the number of conversations asked', () => {
    let enumerated = 0
    const places = new Proxy(record().places, {
      ownKeys(target) {
        enumerated += 1
        return Reflect.ownKeys(target)
      },
    })
    const shared = Object.freeze({ places })
    for (let n = 0; n < 200; n++) {
      listedAt(shared, `s${n}`)
      currentAt(shared, `s${n}`)
    }
    expect(enumerated).toBe(1)
  })
})
