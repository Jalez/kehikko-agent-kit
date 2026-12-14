import { describe, expect, test } from 'bun:test'

import { placeKeys } from '../src/page/place.ts'
import { belonging, beside, isDetached, type BelongEntry, type BelongSession } from '../src/record/belong.ts'

/*
 * Where a conversation belongs, and which is a place's own: `born`, `assign` and `listAt`, moved from each agent
 * module's `record.ts` with the record tests that drive them (`own.test.ts` there). The record here is a plain object
 * and `describe` is the modules' own, cut to what it keeps of a session; the file around it is still each module's.
 */

const { placeKey } = placeKeys('kehikot.example')

interface Session extends BelongSession {
  added: string
  label: string
  lastActive: string | null
}
interface Record_ {
  places: Record<string, BelongEntry>
  sessions: Record<string, Session>
}

/* The modules' `describe`: made when absent, label and last activity brought up to date, every field kept. */
function describeSession(record: Record_, id: string, about: { label?: string; lastActive?: number }, now: number): void {
  const was = Object.hasOwn(record.sessions, id) ? record.sessions[id] : undefined
  record.sessions[id] = {
    ...was,
    added: was?.added ?? new Date(now).toISOString(),
    label: about.label || was?.label || '',
    lastActive: about.lastActive ? new Date(about.lastActive).toISOString() : (was?.lastActive ?? null),
  }
}

const { born, assign, listAt } = belonging<Record_>({ placeKey, describe: describeSession })

const empty = (): Record_ => ({ places: {}, sessions: {} })
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const METHODS = { epic: 'thesis', parts: ['methods'], kehikko: { key: 'k1a2b3c4' }, kehikkoName: 'writing' }
const RESULTS = { epic: 'thesis', parts: ['results'], kehikko: { key: 'k1a2b3c4' }, kehikkoName: 'writing' }
const TOKEN = 'abcdefghijklmnopqrstuvwxyz012345'
const NOW = Date.UTC(2026, 11, 14)

describe('born', () => {
  test('a conversation started at a place belongs there, is its own, and keeps its token', () => {
    const r = empty()
    born(r, METHODS, A, TOKEN, {}, NOW)
    expect(r.sessions[A]?.home).toBe(placeKey(METHODS))
    expect(r.sessions[A]?.token).toBe(TOKEN)
    expect(r.places[placeKey(METHODS)]).toEqual({ epic: 'thesis', parts: ['methods'], kehikko: { key: 'k1a2b3c4', name: 'writing' }, sessions: [A], current: A, own: A })
    /* A second one started there belongs there too; the place's own stays the first, the last open is the second. */
    born(r, METHODS, B, null, {}, NOW)
    expect(r.sessions[B]?.home).toBe(placeKey(METHODS))
    expect(r.sessions[B]?.token).toBeUndefined()
    expect(r.places[placeKey(METHODS)]).toMatchObject({ sessions: [A, B], current: B, own: A })
  })

  test('what it was started with is written once: its step, reading only, a task, its title and its folder', () => {
    const r = empty()
    born(r, METHODS, A, 'not a token', { label: 'tighten', lastActive: NOW, step: { module: 'kehikot.example', epic: 'thesis', id: 's1' }, prepare: true, task: true, title: 'The brief', folder: '/work/tree' }, NOW)
    expect(r.sessions[A]).toEqual({
      added: new Date(NOW).toISOString(),
      label: 'tighten',
      lastActive: new Date(NOW).toISOString(),
      home: placeKey(METHODS),
      step: { module: 'kehikot.example', epic: 'thesis', id: 's1' },
      prepare: true,
      task: true,
      title: 'The brief',
      folder: '/work/tree',
    })
  })

  test('nothing it was not started with, and no folder that is not an absolute path', () => {
    const r = empty()
    born(r, METHODS, A, null, { prepare: false, task: false, title: '', folder: 'relative/path' }, NOW)
    expect(Object.keys(r.sessions[A]!).sort()).toEqual(['added', 'home', 'label', 'lastActive'])
    born(r, RESULTS, B, null, { folder: null }, NOW)
    expect(r.sessions[B]?.folder).toBeUndefined()
  })

  test('a conversation that already belongs somewhere keeps its home when it is started at another place', () => {
    const r = empty()
    born(r, METHODS, A, null, {}, NOW)
    born(r, RESULTS, A, null, {}, NOW)
    expect(r.sessions[A]?.home).toBe(placeKey(METHODS))
    expect(r.places[placeKey(RESULTS)]).toMatchObject({ sessions: [A], current: A, own: A })
  })

  test('disconnected, a start at a place does not file it', () => {
    const r = empty()
    born(r, METHODS, A, null, {}, NOW)
    /* What the modules' `disconnect` leaves. */
    r.places[placeKey(METHODS)] = { ...r.places[placeKey(METHODS)]!, sessions: [] }
    delete r.places[placeKey(METHODS)]!.current
    delete r.places[placeKey(METHODS)]!.own
    delete r.sessions[A]!.home
    r.sessions[A]!.detached = new Date(NOW).toISOString()
    expect(isDetached(r, A)).toBe(true)
    born(r, METHODS, A, TOKEN, { title: 'kept' }, NOW)
    expect(r.sessions[A]?.home).toBeUndefined()
    expect(r.sessions[A]?.token).toBe(TOKEN)
    expect(r.sessions[A]?.title).toBe('kept')
    expect(r.places[placeKey(METHODS)]?.sessions).toEqual([])
  })
})

describe('born with no place of its own (`placeless`, Jalez/kehikko#827)', () => {
  const ROOT = { epic: null, parts: [], kehikko: null }

  test('at the root place: listed and last open there, no home, and the place has no own when it had none', () => {
    const r = empty()
    born(r, ROOT, A, TOKEN, { task: true, placeless: true }, NOW)
    expect(r.places[placeKey(ROOT)]).toEqual({ epic: null, parts: [], kehikko: null, sessions: [A], current: A })
    expect(r.sessions[A]?.home).toBeUndefined()
    /* The rest of what it was started with is written as before. */
    expect(r.sessions[A]).toMatchObject({ token: TOKEN, task: true })
  })

  test('a place’s own stays the one it had', () => {
    const r = empty()
    born(r, ROOT, B, null, {}, NOW)
    born(r, ROOT, A, null, { placeless: true }, NOW)
    expect(r.places[placeKey(ROOT)]).toMatchObject({ sessions: [B, A], current: A, own: B })
    expect(r.sessions[A]?.home).toBeUndefined()
  })

  test('without it, a start at the root is as before: home and own', () => {
    for (const about of [{}, { placeless: false }]) {
      const r = empty()
      born(r, ROOT, A, null, about, NOW)
      expect(r.sessions[A]?.home).toBe(placeKey(ROOT))
      expect(r.places[placeKey(ROOT)]).toMatchObject({ sessions: [A], current: A, own: A })
    }
  })

  test('a home it already had is kept', () => {
    const r = empty()
    born(r, METHODS, A, null, {}, NOW)
    born(r, ROOT, A, null, { placeless: true }, NOW)
    expect(r.sessions[A]?.home).toBe(placeKey(METHODS))
    expect(r.places[placeKey(ROOT)]?.own).toBeUndefined()
  })
})

describe('assign', () => {
  test('"Make this the kehikko’s own" rewrites where it belongs and the place’s own', () => {
    const r = empty()
    born(r, METHODS, A, TOKEN, {}, NOW)
    born(r, RESULTS, B, null, {}, NOW)
    assign(r, RESULTS, A, { own: true }, NOW)
    expect(r.sessions[A]?.home).toBe(placeKey(RESULTS))
    expect(r.places[placeKey(RESULTS)]).toMatchObject({ sessions: [B, A], current: A, own: A })
    /* The place it belonged to before keeps it in its list. */
    expect(r.places[placeKey(METHODS)]?.sessions).toEqual([A])
  })

  test('without `own`, it is the place’s own only when the place had none', () => {
    const r = empty()
    born(r, RESULTS, B, null, {}, NOW)
    assign(r, RESULTS, A, {}, NOW)
    expect(r.places[placeKey(RESULTS)]?.own).toBe(B)
    assign(r, METHODS, A, { label: 'said', lastActive: NOW }, NOW)
    expect(r.places[placeKey(METHODS)]?.own).toBe(A)
    expect(r.sessions[A]).toMatchObject({ label: 'said', lastActive: new Date(NOW).toISOString(), home: placeKey(METHODS) })
  })

  test('assigning one that was ignored or disconnected is the person changing their mind', () => {
    const r = empty()
    describeSession(r, A, {}, NOW)
    r.sessions[A]!.ignored = { at: new Date(NOW).toISOString() }
    r.sessions[A]!.detached = new Date(NOW).toISOString()
    assign(r, METHODS, A, {}, NOW)
    expect(r.sessions[A]?.ignored).toBeUndefined()
    expect(r.sessions[A]?.detached).toBeUndefined()
    expect(isDetached(r, A)).toBe(false)
    expect(r.sessions[A]?.home).toBe(placeKey(METHODS))
  })

  test('re-filed from another place, that place lets it go; leaving where it now is changes nothing', () => {
    const r = empty()
    born(r, METHODS, A, null, {}, NOW)
    born(r, METHODS, B, null, {}, NOW)
    assign(r, RESULTS, A, { leaving: placeKey(METHODS) }, NOW)
    expect(r.places[placeKey(METHODS)]).toMatchObject({ sessions: [B], current: B })
    expect(r.places[placeKey(METHODS)]?.own).toBeUndefined()
    assign(r, RESULTS, A, { leaving: placeKey(RESULTS) }, NOW)
    expect(r.places[placeKey(RESULTS)]?.sessions).toEqual([A])
  })
})

describe('listAt', () => {
  test('lists it once, makes it the last open, keeps the own, and brings the names beside the key up to date', () => {
    const r = empty()
    listAt(r, METHODS, A)
    listAt(r, { ...METHODS, kehikkoName: undefined, kehikkoId: 3 }, B)
    listAt(r, METHODS, A)
    expect(r.places[placeKey(METHODS)]).toEqual({ epic: 'thesis', parts: ['methods'], kehikko: { key: 'k1a2b3c4', id: 3, name: 'writing' }, sessions: [A, B], current: A })
    r.places[placeKey(METHODS)]!.own = B
    listAt(r, METHODS, A)
    expect(r.places[placeKey(METHODS)]?.own).toBe(B)
    /* Nothing of a session is written. */
    expect(r.sessions).toEqual({})
  })

  test('a place at the root, with no kehikko', () => {
    const r = empty()
    listAt(r, { epic: null, parts: [], kehikko: null }, A)
    expect(r.places[placeKey({ epic: null, parts: [] })]).toEqual({ epic: null, parts: [], kehikko: null, sessions: [A], current: A })
  })
})

describe('beside', () => {
  test('the kehikko written the way the place is tagged, the row number a note beside a key', () => {
    expect(beside(null, 'x')).toBeNull()
    expect(beside({ id: 3 }, 'writing', 7)).toEqual({ id: 3, name: 'writing' })
    expect(beside({ key: 'k1a2b3c4' }, 'writing', 7)).toEqual({ key: 'k1a2b3c4', id: 7, name: 'writing' })
    expect(beside({ key: 'k1a2b3c4' }, 'writing', 1.5)).toEqual({ key: 'k1a2b3c4', name: 'writing' })
  })
})
