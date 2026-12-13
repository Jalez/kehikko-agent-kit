import { describe, expect, test } from 'bun:test'

import { letGoOf } from '../src/record/places.ts'

/** A conversation re-filed from one place to another: the old place lets it go (Jalez/kehikko#817). */
describe('letGoOf', () => {
  const record = () => ({
    places: {
      'permissions/roles:kehikot.example': { sessions: ['s', 't'], current: 's', own: 's' },
      'hippos-3d:kehikot.example': { sessions: ['s'] },
    } as Record<string, { sessions: string[]; current?: string; own?: string }>,
    sessions: { s: { home: 'hippos-3d:kehikot.example' }, t: { home: 'permissions/roles:kehikot.example' } } as Record<string, { home?: string }>,
  })

  test('the old place drops it from its list, its last open and its own; the rest stays', () => {
    const read = record()
    expect(letGoOf(read, 's', 'permissions/roles:kehikot.example')).toBe(true)
    expect(read.places['permissions/roles:kehikot.example']).toEqual({ sessions: ['t'] })
    expect(read.places['hippos-3d:kehikot.example']).toEqual({ sessions: ['s'] })
  })

  test('nothing when the place is its home, has no entry, or was not given', () => {
    const read = record()
    expect(letGoOf(read, 't', 'permissions/roles:kehikot.example')).toBe(false)
    expect(letGoOf(read, 's', 'nowhere:kehikot.example')).toBe(false)
    expect(letGoOf(read, 's', null)).toBe(false)
    expect(read).toEqual(record())
  })
})
