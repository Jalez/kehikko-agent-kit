import { describe, expect, test } from 'bun:test'
import { INSTANCE_KEY, KEHIKKO_KEY as PROTOCOL_KEHIKKO_KEY, conversationPlaceSchema, instanceKey, placeSpaceIds, sameSpacePlace } from 'kehikot-module-protocol'

import { KEHIKKO_KEY, ROOT_SPACE_SAID, contextSpace, conversationPlace, olderKey, placeAnswer, placeKeys, placeOfConversation, readOlderKey, readSpace, samePlace, spaceOf } from '../src/page/place.ts'
import { foldPlaces, writtenPlaces, type FoldEntry, type FoldSession } from '../src/record/places.ts'

const M = 'kehikot.example'
const keys = placeKeys(M)

describe('a place is filed under its space’s instance key, the same at every depth', () => {
  test('the protocol’s key, Root included', () => {
    for (const space of [[], ['a'], ['a', 'b'], ['a', 'b', 'c'], ['a', 'b', 'c', 'd', 'e']]) {
      const key = keys.placeKey({ epic: null, parts: [], space })
      expect(key).toBe(instanceKey(space, M))
      expect(INSTANCE_KEY.test(key)).toBe(true)
      expect(spaceOf(keys.readPlaceKey(key))).toEqual(space)
    }
  })

  test('depth 3 and below: every space gets its own key, never its depth-2 ancestor’s', () => {
    const a = keys.placeKey({ epic: 'a', parts: ['b'], space: ['a', 'b', 'c'] })
    const b = keys.placeKey({ epic: 'a', parts: ['b'], space: ['a', 'b', 'd'] })
    const parent = keys.placeKey({ epic: 'a', parts: ['b'], space: ['a', 'b'] })
    expect(new Set([a, b, parent]).size).toBe(3)
  })

  test('the kehikko is never part of the key', () => {
    expect(keys.placeKey({ epic: 'a', parts: [], space: ['a'] })).toBe(keys.placeKey({ epic: 'a', parts: [], space: ['a'], ...{ kehikko: { key: 'k1' } } }))
  })

  test('picked children do not make another instance; without a space, the protocol’s mapping', () => {
    for (const place of [{ epic: 'a', parts: [] }, { epic: 'a', parts: ['b'] }, { epic: 'a', parts: ['b', 'c'] }, { epic: null, parts: [] }]) {
      expect(spaceOf(place)).toEqual(placeSpaceIds(place))
    }
  })

  test('the same comparison as the protocol’s', () => {
    type Said = { epic?: string | null; parts?: string[]; space?: string[] } | null
    const pairs: [Said, Said][] = [
      [{ epic: 'a', parts: ['b'] }, { space: ['a', 'b'] }],
      [{ epic: 'a', parts: ['b', 'c'] }, { epic: 'a', parts: [] }],
      [{ space: ['a', 'b', 'c'] }, { epic: 'a', parts: ['b'] }],
      [null, null],
      [null, { epic: null }],
    ]
    for (const [a, b] of pairs) expect(samePlace(a, b)).toBe(sameSpacePlace(a, b))
  })

  test('another module’s key, or anything unwritten, is not a place', () => {
    for (const key of ['a:kehikot.other', 'A:kehikot.example', 'a//b:kehikot.example', 'epic=a;parts=-', 'epic=a;parts=b+a;kehikko=-', '', ':']) {
      expect([key, keys.readPlaceKey(key)]).toEqual([key, null])
    }
  })

  test('a kehikko key is spelled as the protocol spells it', () => {
    expect(KEHIKKO_KEY.source).toBe(PROTOCOL_KEHIKKO_KEY.source)
  })
})

describe('every older spelling is read as the space it maps to', () => {
  test('kehikko by key, by row number, and none', () => {
    expect(keys.spaceKeyOf('epic=a;parts=b;kehikko=key:k1')).toBe('a/b:kehikot.example')
    expect(keys.spaceKeyOf('epic=a;parts=-;kehikko=3')).toBe('a:kehikot.example')
    expect(keys.spaceKeyOf('epic=a;parts=b+c;kehikko=-')).toBe('a:kehikot.example')
    expect(keys.spaceKeyOf('epic=-;parts=-;kehikko=-')).toBe(':kehikot.example')
    expect(keys.readPlaceKey('epic=a;parts=b;kehikko=key:k1')).toEqual({ epic: 'a', parts: ['b'], kehikko: { key: 'k1' }, space: [{ id: 'a' }, { id: 'b' }] })
  })

  test('olderKey round-trips', () => {
    const place = { epic: 'a', parts: ['c', 'b'], kehikko: { id: 3 } }
    expect(keys.readPlaceKey(olderKey(place))?.parts).toEqual(['b', 'c'])
  })
})

describe('a host’s context as a space', () => {
  test('the instance first, then the space, then epic and picked parts', () => {
    expect(contextSpace({ instance: { space: ['x', 'y', 'z'] }, space: { path: [{ id: 'x' }] } })).toEqual(['x', 'y', 'z'])
    expect(contextSpace({ space: { path: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }, epic: 'a', parts: [{ id: 'b', picked: true }] })).toEqual(['a', 'b', 'c'])
    expect(contextSpace({ space: { path: [] } })).toEqual([])
    expect(contextSpace({ scope: 'project', space: { path: [{ id: 'a' }] } })).toEqual([])
    expect(contextSpace({ epic: 'a', parts: [{ id: 'b', picked: true }, { id: 'c', picked: false }] })).toEqual(['a', 'b'])
  })

  test('a space off the wire is bounded', () => {
    expect(readSpace([{ id: 'a', name: 'A' }, { id: 'b' }])).toEqual([{ id: 'a', name: 'A' }, { id: 'b' }])
    expect(readSpace([{ id: 'A' }])).toBeUndefined()
    expect(readSpace(Array.from({ length: 33 }, () => ({ id: 'a' })))).toBeUndefined()
  })
})

describe('older entries are found lazily, most recent first, and nothing is rewritten or deleted', () => {
  type E = FoldEntry & { name: string }
  const make = (lead: E, sessions: string[]): E => ({ ...lead, sessions })
  const record = (places: Record<string, E>, sessions: Record<string, FoldSession>) => ({ places, sessions })

  test('two kehikot of one space: the most recently active entry leads', () => {
    const read = record(
      {
        'epic=a;parts=b;kehikko=key:old': { name: 'old', sessions: ['s1'], current: 's1', own: 's1' },
        'epic=a;parts=b;kehikko=key:new': { name: 'new', sessions: ['s2'], current: 's2' },
      },
      { s1: { added: '2026-01-01', lastActive: '2026-01-02' }, s2: { added: '2026-02-01', lastActive: '2026-02-02', home: 'epic=a;parts=b;kehikko=key:new' } },
    )
    const folded = foldPlaces(read, keys, make)
    expect(folded.places['a/b:kehikot.example']).toEqual({ name: 'new', sessions: ['s2', 's1'], current: 's2' })
    expect(folded.sessions.s2!.home).toBe('a/b:kehikot.example')
    expect(Object.keys(folded.filed!).sort()).toEqual(Object.keys(read.places).sort())
    /* Written back: both older entries as they were, beside the space's. */
    const written = writtenPlaces(folded)
    for (const [key, entry] of Object.entries(read.places)) expect(written.places[key]).toEqual(entry)
    expect('filed' in written).toBe(false)
  })

  test('the interim `kehikko=-` spelling and picked parts fold too', () => {
    const folded = foldPlaces(record({ 'epic=a;parts=b+c;kehikko=-': { name: 'x', sessions: ['s'] }, 'epic=a;parts=-;kehikko=3': { name: 'y', sessions: ['t'] } }, {}), keys, make)
    expect(folded.places['a:kehikot.example']!.sessions.sort()).toEqual(['s', 't'])
  })

  test('a space with its own entry keeps it as it is', () => {
    const own = { name: 'own', sessions: ['s9'] }
    const folded = foldPlaces(record({ 'a:kehikot.example': own, 'epic=a;parts=-;kehikko=key:k1': { name: 'old', sessions: ['s1'] } }, {}), keys, make)
    expect(folded.places['a:kehikot.example']).toBe(own)
  })

  test('a depth-3 space is not given its depth-2 ancestor’s older entries', () => {
    const folded = foldPlaces(record({ 'epic=a;parts=b;kehikko=key:k1': { name: 'old', sessions: ['s1'] } }, {}), keys, make)
    expect(folded.places['a/b/c:kehikot.example']).toBeUndefined()
    expect(folded.places['a/b:kehikot.example']!.sessions).toEqual(['s1'])
  })

  test('nothing to fold: nothing filed', () => {
    const folded = foldPlaces(record({ ':kehikot.example': { name: 'r', sessions: [] } }, {}), keys, make)
    expect(folded.filed).toBeUndefined()
  })
})

describe('a place answered to a host carries its whole space (Jalez/kehikko#566)', () => {
  test('Root, depth 1, depth 3 and below: the space path is said as it is filed, with the epic and parts beside it', () => {
    for (const space of [[], ['a'], ['a', 'b'], ['a', 'b', 'c'], ['a', 'b', 'c', 'd', 'e']]) {
      const read = keys.readPlaceKey(keys.placeKey({ epic: null, parts: [], space }))!
      const said = placeAnswer('conv-1', { ...read, kehikko: { key: 'wide' } })
      expect(said).toEqual({ conversation: 'conv-1', epic: space[0] ?? null, parts: space.slice(1, 2), kehikko: 'wide', space })
    }
  })

  test('adoption says the whole space path, the same at Root, depth 1 and depth 4, and files it back there', () => {
    const depths = [[], ['thesis'], ['thesis', 'methods', 'errors', 'retries']]
    for (const space of depths) {
      const filed = keys.readPlaceKey(keys.spaceKey(space))!
      const said = conversationPlace({ ...filed, kehikko: { key: 'wide' } })
      /* Root's `[]` is unsaid until hosts read protocol 2.147.1: its epic, null, says it. */
      expect(said).toEqual({ epic: space[0] ?? null, parts: space.slice(1, 2), kehikko: 'wide', ...(space.length || ROOT_SPACE_SAID ? { space } : {}) })
      expect(conversationPlaceSchema.safeParse(said).success).toBe(true)
      /* What a host sends back is filed under that same space's key, never its depth-2 ancestor's. */
      const back = placeOfConversation(conversationPlaceSchema.parse(said))
      expect(back).toEqual({ epic: space[0] ?? null, parts: space.slice(1, 2), kehikko: { key: 'wide' }, space: space.map((id) => ({ id })) })
      expect(keys.placeKey(back)).toBe(keys.spaceKey(space))
    }
  })

  test('no place asked for is Root; a place without a space is read off its epic and parts; parts are a set', () => {
    expect(placeOfConversation(null)).toEqual({ epic: null, parts: [], kehikko: null, space: [] })
    expect(placeOfConversation({ epic: 'a', parts: ['b'], kehikko: null })).toEqual({ epic: 'a', parts: ['b'], kehikko: null, space: [{ id: 'a' }, { id: 'b' }] })
    expect(placeOfConversation({ epic: 'a', parts: ['c', 'b', 'c'] }).parts).toEqual(['b', 'c'])
    expect(conversationPlace({ epic: 'a', parts: ['b'], kehikko: { id: 4 }, space: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] })).toEqual({ epic: 'a', parts: ['b'], kehikko: null, space: ['a', 'b', 'c'] })
  })

  test('a kehikko known only by its row number is said as none; an older key is read as its space', () => {
    expect(placeAnswer('c', { epic: 'a', parts: ['b'], kehikko: { id: 4 }, space: [{ id: 'a' }, { id: 'b' }] }).kehikko).toBeNull()
    const older = readOlderKey('epic=a;parts=b;kehikko=key:wide')!
    expect(placeAnswer('c', older)).toEqual({ conversation: 'c', epic: 'a', parts: ['b'], kehikko: 'wide', space: ['a', 'b'] })
  })
})
