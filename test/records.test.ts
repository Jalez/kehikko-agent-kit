import { expect, test } from 'bun:test'
import { placeKeys } from '../src/page/place.ts'
import { reserveStart } from '../src/record/attachment.ts'
import { recordModel, type Places, type Result } from '../src/record/model.ts'
import { writtenPlaces } from '../src/record/places.ts'
import { sessionRecords } from '../src/record/sessions.ts'

const moduleId = 'kehikot.example'
const place = { epic: null, parts: [], kehikko: null }
const key = placeKeys(moduleId).placeKey(place)
const token = 'a'.repeat(32)
const { tidy, empty } = recordModel(moduleId, { kinds: ['ended', 'stopped', 'turn', 'failed'] })

test('a failed durable birth leaves the reservation intact until a successful retry', () => {
  const initial = empty()
  reserveStart(initial, key, 'launch', token)
  let disk = JSON.stringify(writtenPlaces(initial))
  const read = () => tidy(JSON.parse(disk))
  let fail = true
  const records = sessionRecords(moduleId, {
    readPlaces: () => ({ ok: true, value: read() }),
    change(_, edit, durable): Result<Places> {
      expect(durable).toBe(true)
      const value = read()
      edit(value)
      if (fail) return { ok: false, error: 'write failed' }
      disk = JSON.stringify(writtenPlaces(value))
      return { ok: true, value }
    },
  })
  const start = () => records.born('/project', place, 'real', token, { handle: 'launch', prepare: true })
  expect(start()).toEqual({ ok: false, error: 'write failed' })
  expect(read().starting?.[key]?.handle).toBe('launch')
  expect(records.byToken(read(), token)).toBeNull()
  fail = false
  expect(start().ok).toBe(true)
  expect(read().starting).toBeUndefined()
  expect(records.byToken(read(), token)).toEqual({ id: 'real', home: key })
  expect(records.readsOnly('/project', 'real')).toBe(true)
  fail = true
  expect(records.detach('/project', key, 'real').ok).toBe(false)
  expect(records.homeOf(read(), 'real')).toBe(key)
})

test('restart drops stale launch handles and preserves old listings and restart marks', () => {
  const legacy = 'epic=-;parts=-;kehikko=3'
  const saved = tidy({
    starting: { [key]: { boot: 'previous', handle: 'launch', token } },
    places: { [legacy]: { sessions: ['one', 'one'], own: 'one' } },
    sessions: { one: { turned: true, resumeLine: true, working: 'then', token } },
  })
  expect(saved.starting).toBeUndefined()
  expect(saved.filed?.[legacy]?.sessions).toEqual(['one'])
  const reopened = tidy(JSON.parse(JSON.stringify(writtenPlaces(saved))))
  expect(reopened).toEqual(saved)
  expect(reopened.sessions.one).toMatchObject({ turned: true, resumeLine: true, working: 'then', token })
})

test('after restart a placeless task stays listed without taking ownership of root', () => {
  let disk = '{}'
  const read = () => tidy(JSON.parse(disk))
  const records = sessionRecords(moduleId, {
    readPlaces: () => ({ ok: true, value: read() }),
    change(_, edit): Result<Places> {
      const value = read()
      edit(value)
      disk = JSON.stringify(writtenPlaces(value))
      return { ok: true, value }
    },
  })
  expect(records.born('/project', place, 'task', null, { placeless: true, task: true }).ok).toBe(true)
  expect(records.sessionsAt(read(), key)).toEqual(['task'])
  expect(records.homeOf(read(), 'task')).toBeNull()
  expect(records.ownOf(read(), key)).toBeNull()
})

test('removing a stale detached listing preserves history and cannot disconnect a moved owner', () => {
  const other = placeKeys(moduleId).placeKey({ ...place, epic: 'elsewhere' })
  const value = tidy({
    places: { [key]: { sessions: ['old', 'moved'], current: 'old' }, [other]: { sessions: ['moved'] } },
    sessions: { old: { detached: 'then', label: 'Saved' }, moved: { home: other } },
  })
  const records = sessionRecords(moduleId, {
    readPlaces: () => ({ ok: true, value }),
    change(_, edit, durable): Result<Places> {
      expect(durable).toBe(true)
      edit(value)
      return { ok: true, value }
    },
  })
  const history = structuredClone(value.sessions)
  expect(records.detach('/project', key, 'old').ok).toBe(true)
  expect(value.places[key]?.current).toBeUndefined()
  expect(records.sessionsAt(value, key)).toEqual(['moved'])
  expect(() => records.detach('/project', key, 'moved')).toThrow('attached conversation')
  expect(value.sessions).toEqual(history)
  expect(records.ownOf(value, other)).toBe('moved')
})

test.each([true, false])('Root restores its sole personal owner and rejects stale choices (A is a task: %s)', task => {
  const value = tidy({
    places: { [key]: { sessions: ['A', 'B'], own: 'B', current: 'B' } },
    sessions: {
      A: { home: key, ...(task ? { task: true } : {}), label: 'Root', token, stated: { state: 'needs-you', since: 1 } },
      B: { home: key, label: 'Root' },
    },
  })
  const records = sessionRecords(moduleId, {
    readPlaces: () => ({ ok: true, value }),
    change(_, edit, durable): Result<Places> {
      expect(durable).toBe(true)
      edit(value)
      return { ok: true, value }
    },
  })
  expect(records.ownOf(value, key)).toBe(task ? 'B' : null)
  const choose = (id: string) => records.assign('/project', place, id, { own: true, replace: ['A', 'B'] })
  if (!task) expect(choose('B').ok).toBe(true)
  const saved = JSON.stringify(writtenPlaces(value))
  expect(() => choose('A')).toThrow('attached conversation')
  expect(JSON.stringify(writtenPlaces(value))).toBe(saved)
  const reopened = tidy(JSON.parse(saved))
  expect(records.ownOf(reopened, key)).toBe('B')
  expect(records.sessionsAt(reopened, key)).toEqual(task ? ['A', 'B'] : ['B'])
  expect(reopened.sessions.A).toMatchObject({ ...(task ? { task: true } : {}), label: 'Root', token, stated: { state: 'needs-you', since: 1 } })
  expect(Boolean(reopened.sessions.A?.detached)).toBe(!task)
  expect(records.homeOf(reopened, 'A')).toBe(task ? key : null)
})

test('a custom name survives program updates, reload and id changes without selecting the history', () => {
  const value = tidy({
    places: { [key]: { sessions: ['old', 'own'], current: 'own', own: 'own' } },
    sessions: { old: { label: 'Prompt', detached: 'then' }, own: { home: key } },
  })
  const records = sessionRecords(moduleId, {
    readPlaces: () => ({ ok: true, value }),
    change(_, edit): Result<Places> { edit(value); return { ok: true, value } },
  })
  expect(records.rename('/project', key, 'old', ' Saved ').ok).toBe(true)
  records.describe(value, 'old', { label: 'Program' })
  expect(tidy(writtenPlaces(value)).sessions.old?.customName).toBe('Saved')
  expect(value.places[key]?.current).toBe('own')
  expect(records.detach('/project', key, 'old').ok).toBe(true)
  expect(value.sessions.old?.customName).toBe('Saved')
  expect(() => records.rename('/project', key, 'old', 'Stale')).toThrow()
  expect(records.rename('/project', key, 'own', 'Current').ok).toBe(true)
  expect(records.follow('/project', 'own', 'next').ok).toBe(true)
  expect(value.sessions.next?.customName).toBe('Current')
  value.sessions.next!.working = 'now'
  expect(() => records.detach('/project', key, 'next')).toThrow()
  expect(value.places[key]?.current).toBe('next')
})
