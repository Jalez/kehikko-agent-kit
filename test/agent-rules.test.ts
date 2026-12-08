import { describe, expect, test, beforeEach } from 'bun:test'
import type { ServiceProvider, WorkQueue } from 'kehikot-module-protocol'

import { answerFor, answers, elsewhereStep, readAnswered, stillAnswered } from '../src/page/answers.ts'
import { hadTurn, restartOf, resumeWhen } from '../src/record/restart.ts'
import { inboxLabel, isPlaceName, placeName, saidName, sessionName } from '../src/serve/names.ts'
import { AGENT_DEFAULTS, agentSettingFields, agentSettingIssue, agentSettingsOf, modelIssue } from '../src/serve/settings.ts'
import { settledTop, topOf, type Lineage } from '../src/serve/top.ts'
import { folderOf, inFolders, resumeFolder, startFolder } from '../src/serve/folder.ts'
import { liveState } from '../src/serve/live.ts'
import { WorkQueueLookup, readWorkQueue, restartNote } from '../src/serve/work-queue.ts'

describe('the remembered "Open a copy anyway / Leave it" answer', () => {
  beforeEach(() => localStorage.clear())
  const there = { kind: 'interactive', pid: 4242, since: 1000 }

  test('stands for the same process, and lapses for another or a restarted one', () => {
    const kept = answerFor('leave', there)!
    expect(stillAnswered(kept, there)).toBe(true)
    expect(elsewhereStep(kept, there)).toBe('left')
    expect(elsewhereStep(kept, { ...there, since: 2000 })).toBe('ask')
    expect(elsewhereStep(kept, { ...there, pid: 1 })).toBe('ask')
    expect(elsewhereStep(answerFor('copy', there), there)).toBe('copy')
  })

  test('is never tied to a background process or one with no pid', () => {
    expect(answerFor('copy', { kind: 'background', pid: 1, since: 1 })).toBeNull()
    expect(answerFor('copy', { kind: 'interactive', pid: null })).toBeNull()
  })

  test('kept across a reload, per project and conversation, under the module’s own name', () => {
    const store = answers('kehikot.example.elsewhere')
    store.keep('project-1', 'conv', answerFor('leave', there))
    expect(answers('kehikot.example.elsewhere').read('project-1', 'conv')).toEqual({ answer: 'leave', pid: 4242, since: 1000 })
    expect(answers('kehikot.other.elsewhere').read('project-1', 'conv')).toBeNull()
    expect(store.read('project-2', 'conv')).toBeNull()
    store.keep('project-1', 'conv', null)
    expect(localStorage.length).toBe(0)
  })

  test('what is not an answer is not read as one', () => {
    for (const bad of [null, {}, { answer: 'x', pid: 1 }, { answer: 'copy', pid: 0 }, { answer: 'copy', pid: 1, since: 'x' }]) expect(readAnswered(bad)).toBeNull()
  })
})

describe('a sub-agent’s conversation resolves to its parent', () => {
  const world = (rows: Record<string, Lineage | null>) => async (id: string) => (Object.hasOwn(rows, id) ? rows[id] : undefined)

  test('top-level is itself; a sub-agent its root, else up its parents', async () => {
    const lineage = world({ top: null, sub: { parent: 'mid', root: null }, mid: { parent: 'top', root: null }, rooted: { parent: 'gone', root: 'top' } })
    expect(await topOf('top', lineage)).toEqual({ id: 'top' })
    expect(await topOf('sub', lineage)).toEqual({ id: 'top' })
    expect(await topOf('rooted', lineage)).toEqual({ id: 'top' })
    expect(await settledTop('sub', lineage)).toBe('top')
  })

  test('no record is null; a parent that is not here is an orphan, and settles as nothing', async () => {
    const lineage = world({ orphan: { parent: 'gone', root: null }, loop: { parent: 'loop2', root: null }, loop2: { parent: 'loop', root: null } })
    expect(await topOf('none', lineage)).toBeNull()
    expect(await topOf('orphan', lineage)).toEqual({ orphan: 'orphan' })
    expect(await settledTop('orphan', lineage)).toBeNull()
    expect(await topOf('loop', lineage)).toEqual({ orphan: 'loop' })
  })

  test('a program whose sub-agents share their parent’s id: every recorded id is its own', async () => {
    expect(await topOf('x', async () => null)).toEqual({ id: 'x' })
  })
})

describe('one restart state', () => {
  test('both marks read back, nothing else', () => {
    expect(restartOf({ turned: true, resumeLine: true })).toEqual({ turned: true, resumeLine: true })
    expect(restartOf({ turned: 'yes', resumeLine: 1 })).toEqual({})
  })

  test('a turn kept in the record counts after a restart; an empty settled conversation does not', () => {
    expect(hadTurn({ turned: false, settled: null }, { turned: true })).toBe(true)
    expect(hadTurn({ turned: false, settled: 'x', unsaid: true })).toBe(false)
    expect(hadTurn({ turned: false, settled: 'x' })).toBe(true)
    expect(hadTurn({ turned: false, settled: null })).toBe(false)
  })

  test('resumed at once only by a program that wakes in the background; the rest when next opened', () => {
    expect(resumeWhen(true, true)).toBe('now')
    expect(resumeWhen(true, false)).toBe('later')
    expect(resumeWhen(false, true)).toBe('nothing')
  })
})

describe('one settings shape', () => {
  const words = { resume: 'Carries on.', model: 'as the program names it.', folders: 'More folders.' }
  const extra = { key: 'mode', label: 'Mode', description: 'A mode.', scope: 'project' as const, type: 'boolean' as const, default: false, personOnly: true }
  const fields = agentSettingFields(words, [extra])

  test('the same keys in the same order in every module, a program’s own after the model', () => {
    expect(fields.map((one) => one.key)).toEqual(['resumeCutOff', 'model', 'mode', 'folders', 'remindTurnEnd', 'wakeOnMessages', 'actOnMessages'])
    expect(agentSettingFields(words).map((one) => one.key)).toEqual(['resumeCutOff', 'model', 'folders', 'remindTurnEnd', 'wakeOnMessages', 'actOnMessages'])
    expect(fields.every((one) => one.personOnly)).toBe(true)
  })

  test('read off a file: the default for what it cannot be', () => {
    const read = agentSettingsOf({ resumeCutOff: false, model: 'bad "model"', wakeOnMessages: 'yes', folders: ['/x'] }, fields, (raw) => (Array.isArray(raw) ? raw : []))
    expect(read).toEqual({ ...AGENT_DEFAULTS, resumeCutOff: false, folders: ['/x'] })
    expect(agentSettingsOf({ model: 'opus[1m]' }, fields, () => []).model).toBe('opus[1m]')
  })

  test('a model is one name; folders are the module’s to check', () => {
    expect(modelIssue('provider/model-5.5')).toBeNull()
    expect(modelIssue('-two')).not.toBeNull()
    expect(agentSettingIssue(fields, 'folders', ['/'], () => 'no')).toBe('no')
    expect(agentSettingIssue(fields, 'nope', 1, () => null)).toContain('no setting')
  })
})

describe('one conversation name', () => {
  test('its own label, else folder, branch, the program’s end of its id, when it started', () => {
    expect(saidName({ label: 'fix the bug', projectPath: '/p/app', id: 'abcdefgh12345678' }, 'head')).toBe('fix the bug')
    const at = new Date(2026, 10, 30, 10, 43).getTime()
    expect(saidName({ label: '', projectPath: '/p/app', id: 'abcdefgh12345678', branch: 'main', started: at }, 'head')).toBe('app (main) · abcdefgh · started 30 Nov 10:43')
    expect(saidName({ label: '', projectPath: '/p/app', id: 'abcdefgh12345678' }, 'tail', () => 'dev')).toBe('app (dev) · 12345678')
  })

  test('a place’s own name says nothing on an Inbox line', () => {
    const name = placeName('/p/app', { space: [{ id: 'a', name: 'Auth' }, { id: 'b' }], kehikkoName: 'Wide' })
    expect(name).toBe('app · Auth › b · Wide')
    expect(isPlaceName(name, '/p/app')).toBe(true)
    expect(inboxLabel(name, '/p/app', 'its title')).toBe('its title')
    expect(sessionName(['a\u0007', ' b '])).toBe('a · b')
  })
})

describe('the work queue, kept where the module says', () => {
  const descriptor: WorkQueue = { name: 'Lane Keeper', run: { test: "lane take -- {command}" }, cli: 'lane', tool: 'lane_take', direct: 'LANE_SKIP=1', marks: [] }
  const provider: ServiceProvider = { module: 'kehikot.lanes', name: 'Lanes', descriptor, placed: null }

  test('read at start, written when it changes, nothing on disk of its own', async () => {
    const written: (WorkQueue | null)[] = []
    const lookup = new WorkQueueLookup(async () => [provider], { read: () => null, write: (queue) => void written.push(queue) })
    expect(await lookup.fresh()).toEqual(descriptor)
    expect(written).toEqual([descriptor])
    expect(new WorkQueueLookup(async () => null, { read: () => descriptor, write: () => {} }).current()).toEqual(descriptor)
    expect(readWorkQueue({ nope: 1 })).toBeNull()
    expect(restartNote(descriptor, null)).toContain('(lane_take and the others)')
  })
})

describe('where a conversation runs: the folder the host sent, and the same folder on every resume', () => {
  const ok = (folder: string) => ({ ok: true as const, folder, env: { GIT_CEILING_DIRECTORIES: folder.slice(0, folder.lastIndexOf('/')) } })
  const check = (folder: string) => (folder === '/w/space' ? ok(folder) : { ok: false as const, why: 'It is not a worktree of this project.' })

  test('a start with no folder runs in the project; with one, there, bounded, or is declined in words', () => {
    expect(startFolder('/p', undefined, check)).toEqual({ ok: true, cwd: '/p', env: {}, folder: null })
    expect(startFolder('/p', '/w/space', check)).toEqual({ ok: true, cwd: '/w/space', env: { GIT_CEILING_DIRECTORIES: '/w' }, folder: '/w/space' })
    for (const bad of ['/elsewhere', '', 5]) {
      const said = startFolder('/p', bad, check)
      expect(said.ok).toBe(false)
      expect(!said.ok && said.why.length).toBeGreaterThan(3)
    }
  })

  test('a resume runs where it was started, checked again, or is refused naming the folder — never in the project', () => {
    expect(resumeFolder('/p', '/w/space', check)).toMatchObject({ ok: true, cwd: '/w/space', folder: '/w/space' })
    expect(resumeFolder('/p', null, check)).toEqual({ ok: true, cwd: '/p', env: {}, folder: null })
    const gone = resumeFolder('/p', '/w/removed', check)
    expect(gone.ok).toBe(false)
    expect(!gone.ok && gone.why).toContain('/w/removed')
  })

  test('the folder kept in a record reads back as an absolute path, or not at all', () => {
    expect(folderOf({ folder: '/w/space' })).toEqual({ folder: '/w/space' })
    for (const bad of [undefined, null, {}, { folder: 'rel' }, { folder: 3 }, { folder: '/a\nb' }]) expect(folderOf(bad)).toEqual({})
  })
})

describe('the live state: worked out from what the program says and what the person did', () => {
  const base = { said: null, turned: true, looking: false, looked: false } as const

  test('the program’s words win; the screen is read only when it said nothing', () => {
    expect(liveState(null, { ...base, said: 'working', screen: 'finished' })?.state).toBe('working')
    expect(liveState(null, { ...base, screen: 'finished' })?.state).toBe('finished')
    expect(liveState('working', { ...base })).toBeNull()
    expect(liveState('working', { ...base, said: 'working' })).toBeNull()
  })

  test('no question before a first turn; working or finishing is a turn', () => {
    expect(liveState(null, { ...base, turned: false, said: 'needs-you' })).toBeNull()
    expect(liveState(null, { ...base, turned: false, said: 'working' })).toEqual({ state: 'working', turned: true, seen: false })
    expect(liveState('working', { ...base, said: 'needs-you' })?.state).toBe('needs-you')
  })

  test('seen is on screen now, or a question looked at before', () => {
    expect(liveState('working', { ...base, said: 'needs-you', looked: true })?.seen).toBe(true)
    expect(liveState('working', { ...base, said: 'finished', looked: true })?.seen).toBe(false)
    expect(liveState('working', { ...base, said: 'finished', looking: true })?.seen).toBe(true)
  })
})

test('a model name may have spaces and brackets, never a leading dash or a quote', () => {
  expect(modelIssue('Flash 3 (High)')).toBeNull()
  expect(modelIssue('anthropic/claude-sonnet-5-5')).toBeNull()
  for (const bad of ['--yolo', '"x"', ' x', 'a\nb']) expect(modelIssue(bad)).not.toBeNull()
})

describe('the program asked about each conversation in the folder it ran in', () => {
  const filed: Record<string, string[]> = { '/p': ['a', 'b'], '/w/space': ['c'] }
  const asked: string[] = []
  const program = {
    name: 'stand-in',
    sessions: async (folder: string, also: readonly string[] = []) => {
      asked.push(`sessions ${folder} ${also.join(',')}`)
      return [...new Set([...(filed[folder] ?? []), ...also.filter((id) => filed[folder]?.includes(id))])].map((id) => ({ id }))
    },
    settled: async (folder: string, id: string, _since: number) => (filed[folder]?.includes(id) ? id : null),
    topOf: async (folder: string, id: string) => (filed[folder]?.includes(id) ? { id } : null),
  }
  const where = (_project: string, id: string) => (id === 'c' ? '/w/space' : null)

  test('one that ran in a folder is found there; one with none, in the project, as before', async () => {
    const it = inFolders(program, where)
    expect(it.name).toBe('stand-in')
    expect(await it.settled('/p', 'c', 0)).toBe('c')
    expect(await it.settled('/p', 'a', 0)).toBe('a')
    expect(await it.topOf('/p', 'c')).toEqual({ id: 'c' })
    expect((await it.sessions('/p', ['a', 'c'])).map((one) => one.id).sort()).toEqual(['a', 'b', 'c'])
    expect(asked).toContain('sessions /w/space c')
  })
})
