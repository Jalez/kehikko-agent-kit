import { describe, expect, test } from 'bun:test'

import { heldOutput } from '../src/page/held-output.ts'

/* An emulator's write: what was written, and the parse finished when the test says. */
function emulator(parseNow = true) {
  const writes: string[] = []
  const pending: (() => void)[] = []
  const write = (bytes: Uint8Array, parsed: () => void) => {
    writes.push(new TextDecoder().decode(bytes))
    if (parseNow) parsed()
    else pending.push(parsed)
  }
  return { writes, write, parse: () => pending.splice(0).forEach((done) => done()) }
}
const bytes = (text: string) => new TextEncoder().encode(text)

describe('what a terminal nobody can see does with the program’s bytes', () => {
  test('painting: each chunk is written as it comes', () => {
    const screen = emulator()
    const output = heldOutput(screen.write)
    output.take(bytes('a'))
    output.take(bytes('b'))
    expect(screen.writes).toEqual(['a', 'b'])
  })

  test('not painting: nothing is written; shown again, all of it is written once, in order, as one write', () => {
    const screen = emulator()
    const output = heldOutput(screen.write, { painting: false })
    for (const one of ['one\r\n', 'two\r\n', '\x1b[2K', 'three\r\n']) output.take(bytes(one))
    expect(screen.writes).toEqual([])
    expect(output.held).toBe(21)
    output.paint(true)
    expect(screen.writes).toEqual(['one\r\ntwo\r\n\x1b[2Kthree\r\n'])
    expect(output.held).toBe(0)
    output.take(bytes('four'))
    expect(screen.writes).toEqual(['one\r\ntwo\r\n\x1b[2Kthree\r\n', 'four'])
  })

  test('a character split across two chunks arrives whole', () => {
    const screen = emulator()
    const output = heldOutput(screen.write, { painting: false })
    const word = bytes('ä')
    output.take(word.slice(0, 1))
    output.take(word.slice(1))
    output.paint(true)
    expect(screen.writes).toEqual(['ä'])
  })

  test('bounded: past the limit what is held is written out of sight, and nothing is dropped', () => {
    const screen = emulator()
    const output = heldOutput(screen.write, { painting: false, max: 10 })
    output.take(bytes('123456'))
    expect(screen.writes).toEqual([])
    output.take(bytes('7890ab'))
    expect(screen.writes).toEqual(['1234567890ab'])
    expect(output.held).toBe(0)
    output.take(bytes('c'))
    output.paint(true)
    expect(screen.writes.join('')).toBe('1234567890abc')
  })

  test('hidden and shown again with nothing held writes nothing', () => {
    const screen = emulator()
    const output = heldOutput(screen.write)
    output.paint(false)
    output.paint(true)
    expect(screen.writes).toEqual([])
  })

  test('a catch-up longer than one frame is parsed out of sight: concealed until it is parsed, a short one never', () => {
    const screen = emulator(false)
    const told: boolean[] = []
    const output = heldOutput(screen.write, { painting: false, oneFrame: 4, concealed: (hidden) => told.push(hidden) })
    output.take(bytes('ab'))
    output.paint(true)
    expect(told).toEqual([])
    screen.parse()
    output.paint(false)
    output.take(bytes('cdefgh'))
    output.paint(true)
    expect(told).toEqual([true])
    /* What arrives meanwhile follows it, in order, and does not show the screen early. */
    output.take(bytes('i'))
    expect(screen.writes).toEqual(['ab', 'cdefgh', 'i'])
    expect(told).toEqual([true])
    screen.parse()
    expect(told).toEqual([true, false])
  })

  test('forgotten: what was held for a screen that is gone is never written', () => {
    const screen = emulator()
    const output = heldOutput(screen.write, { painting: false })
    output.take(bytes('old'))
    output.forget()
    expect(output.held).toBe(0)
    output.paint(true)
    output.take(bytes('new'))
    expect(screen.writes).toEqual(['new'])
  })
})
