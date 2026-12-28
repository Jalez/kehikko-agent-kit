import { expect, test } from 'bun:test'
import { openStep } from '../src/page/open-step.js'
import { assertAvailable, attachedIds, AttachmentConflict, replaceAttached, reserveStart, SessionStarts } from '../src/record/attachment.js'
import { onlyEntry } from '../src/run/opening.js'

function saved() {
  return {
    places: { root: { epic: null, parts: [], kehikko: null, sessions: ['A', 'B'], own: 'B', current: 'B' } },
    sessions: {
      A: { task: true as const, home: 'root', decision: { to: { session: 'A' }, text: 'Continue?' } },
      B: { home: 'root' },
    },
  }
}

test('restart restores B without rewriting the task, its home or its private recipient', () => {
  const record = JSON.parse(JSON.stringify(saved())) as ReturnType<typeof saved>
  const attached = attachedIds(record, 'root')
  expect(attached).toEqual(['B'])
  const listing = { attached, own: 'B', program: { found: 'bin', lacks: null },
    sessions: [{ id: 'A', task: true, lastActive: 123 }, { id: 'B', lastActive: null }] }
  expect(openStep(listing, 'A')).toEqual({ do: 'open', session: 'B' })
  expect(openStep({ ...listing, sessions: listing.sessions.slice(0, 1) }).do).toBe('unavailable')
  expect(onlyEntry(record, 'B', () => 'root', attachedIds)).toBe(record.places.root)
  assertAvailable(record, 'root', 'B')
  expect(() => reserveStart(record, 'root', 'new')).toThrow(AttachmentConflict)
  expect(record).toEqual(saved())
})

test('stale evidence, promoted tasks and personal conflicts require a new choice', () => {
  for (const change of [
    { places: { root: { ...saved().places.root, current: 'A' } } },
    { places: { root: { ...saved().places.root, own: undefined } } },
    { sessions: { ...saved().sessions, B: {} } },
    { sessions: { ...saved().sessions, A: { home: 'root' } } },
    { sessions: { ...saved().sessions, A: { ...saved().sessions.A, kept: true as const } } },
  ]) {
    const record = { ...saved(), ...change }
    const before = structuredClone(record)
    expect(attachedIds(record, 'root')).toEqual(['A', 'B'])
    expect(() => replaceAttached(record, 'root', 'B', ['B'], 0)).toThrow(AttachmentConflict)
    expect(record).toEqual(before)
  }
})

test('simultaneous resumes share one launch and refuse competing starts', async () => {
  const starts = new SessionStarts<string>()
  let launches = 0
  const start = (id: string | null) => starts.start('project', 'root', id, false, async () => {
    launches++
    return 'opened'
  }, () => 'refused')
  expect(await Promise.all([start('B'), start('B'), start(null), start('A')])).toEqual(['opened', 'opened', 'refused', 'refused'])
  expect(launches).toBe(1)
})
