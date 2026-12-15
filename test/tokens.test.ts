import { describe, expect, test } from 'bun:test'

import type { Place } from '../src/page/place.ts'
import { Guards, Tokens, type GuardsPort, type Started, type TokenRun, type TokensPort, type TokensRecord, type Told } from '../src/run/tokens.ts'
import type { Unviewed } from '../src/run/watch.ts'

/*
 * The tokens of the Runs core, moved from each agent module's `Runs` with the cases its tests held: where a token
 * was started, what it was told, what a host is answered about it, and its guards. Driven through a fake port: a
 * record and files in memory.
 */

const A = 'aaaaaaaa-0000-4000-8000-000000000001'
const B = 'bbbbbbbb-0000-4000-8000-000000000002'
const TOKEN = 'tok-0123456789abcdefghijkl'
const DIR = '/p/one'
const HERE: Place = { epic: 'e1', parts: ['p1'], kehikko: { key: 'k1' } }
const THERE: Place = { epic: 'e2', parts: [], kehikko: null }
const keyOf = (place: Place) => `${place.epic}/${place.parts.join(',')}`

type Run = TokenRun<Place> & { step?: string }

function run(over: Partial<Run> = {}): Run {
  return { what: 'session', id: A, settled: A, token: TOKEN, ended: false, projectPath: DIR, projectId: null, cwd: DIR, key: keyOf(HERE), place: HERE, at: null, doors: [{ name: 'one' }], plugin: '/kit/a', ...over }
}

function world(over: Partial<TokensPort<Run, TokensRecord, Place, string, string>> = {}) {
  const runs: Run[] = []
  const record: TokensRecord = { places: { [keyOf(HERE)]: { epic: 'e1', parts: ['p1'], kehikko: null, sessions: [A] } }, sessions: {} }
  const told = new Map<string, Told<string>>()
  const shared = { issued: new Map<string, Started<Place>>(), placed: new Map<string, string>(), unviewed: new Map<string, Unviewed>() }
  let changed = 0
  const port: TokensPort<Run, TokensRecord, Place, string, string> = {
    now: () => 0,
    log: () => {},
    schedule: () => () => {},
    runs: () => runs,
    find: (id) => runs.find((one) => one.id === id || one.settled === id) ?? null,
    changed: () => void (changed += 1),
    become: () => {},
    read: () => ({ ok: true, value: record }),
    mark: () => ({ ok: true }),
    markAll: () => ({ ok: true }),
    isId: (id) => id === A || id === B,
    isToken: (token) => token.startsWith('tok-'),
    root: (projectPath) => (projectPath ? { ok: true, value: projectPath } : { ok: false, error: 'none' }),
    placeKey: keyOf,
    placeAt: (places, key) => {
      const at = places?.places[key]
      return at ? { epic: at.epic, parts: [...at.parts], kehikko: null } : null
    },
    homeOf: (places, id) => Object.entries(places.places).find(([, at]) => at.sessions.includes(id))?.[0] ?? null,
    byToken: (places, token) => {
      const id = Object.keys(places.sessions).find((one) => places.sessions[one]?.token === token)
      return id ? { id, home: Object.entries(places.places).find(([, at]) => at.sessions.includes(id))?.[0] ?? null } : null
    },
    stepOf: (one, conversation) => (one && (one.settled ?? one.id) === conversation && one.step ? { module: 'm', epic: 'e1', id: one.step } : undefined),
    standing: () => ({ state: 'busy' }),
    exists: () => true,
    work: async (folder) => `work of ${folder}`,
    toldFile: (token) => `/told/${token}`,
    readTold: (file) => told.get(file) ?? null,
    ...over,
  }
  return { tokens: new Tokens(port, shared), runs, record, told, shared, changed: () => changed }
}

describe('where a token was started', () => {
  test('its run, else what this process gave out, else what the module kept', () => {
    const kept: Started<Place> = { projectPath: '/kept', projectId: null, place: THERE }
    const w = world({ startedKept: (token) => (token === 'tok-kept-0123456789abcdef' ? kept : null) })
    w.tokens.issue(TOKEN, { projectPath: DIR, projectId: 'id', place: THERE })
    expect(w.tokens.startedOf(TOKEN)).toEqual({ projectPath: DIR, projectId: 'id', place: THERE })
    w.runs.push(run())
    expect(w.tokens.startedOf(TOKEN)?.place).toBe(HERE)
    w.runs[0]!.placeless = true
    expect(w.tokens.startedOf(TOKEN)?.placeless).toBe(true)
    expect(w.tokens.startedOf('tok-kept-0123456789abcdef')).toBe(kept)
    expect(w.tokens.startedOf('tok-none-0123456789abcdef')).toBeNull()
  })

  test('a run filed under another place takes it at once, and the module hears of it', () => {
    const moved: Place[] = []
    const w = world({ placeMoved: (_token, started) => void moved.push(started.place) })
    w.runs.push(run())
    expect(w.tokens.holding(A, THERE)).toBe(true)
    expect(w.runs[0]!.at).toBe(THERE)
    expect(w.tokens.startedOf(TOKEN)?.place).toBe(THERE)
    expect(moved).toEqual([THERE])
    expect(w.changed()).toBe(1)
    expect(w.tokens.holding(B, THERE)).toBe(false)
  })

  /* Jalez/kehikko-codex#121: a module lists a run at the place its `key` names, so a run that kept its launch key
     was still listed, and opened, at the space it was moved out of. */
  test('a run filed under another place is on that place: its key moves with it, there and back', () => {
    const w = world()
    w.runs.push(run())
    expect(w.tokens.holding(A, THERE)).toBe(true)
    expect(w.runs[0]!.key).toBe(keyOf(THERE))
    expect(w.tokens.startedOf(TOKEN)?.place).toBe(THERE)
    expect(w.tokens.holding(A, HERE)).toBe(true)
    expect(w.runs[0]!.key).toBe(keyOf(HERE))
    expect(w.runs[0]!.at).toBe(HERE)
    expect(w.tokens.startedOf(TOKEN)?.place).toBe(HERE)
    expect(w.tokens.holding(A, THERE)).toBe(true)
    expect(w.runs[0]!.key).toBe(keyOf(THERE))
    /* Nothing is restarted: the same run, not ended. */
    expect(w.runs).toHaveLength(1)
    expect(w.runs[0]!.ended).toBe(false)
  })

  test('a run told of no place stays where it is', () => {
    const w = world()
    w.runs.push(run())
    expect(w.tokens.holding(A, null)).toBe(true)
    expect(w.runs[0]!.key).toBe(keyOf(HERE))
  })

  test('the newest five hundred are remembered', () => {
    const w = world()
    for (let n = 0; n < 501; n++) w.tokens.issue(`tok-${n}`, { projectPath: DIR, projectId: null, place: HERE })
    expect(w.shared.issued.size).toBe(500)
    expect(w.shared.issued.has('tok-0')).toBe(false)
  })

  test('its doors and its folder while it runs; the kept doors after', () => {
    const w = world({ doorsKept: () => ['kept'] })
    expect(w.tokens.doorNamesOf(TOKEN)).toEqual(['kept'])
    expect(w.tokens.kitOf(TOKEN)).toBeNull()
    w.runs.push(run())
    expect(w.tokens.doorNamesOf(TOKEN)).toEqual(['one'])
    expect(w.tokens.kitOf(TOKEN)).toBe('/kit/a')
  })
})

describe('what it was told', () => {
  test('by its token, or by the token the record gave the conversation', () => {
    const w = world()
    w.told.set(`/told/${TOKEN}`, { said: 'the words' })
    expect(w.tokens.toldOf(TOKEN)).toBe('the words')
    expect(w.tokens.toldOf('not a token')).toBeNull()
    expect(w.tokens.toldFor(DIR, B)).toBeNull()
    w.record.sessions[B] = { label: '', token: TOKEN }
    expect(w.tokens.toldFor(DIR, B)).toBe('the words')
    expect(w.tokens.toldFor(DIR, 'not an id')).toBeNull()
  })
})

describe('what a host is answered', () => {
  test('the place of a run here, with the kehikko it was opened on and its step', () => {
    const w = world()
    w.runs.push(run({ step: 's1' }))
    expect(w.tokens.placeOf(TOKEN, null)).toEqual({ conversation: A, epic: 'e1', parts: ['p1'], kehikko: 'k1', space: ['e1', 'p1'], step: { module: 'm', epic: 'e1', id: 's1' } })
  })

  test('a conversation the person disconnected belongs nowhere, and is closed', async () => {
    const w = world()
    w.record.places[keyOf(HERE)]!.sessions = []
    w.record.sessions[A] = { label: '', token: TOKEN, detached: true } as never
    w.runs.push(run())
    expect(w.tokens.placeOf(TOKEN, null)).toBeNull()
    expect(w.tokens.closedFor(TOKEN, null)).toBe(true)
    expect(await w.tokens.recordedPlace(TOKEN, null)).toEqual({ ok: true, place: null, closed: true })
  })

  test('by the record, for a token no run here holds', async () => {
    const w = world()
    w.record.sessions[A] = { label: '', token: TOKEN }
    expect(w.tokens.placeOf(TOKEN, DIR)?.conversation).toBe(A)
    expect(await w.tokens.recordedPlace('tok-none-0123456789abcdef', DIR)).toEqual({ ok: true, place: null })
  })

  test('facts: a run here works in its folder; one elsewhere is said by the watch, the program, or not at all', async () => {
    const w = world()
    w.told.set(`/told/${TOKEN}`, { board: { warned: [1] } })
    w.runs.push(run())
    expect(await w.tokens.factsOf(TOKEN, A, DIR)).toEqual({ running: true, working: true, work: [`work of ${DIR}`], warned: [1] })
    w.runs.length = 0
    w.shared.unviewed.set(A, { session: A, projectPath: DIR, at: { ...HERE, sessions: [] } as never, label: '', state: 'finished', since: 0, turned: true })
    expect(await w.tokens.factsOf(TOKEN, A, DIR)).toEqual({ running: true, working: false, warned: [1] })
    w.shared.unviewed.clear()
    expect(await w.tokens.factsOf(TOKEN, A, DIR)).toEqual({ running: false, warned: [1] })
    w.shared.placed.set(TOKEN, DIR)
    expect(await w.tokens.factsOf(TOKEN, A, DIR)).toEqual({ warned: [1] })
    const asked = world({ runningNow: async () => false })
    expect(await asked.tokens.factsOf(TOKEN, A, DIR)).toEqual({ running: false })
    const working = world({ runningNow: async () => ({ working: true }) })
    expect(await working.tokens.factsOf(TOKEN, A, DIR)).toEqual({ running: true, working: true })
  })
})

describe('guards', () => {
  function guards(over: Partial<GuardsPort<Run, TokensRecord, string, string>> = {}) {
    const files = new Map<string, string[]>()
    const logged: string[] = []
    const kept = new Map<string, { at: number; guards: string[] }>()
    const port: GuardsPort<Run, TokensRecord, string, string> = {
      now: () => 0,
      log: (line) => void logged.push(line),
      schedule: () => () => {},
      runs: () => [],
      find: () => null,
      changed: () => {},
      become: () => {},
      read: () => ({ ok: false, error: 'none' }),
      mark: () => ({ ok: true }),
      markAll: () => ({ ok: true }),
      guardsFile: (token, to, kit) => (to === 'read' && !token.startsWith('tok-') ? null : `${kit ?? '/g'}/${token}`),
      readGuards: (file) => (files.has(file) ? { at: 1, guards: files.get(file)! } : null),
      writeGuards: (file, list) => void files.set(file, list),
      guarded: async () => {
        throw new Error('no host')
      },
      guardsWhat: 'command',
      ...over,
    }
    return { guards: new Guards(port, kept), files, logged, kept }
  }

  test('kept in memory, and on disk when they change', () => {
    const g = guards()
    let wrote = 0
    g.guards.keepGuards(TOKEN, ['a'])
    expect(g.files.get(`/g/${TOKEN}`)).toEqual(['a'])
    g.files.delete(`/g/${TOKEN}`)
    g.guards.keepGuards(TOKEN, ['a'])
    expect(g.files.has(`/g/${TOKEN}`)).toBe(false)
    wrote = g.files.size
    expect(wrote).toBe(0)
    expect(g.guards.keptGuards(TOKEN)?.guards).toEqual(['a'])
    g.guards.keepGuards('other', ['b'], '/kit')
    expect(g.files.get('/kit/other')).toEqual(['b'])
  })

  test('read from disk only where the module says, after a restart', () => {
    const g = guards()
    g.files.set(`/g/${TOKEN}`, ['x'])
    g.files.set('/g/other', ['y'])
    expect(g.guards.keptGuards(TOKEN)).toEqual({ at: 1, guards: ['x'] })
    expect(g.guards.keptGuards('other')).toBeNull()
  })

  test('the newest 256 are kept in memory', () => {
    const g = guards({ guardsFile: () => null })
    for (let n = 0; n < 257; n++) g.guards.keepGuards(`t${n}`, [])
    expect(g.kept.size).toBe(256)
    expect(g.kept.has('t0')).toBe(false)
  })

  test('a guard that cannot be decided runs as written, and says why', async () => {
    const g = guards()
    expect(await g.guards.guard(A, TOKEN, {}, true)).toBeNull()
    expect(g.logged).toEqual(['a guard could not be decided, the command runs as written — no host'])
    const answered = guards({ guarded: async () => 'deny' })
    expect(await answered.guards.guard(A, TOKEN, {}, true)).toBe('deny')
  })
})
