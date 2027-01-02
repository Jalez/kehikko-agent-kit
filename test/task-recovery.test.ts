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

test('ordinary opening offers waiting tasks in a task-only space', () => {
  const listing = {
    program: { found: 'bin', lacks: null }, own: null, attached: ['A'],
    sessions: [{ id: 'A', task: true, attention: true as const, lastActive: 123 }],
  }
  expect(openStep(listing)).toEqual({ do: 'choose' })
  expect(openStep({ ...listing, sessions: [{ ...listing.sessions[0]!, missing: true }] }).do).toBe('choose')
  expect(openStep({ ...listing, sessions: [...listing.sessions, { ...listing.sessions[0]!, id: 'C' }] }).do).toBe('choose')
})

test('an explicit Go to it targets the asker alongside a personal chat', async () => {
  const { itemSession, showStep } = await import('../src/page/conversations.js')
  const listing = {
    program: { found: 'bin', lacks: null }, attached: ['B'], own: 'B',
    sessions: [
      { id: 'A', task: true, running: false, lastActive: 1, label: 'Task' },
      { id: 'B', running: true, lastActive: 2, label: 'Personal' },
    ],
  }
  expect(openStep(listing)).toEqual({ do: 'open', session: 'B' })
  const show = { subject: 'agent-session', id: itemSession('A:decision:one')!, at: 'first' }
  const isNews = (ask: typeof show, acted: { at?: string | null } | null) => ask.at !== acted?.at
  const stepped = (rows: typeof listing | null, acted: typeof show | null = null) =>
    showStep(show, acted, rows, (ask, was) => isNews({ ...ask, at: ask.at ?? '' }, was))
  expect(stepped(null)).toEqual({ do: 'wait' })
  expect(stepped(listing)).toEqual({ do: 'switch', session: 'A' })
  expect(showStep(show, null, { ...listing, homes: { A: 'Another space' } }, () => true)).toEqual({ do: 'not-here' })
  expect(stepped(listing, show)).toEqual({ do: 'none' })
  expect(stepped({ ...listing, sessions: listing.sessions.slice(1) })).toEqual({ do: 'not-here' })
})
