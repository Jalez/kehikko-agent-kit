import { afterEach, describe, expect, test } from 'bun:test'
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'

import { answerFor, stillAnswered, type Answered } from '../src/page/answers.ts'
import { holdsActivity, sameItems, sameListing, useSessionsCore, type CorePlace, type CoreSaid, type CoreView, type SessionsApi, type SessionsParts, type SessionsTypes } from '../src/page/sessions-core.ts'

/*
 * The state core of the Sessions page over the real React: what a place opens, what a view's socket and
 * its close say to it, and what the feed passes on. The module's rules for a place are stand-ins here; the
 * modules' own tests draw the page from it.
 */

interface Row { id: string; running?: boolean; label?: string; missing?: boolean; elsewhere?: { kind: string; pid: number; startedAt: number } }
interface Listing { program: { found: boolean; lacks?: boolean }; sessions: Row[]; own: string | null; current: string | null }
interface Types extends SessionsTypes {
  place: CorePlace
  listing: Listing
  state: 'working' | 'waiting'
  context: { used: number }
  elsewhere: { kind: string; pid: number; startedAt: number }
  said: CoreSaid<'working' | 'waiting', { used: number }, { kind: string; pid: number; startedAt: number }>
  command: 'compact' | 'clear'
}

const at: CorePlace = { projectPath: '/p', projectId: 'pid', key: 'k1', kehikko: { key: 'k1' }, kehikkoName: 'Main', kehikkoId: null, parts: ['a'], partNames: { a: 'A' } }
const listing = (sessions: Row[], own: string | null = null): Listing => ({ program: { found: true }, sessions, own, current: null })
const kept = new Map<string, string | null>()
const answered = new Map<string, Answered | null>()
const parts: SessionsParts<Types, { label: string }> = {
  id: 'kehikot.test',
  notices: 'notices',
  codes: { moved: 4002, rested: 4001, elsewhere: 4409, missing: 4404 },
  mostViews: 8,
  placeId: (one) => `${one.projectId ?? one.projectPath}\n${one.key}`,
  projectOf: (one) => one.projectId ?? one.projectPath,
  relinked: () => null,
  surplus: (views, shown, most = 8) => views.filter((one) => one.n !== shown).slice(0, Math.max(0, views.length - most)),
  decide: (list, showing = null) => {
    if (!list.program.found) return { do: 'install', update: false }
    const here = list.sessions.filter((one) => !one.missing)
    if (showing && here.some((one) => one.id === showing)) return { do: 'open', session: showing }
    if (list.own && here.some((one) => one.id === list.own)) return { do: 'open', session: list.own }
    return { do: 'open', session: here[0]?.id ?? null }
  },
  connected: (list) => list?.sessions.filter((one) => !one.missing) ?? [],
  showStep: () => ({ do: 'none' }),
  noticeLine: (notice) => ({ epic: 'e', message: notice.label, level: 'done' }),
  remembered: { at: (project) => ({ read: (key) => kept.get(`${project}\n${key}`) ?? null, keep: (key, session) => void kept.set(`${project}\n${key}`, session) }) },
  answers: { read: (scope, session) => answered.get(`${scope}\n${session}`) ?? null, keep: (scope, session, answer) => void answered.set(`${scope}\n${session}`, answer) },
  answerFor,
  stillAnswered,
}

type Core = ReturnType<typeof useSessionsCore<Types>>
let root: Root | null = null
let box: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  box?.remove()
  root = box = null
  kept.clear()
  answered.clear()
})

/** The core with a stand-in server: what it holds after each render, and what was asked of the server. */
async function mount(lists: Listing[], more: Partial<{ hosted: Parameters<typeof useSessionsCore>[0]['hosted']; onSaid: SessionsParts<Types>['onSaid'] }> = {}) {
  const asked: string[] = []
  const feeds: Parameters<NonNullable<SessionsApi<Types>['feed']>>[1][] = []
  const api: SessionsApi<Types> = {
    place: async (path, key) => {
      asked.push(`${path} ${key}`)
      return lists[Math.min(asked.length, lists.length) - 1]!
    },
    rekey: async () => {},
    feed: (_notices, heard) => {
      feeds.push(heard)
      return () => {}
    },
  }
  const held: { now: Core | null } = { now: null }
  function Page() {
    held.now = useSessionsCore<Types>({ at, api, settleMs: 10, hosted: more.hosted ?? null, canvasEpic: 'e', containers: '', show: null }, { ...parts, onSaid: more.onSaid })
    return null
  }
  box = document.body.appendChild(document.createElement('div'))
  root = createRoot(box)
  await act(async () => root!.render(h(Page)))
  await act(async () => {})
  return { held, asked, feeds, core: () => held.now! }
}
const settle = (ms: number) => act(() => new Promise<void>((done) => setTimeout(done, ms)))

describe('the list and what opens', () => {
  test('a place with sessions opens its own, at once, and remembers it', async () => {
    const { core, asked } = await mount([listing([{ id: 's1' }, { id: 's2' }], 's2')])
    expect(asked).toEqual(['/p k1'])
    expect(core().view?.session).toBe('s2')
    expect(core().views).toHaveLength(1)
    expect(kept.get('pid\nk1')).toBe('s2')
  })

  test('a place with none waits for the canvas to settle, then starts a new one', async () => {
    const { core } = await mount([listing([])])
    expect(core().view).toBeNull()
    await settle(30)
    expect(core().view).toMatchObject({ session: null, started: true, kept: false })
  })

  test('the same list read again is the same value', async () => {
    const one = listing([{ id: 's1' }])
    const { core } = await mount([one, structuredClone(one)])
    const first = core().listing
    await act(async () => core().setAgain((n) => n + 1))
    await act(async () => {})
    expect(core().listing).toBe(first)
    expect(sameListing(one, structuredClone(one))).toBe(true)
    expect(sameItems([1], [1])).toBe(true)
    expect(sameItems([1], [2])).toBe(false)
  })

  test('a refused list says the server’s sentence; Try again asks afresh', async () => {
    let fail = true
    const api: SessionsApi<Types> = { place: async () => (fail ? Promise.reject(new Error('No project here.')) : listing([{ id: 's1' }])), rekey: async () => {} }
    const held: { now: Core | null } = { now: null }
    function Page() {
      held.now = useSessionsCore<Types>({ at, api, settleMs: 10, hosted: null, canvasEpic: null, containers: '', show: null }, parts)
      return null
    }
    box = document.body.appendChild(document.createElement('div'))
    root = createRoot(box)
    await act(async () => root!.render(h(Page)))
    await act(async () => {})
    expect(held.now!.refusal).toBe('No project here.')
    fail = false
    await act(async () => held.now!.tryAgain())
    await act(async () => {})
    expect(held.now!.refusal).toBeNull()
    expect(held.now!.trying).toBe(false)
    expect(held.now!.view?.session).toBe('s1')
  })
})

describe('what a view says', () => {
  test('a label, a state, the meter and the module’s own reading', async () => {
    const heard: unknown[] = []
    const { core } = await mount([listing([{ id: 's1', running: true }])], { onSaid: (said) => void heard.push(said) })
    const view = core().view!
    const said = { session: 's1', label: 'Fix it', state: 'working' as const, since: 5, meter: { session: 's1', context: { used: 3 }, ready: null }, typed: true }
    await act(async () => core().said(view, said))
    expect(core().labels).toEqual({ s1: 'Fix it' })
    expect(core().states).toEqual({ s1: { state: 'working', since: 5 } })
    expect(core().contexts).toEqual({ s1: { used: 3 } })
    expect(core().readies).toEqual({ [view.n]: null })
    expect(core().here?.sessions[0]).toMatchObject({ id: 's1', state: 'working', since: 5, context: { used: 3 } })
    expect(core().view?.kept).toBe(true)
    expect(heard).toEqual([said])
  })

  test('open elsewhere: the question stands; an answer of copy, still true, opens the copy unasked', async () => {
    const there = { kind: 'interactive', pid: 7, startedAt: 1 }
    const { core } = await mount([listing([{ id: 's1' }])])
    const view = core().view!
    await act(async () => core().said(view, { session: 's1', elsewhere: there }))
    expect(core().blocked).toEqual({ place: 'pid\nk1', session: 's1', there, left: false })
    /* The server closes the view it started nothing behind: the question stands where it was. */
    await act(async () => core().stood(view, { at: 'closed', code: 4409, why: '' } as never))
    expect(core().view).toBeNull()
    expect(core().blocked).toMatchObject({ session: 's1', left: false })
    await act(async () => core().copyHere({ session: 's1', there }))
    expect(core().view).toMatchObject({ session: 's1', copy: true })
    expect(core().blocked).toBeNull()
    expect(answered.get('pid\ns1')?.answer).toBe('copy')
    /* Refused again while the same process has it: the copy opens again, unasked. */
    const copy = core().view!
    await act(async () => core().said(copy, { session: 's1', elsewhere: there }))
    expect(core().blocked).toMatchObject({ copy: true, left: false })
    await act(async () => core().stood(copy, { at: 'closed', code: 4409, why: '' } as never))
    await act(async () => {})
    expect(core().view).toMatchObject({ session: 's1', copy: true })
    expect(core().view!.n).not.toBe(copy.n)
  })

  test('the server’s closes: moved reopens the same session, rested lets the view go, missing reads the list again', async () => {
    const { core, asked } = await mount([listing([{ id: 's1' }])])
    const first = core().view!
    await act(async () => core().stood(first, { at: 'closed', code: 4002, why: '' } as never))
    expect(core().view).toMatchObject({ session: 's1' })
    expect(core().view!.n).not.toBe(first.n)
    await act(async () => core().stood(core().view!, { at: 'closed', code: 4404, why: '' } as never))
    await act(async () => {})
    expect(asked).toHaveLength(2)
    await act(async () => core().stood(core().view!, { at: 'closed', code: 4001, why: '' } as never))
    expect(core().views.every((one: CoreView) => one.n !== first.n)).toBe(true)
  })
})

describe('the feed', () => {
  test('only the drawn conversations’ news is kept; a notice goes to a host that does not hold activity', async () => {
    const emitted: unknown[] = []
    const hosted = { emit: async (extension: string, payload: Record<string, unknown>) => void emitted.push([extension, payload]), answers: [] }
    const { core, feeds } = await mount([listing([{ id: 's1', running: true }])], { hosted })
    const feed = feeds.at(-1)!
    await act(async () => {
      feed.state({ session: 's1', state: 'waiting', since: 9 })
      feed.state({ session: 'other', state: 'working', since: 9 })
      feed.notice({ label: 'Done' } as never)
    })
    expect(core().states).toEqual({ s1: { state: 'waiting', since: 9 } })
    expect(emitted).toEqual([['notices', { epic: 'e', message: 'Done', level: 'done', refs: [] }]])
    expect(holdsActivity(['activity.set'])).toBe(true)
    expect(holdsActivity(null)).toBe(false)
  })
})
