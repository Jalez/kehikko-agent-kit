import { expect, test } from 'bun:test'
import { DECISION_EVENT, turnEnd } from 'kehikot-module-protocol'
import { sessionActivity } from '../src/record/activity.ts'
import { decisionPriority, decisionRows } from '../src/run/decision-commands.ts'
import type { ActivityRow } from '../src/run/rows.ts'

const project = '/example'
const moduleId = 'kehikot.example'
const session = 'one'
const entry = { label: 'One', added: '2026-01-01', lastActive: null }
const places = { places: {}, sessions: { one: { ...entry, decisions: [] as import('../src/run/decisions.ts').Decision[] } } }
const rows = sessionActivity({
  module: moduleId, PLACE_TOKEN: /^key$/, placedKeys: new Map(),
  readPlaces: () => ({ ok: true, value: places }),
  byToken: () => ({ id: session, home: 'private' }), homeOf: () => null,
  tokenFor: () => null, unavailable: () => true,
  placeAt: () => { throw Error('unavailable place was read') },
  placeEntryFor: () => null, placeSpace: () => '',
  sameProject: (run, path) => run.projectPath === path,
  saidName: one => one.label, endOf: () => turnEnd({ told: null, waking: 0 }),
  cutOffWords: () => ({ said: '', detail: '' }),
  decisionRows: decisionRows.bind(null, moduleId), decisionPriority,
})

test('independent questions survive unrelated work, unavailable placement and the row cap', () => {
  const decisions = ['first', 'second'].map(id => ({ id, at: 1, text: 'Proceed?', choices: [] }))
  const questions = rows.recordRows({ places: {}, sessions: { one: { ...entry, decisions } } }, project, 2)
  const work: ActivityRow[] = Array.from({ length: 64 }, (_, i) => ({
    id: String(i), project, label: 'Work', detail: '', state: 'working', since: 2,
  }))
  const listed = rows.activityRows([], project, [], [...work, ...questions])
  expect(listed).toHaveLength(64)
  expect(listed.slice(0, 2).map(row => row.id)).toEqual(['one:decision:first', 'one:decision:second'])
  for (const row of listed.slice(0, 2)) {
    expect(row.question?.to).toEqual({ module: moduleId, session })
    expect(row.place).toBeUndefined()
  }
  expect(rows.activityRows([], '/other', [], listed)).toEqual([])
})

test('a switched token or another module cannot report, and decisions do not replace each other', () => {
  const asked: string[] = []
  const reports: Parameters<typeof rows.tellAdopted>[0] = {
    projects: new Set([project]), toldAdopted: new Map<string, ActivityRow>(),
    switchedToken: () => true, now: () => 1, know() {}, changed() {},
    activity: () => [...reports.toldAdopted.values()], shownIn: () => false,
    answerWay: () => 'unreachable' as const,
    keepDecision: (_project: string, _session: string, question: { id: string }) => { asked.push(question.id) },
  }
  expect(rows.tellAdopted(reports, 'key', 'done', 'Finished')).toBeNull()
  reports.switchedToken = () => false
  expect(rows.tellVouched(reports, 'key', 'done', 'Finished', {
    project, conversation: session, address: { module: 'kehikot.other', session },
  })).toBeNull()
  expect(reports.toldAdopted.size).toBe(0)
  rows.tellAdopted(reports, 'key', 'done', 'Finished')
  expect(reports.toldAdopted.get(session)?.place).toBeUndefined()
  expect(reports.toldAdopted.size).toBe(1)
  for (let i = 0; i < 2; i++) rows.tellAdopted(reports, 'key', DECISION_EVENT, 'Proceed?')
  expect(new Set(asked).size).toBe(2)
  expect(reports.toldAdopted.size).toBe(0)
})

test('a cached question loses its stale placement without changing its recipient', () => {
  const cached: ActivityRow = {
    project, session, id: 'one:decision:a', state: 'attention', event: DECISION_EVENT,
    since: 1, label: 'Proceed?', detail: '', place: { epic: 'old', space: ['old'] },
    question: { text: 'Proceed?', to: { module: moduleId, session } },
  }
  const [current] = rows.currentActivity(() => false, [], project, [], [cached])
  expect(current?.place).toBeUndefined()
  expect(current?.question).toEqual(cached.question)
  expect(cached.place?.epic).toBe('old')
})

test('a live permission request needs a settled recipient and never follows a switch', () => {
  const run = {
    what: 'session', id: 'temporary', projectPath: project, ended: false, state: 'needs-you' as const,
    stateSince: 2, startedAt: 1, seen: false, turned: true, looking: new Set<string>(),
    at: null, joined: null, turnEnd: null, settled: null, label: 'Work', found: [],
    waiting: { permission: { tool: 'read', command: 'file' } },
  }
  expect(rows.activityRows([run])[0]?.question).toBeUndefined()
  expect(rows.activityRows([{ ...run, settled: session }])[0]?.question?.to).toEqual({ module: moduleId, session })
  expect(rows.activityRows([{ ...run, settled: session, switchedTo: 'other' }])).toEqual([])
})
