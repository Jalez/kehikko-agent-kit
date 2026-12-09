import { describe, expect, test } from 'bun:test'
import { HeldWrites, writeWhenChanged, type TextFiles } from '../src/record/quiet.ts'

/* Files in memory, counting every write: what an antivirus would scan. */
function memory(start: Record<string, string> = {}): TextFiles & { files: Map<string, string>; writes: string[]; failing: Set<string> } {
  const files = new Map(Object.entries(start))
  const writes: string[] = []
  const failing = new Set<string>()
  return {
    files,
    writes,
    failing,
    read: (file) => files.get(file) ?? null,
    write: (file, text) => {
      if (failing.has(file)) throw new Error(`cannot write ${file}`)
      writes.push(file)
      files.set(file, text)
    },
  }
}

describe('no change, no write (writeWhenChanged)', () => {
  test('a new file is written, and the same bytes again are not', () => {
    const disk = memory()
    expect(writeWhenChanged(disk, 'a', 'one')).toBe(true)
    for (let i = 0; i < 5; i += 1) expect(writeWhenChanged(disk, 'a', 'one')).toBe(false)
    expect(disk.writes).toEqual(['a'])
  })

  test('different bytes are written', () => {
    const disk = memory({ a: 'one' })
    expect(writeWhenChanged(disk, 'a', 'one\n')).toBe(true)
    expect(disk.files.get('a')).toBe('one\n')
  })

  test('a write that fails throws, as the module’s write does', () => {
    const disk = memory()
    disk.failing.add('a')
    expect(() => writeWhenChanged(disk, 'a', 'one')).toThrow('cannot write a')
  })
})

describe('one write per change (HeldWrites)', () => {
  const by = () => {
    const runs: (() => void)[] = []
    return { later: (flush: () => void) => void runs.push(flush), end: () => runs.splice(0).forEach((run) => run()), runs }
  }

  test('several writes in one event are one write, of the last', () => {
    const disk = memory()
    const event = by()
    const held = new HeldWrites(disk, undefined, event.later)
    held.write('a', 'working')
    held.write('a', 'working, since 1')
    held.write('b', 'other')
    expect(disk.writes).toEqual([])
    expect(event.runs.length).toBe(1)
    event.end()
    expect(disk.writes.sort()).toEqual(['a', 'b'])
    expect(disk.files.get('a')).toBe('working, since 1')
  })

  test('what was written is read back before it is on disk', () => {
    const disk = memory({ a: 'before' })
    const event = by()
    const held = new HeldWrites(disk, undefined, event.later)
    held.write('a', 'after')
    expect(held.read('a')).toBe('after')
    expect(disk.files.get('a')).toBe('before')
    expect(held.pending()).toBe(true)
    event.end()
    expect(held.pending()).toBe(false)
    expect(held.read('a')).toBe('after')
  })

  test('the same bytes again, in one event or many, write nothing', () => {
    const disk = memory({ a: 'same' })
    const event = by()
    const held = new HeldWrites(disk, undefined, event.later)
    for (let i = 0; i < 10; i += 1) {
      held.write('a', 'same')
      event.end()
    }
    expect(event.runs.length).toBe(0)
    expect(disk.writes).toEqual([])
  })

  test('a change and its undoing in one event write nothing', () => {
    const disk = memory({ a: 'idle' })
    const event = by()
    const held = new HeldWrites(disk, undefined, event.later)
    held.write('a', 'working')
    held.write('a', 'idle')
    event.end()
    expect(disk.writes).toEqual([])
  })

  test('a failed write is said, let go of, and the file read as it is', () => {
    const disk = memory({ a: 'kept' })
    disk.failing.add('a')
    const failed: string[] = []
    const event = by()
    const held = new HeldWrites(disk, (file) => failed.push(file), event.later)
    held.write('a', 'lost')
    event.end()
    expect(failed).toEqual(['a'])
    expect(held.read('a')).toBe('kept')
    expect(held.pending()).toBe(false)
  })

  test('flush writes what is held at once, for a module about to exit', () => {
    const disk = memory()
    const held = new HeldWrites(disk, undefined, () => {})
    held.write('a', 'last words')
    held.flush()
    expect(disk.files.get('a')).toBe('last words')
  })

  test('by default, written once the code running now is done', async () => {
    const disk = memory()
    const held = new HeldWrites(disk)
    held.write('a', 'one')
    held.write('a', 'two')
    expect(disk.writes).toEqual([])
    await Promise.resolve()
    expect(disk.writes).toEqual(['a'])
    expect(disk.files.get('a')).toBe('two')
  })
})
