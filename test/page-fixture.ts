import { afterEach } from 'bun:test'
import { act, createElement as h, useEffect, useRef, type FunctionComponent, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'

import { answerFor, stillAnswered, type Answered } from '../src/page/answers.ts'
import type { FooterItemInput } from '../src/page/footer.ts'
import type { PageApi, PageHosted, PagePlace, PageTypes, Press, SessionsPageParts, SessionsPageProps } from '../src/page/sessions-page-parts.ts'
import type { RowButtonProps } from '../src/page/sessions-rows.ts'
import type { CoreSaid } from '../src/page/sessions-core.ts'
import type { Standing, Target, TerminalViewProps } from '../src/page/terminal-view.ts'

/*
 * What the Sessions page's tests share (`sessions-page-state.test`, `sessions-page.test`): the page over the real
 * React, with a stand-in program called Example:
 * a stand-in terminal that records what it was asked to open and hands the test what its server would
 * say, and stand-ins for the module's button, cover, tile and context line. What is under test is what the
 * page DRAWS and DECLARES and what a press does; what a place opens is the core's (`sessions-core.test`).
 */

export type Elsewhere = { kind: string; pid: number; startedAt: number }
export interface Row { id: string; label: string; running?: boolean; context?: Context }
export interface Context { tokens: number | null; window: number; percent: number | null; compactAt: number; soon: boolean }
export interface Listing {
  program: { name: string; found: string | null; foundAt?: string | null; lacks: string | null; looked: string[]; where: string; install: { line: string } }
  sessions: Row[]
  others?: Row[]
  own?: string | null
}
export interface Types extends PageTypes {
  place: PagePlace
  listing: Listing
  state: 'working' | 'needs-you' | 'finished'
  context: Context
  elsewhere: Elsewhere
  said: CoreSaid<'working' | 'needs-you' | 'finished', Context, Elsewhere> & { typed?: boolean }
  command: 'compact' | 'clear'
}

/** The stand-in terminal: every view mounted, by what it was asked to open, with the server's two callbacks. */
export interface Mounted { target: Target; tell(standing: Standing): void; say(said: Types['said']): void }
export const mounted: Mounted[] = []
export const typed: string[] = []
export const naming = (target: Target) => (target.what === 'session' ? `${target.place.parts.join('+') || 'whole'}:${target.session ?? 'new'}` : target.what)
export function TerminalView({ target, shown, onStanding, onSaid, commands, typer }: TerminalViewProps<Types['said'], Types['command']>) {
  if (commands) commands.current = (which) => (typed.push(which), true)
  if (typer) typer.current = (text) => (typed.push(`answer ${text}`), true)
  const latest = useRef({ onStanding, onSaid })
  latest.current = { onStanding, onSaid }
  useEffect(() => {
    const mine: Mounted = { target, tell: (next) => latest.current.onStanding?.(next), say: (said) => latest.current.onSaid?.(said) }
    mounted.push(mine)
    return () => void mounted.splice(mounted.indexOf(mine), 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return h('div', { 'data-terminal': naming(target), 'data-shown': shown ? 'yes' : 'no' })
}
const Button = ({ size: _size, variant: _variant, children, disabled, ...rest }: RowButtonProps & Record<string, unknown>) => h('button', { ...rest, disabled }, children as ReactNode)
const Cover = ({ state, name, detail, strip, children, onRetry }: { state: string; name: string; detail?: string | null; strip?: boolean; children?: ReactNode; onRetry?: () => void }) =>
  h('div', { 'data-cover': state, 'data-strip': strip ? 'yes' : undefined, 'data-name': name, onClick: onRetry }, detail ? `${detail} ` : '', children)
const AgentTile = ({ title, onAnswer, onCompact }: { title: string; onAnswer(text: string): boolean; onCompact?(): void }) =>
  h('div', { 'data-agent-tile': title }, h('button', { 'data-answer': true, onClick: () => onAnswer('yes') }), onCompact ? h('button', { 'data-tile-compact': true, onClick: onCompact }) : null)
const ContextLine = ({ context, ready }: { context: Context | null; ready: string | null }) => h('div', { 'data-context-line': context?.tokens ?? 'none', 'data-ready': ready ?? '' })

export const INSTALLED = 4010
export const ORPHANED = 4410
const kept = new Map<string, string | null>()
const answered = new Map<string, Answered | null>()
export const parts: SessionsPageParts<Types, { id: string }> = {
  id: 'example',
  notices: 'notices',
  codes: { moved: 4002, rested: 4001, elsewhere: 4409, missing: 4404 },
  mostViews: 8,
  placeId: (one) => `${one.projectId ?? one.projectPath}\n${one.key}`,
  projectOf: (one) => one.projectId ?? one.projectPath,
  relinked: () => null,
  surplus: (views, shown, most = 8) => views.filter((one) => one.n !== shown).slice(0, Math.max(0, views.length - most)),
  decide: (list, showing = null) => {
    if (!list.program.found || list.program.lacks) return { do: 'install', update: Boolean(list.program.lacks) }
    if (showing && list.sessions.some((one) => one.id === showing)) return { do: 'open', session: showing }
    if (list.own && list.sessions.some((one) => one.id === list.own)) return { do: 'open', session: list.own }
    return { do: 'open', session: list.sessions[0]?.id ?? null }
  },
  connected: (list) => list?.sessions ?? [],
  showStep: () => ({ do: 'none' }),
  noticeLine: () => null,
  remembered: { at: (project) => ({ read: (key) => kept.get(`${project}\n${key}`) ?? null, keep: (key, session) => void kept.set(`${project}\n${key}`, session) }) },
  answers: { read: (scope, session) => answered.get(`${scope}\n${session}`) ?? null, keep: (scope, session, answer) => void answered.set(`${scope}\n${session}`, answer) },
  answerFor,
  stillAnswered,
  name: 'Example',
  icon: 'brand:example',
  closed: { installed: INSTALLED, orphaned: ORPHANED },
  words: {
    footer: {
      program: 'Example CLI',
      runs: 'Example',
      compactMeans: 'Compact: Example’s own /compact.',
      clearMeans: 'Clear: Example’s own /clear.',
      hereCommand: '/here',
      noneConnected: 'No conversation is connected to this kehikko. Type /here in the Example conversation you want here.',
      startedHere: 'A new Example conversation. For one started elsewhere, type /here in it.',
      marks: { working: { glyph: '●' }, 'needs-you': { glyph: '◆' }, finished: { glyph: '○' } },
      contextWords: (c) => ({ title: `${c.tokens} of ${c.window}`, percent: `${c.percent}%`, warning: null }),
      tokensSaid: (n) => `${Math.round(n / 1000)}k`,
      costSaid: (usd) => `$${usd}`,
    },
    bar: { command: '/here', none: 'No conversation is connected to this kehikko. Type /here in the Example conversation you want here.', started: 'A new Example conversation. For one started elsewhere, type /here in it.' },
    compactSent: 'Compact sent: Example CLI is compacting the conversation.',
    notReady: 'It is not known yet whether Example is waiting at its prompt.',
    program: 'Example',
    leave: { word: 'Leave it', means: 'Nothing is started here.' },
    copy: { word: 'Open it here anyway', means: 'Opens it again here.' },
    copyHere: 'Open a copy',
    newHere: 'Start a new conversation',
    leftOut: 'left out',
    disconnected: (title) => `Disconnected “${title}” from this kehikko.`,
    standing: () => null,
    elsewhere: (program, label) => `“${label}” is already open in another ${program} process.`,
    left: (program, label) => `“${label}” is open in another ${program} process. Nothing was started here.`,
    brief: (label) => label,
  },
  header: {
    ids: { view: 'view', fresh: 'new', disconnect: 'disconnect', notConnected: 'none', told: 'told', makeOwn: 'make-own' },
    toggles: [{ id: 'resume', key: 'resumeCutOff', ask: 'Say whether conversations cut off by a restart are resumed.', items: (checked) => (checked === null ? [] : [{ kind: 'toggle', id: 'resume', checked }]) }],
    items: ({ rows, viewing }) => [{ kind: 'switch', id: 'view', value: viewing ?? 'none', options: rows.map((one) => one.id) }],
  },
  itemSession: (id) => id.split(':')[1] ?? null,
  tileItem: (items) => items[0] ?? null,
  components: { Button, Cover, AgentTile, TerminalView, ContextLine, useTileSize: (given) => ({ tile: Boolean(given) }) },
  knock: () => {},
  trying: 'Trying…',
}

export const P = '/Users/someone/Projects/thesis'
export const place = (key = 'k1'): PagePlace => ({ projectPath: P, projectId: 'pid', key, kehikko: { key }, kehikkoName: 'Main', kehikkoId: null, parts: [], partNames: {}, epic: null })
export const program = (found: string | null = '/bin/example', lacks: string | null = null): Listing['program'] => ({ name: 'Example', found, foundAt: found, lacks, looked: ['/usr/bin'], where: 'PATH', install: { line: 'npm i -g example' } })

/** A server in a variable: the list it answers, and what was asked of it. */
export function server(sessions: Row[] = [], more: Partial<Listing> = {}) {
  const asked: string[] = []
  const list: Listing = { program: program(), sessions, ...more }
  const api: PageApi<Types> = {
    place: async () => (asked.push('place'), structuredClone(list)),
    rekey: async () => {},
    detach: async (_path, _key, session) => {
      asked.push(`detach ${session}`)
      list.sessions = list.sessions.filter((one) => one.id !== session)
    },
    assign: async (_path, _key, session, own) => void asked.push(`assign ${session}${own ? ' own' : ''}`),
    restart: async (session, why) => void asked.push(`restart ${session}${why ? ` ${why}` : ''}`),
    told: async () => ({ start: { at: 0, text: 'You are in space Auth.' }, changes: [] }),
    settings: async () => ({ resumeCutOff: true }),
    setSetting: async (_path, change) => (asked.push(`set ${JSON.stringify(change)}`), { resumeCutOff: Boolean(change.resumeCutOff) }),
  }
  return { api, asked, list }
}

/** A host that draws the footer (or not), recording what was declared. */
export function host(drawsFooter = false) {
  const said: { header: unknown[][]; footer: FooterItemInput[][] } = { header: [], footer: [] }
  const presses: { current: Press | null } = { current: null }
  const hosted: PageHosted = { emit: async () => {}, header: (items) => void said.header.push([...items]), drawsFooter, carries: ['copy'], footer: (items) => void said.footer.push(items), presses }
  const press = (item: string, value?: string | boolean, where?: 'footer') => {
    let answer: unknown
    act(() => void (answer = presses.current!({ item, value, place: where })))
    return answer
  }
  return { hosted, said, press, lastFooter: () => said.footer.at(-1) ?? [], lastHeader: () => said.header.at(-1) ?? [] }
}

let root: Root | null = null
let box: HTMLElement | null = null
/** Whatever a test before drew, taken away: its views, what was typed, what was kept. */
function reset() {
  act(() => root?.unmount())
  box?.remove()
  root = box = null
  mounted.length = 0
  typed.length = 0
  kept.clear()
  answered.clear()
}
afterEach(reset)
export const settle = (ms = 5) => act(() => new Promise<void>((done) => setTimeout(done, ms)))
export async function draw(Page: FunctionComponent<SessionsPageProps<Types, { id: string }>>, props: Partial<SessionsPageProps<Types, { id: string }>> & { api: PageApi<Types> }) {
  reset()
  const all = (more: Partial<SessionsPageProps<Types, { id: string }>> = {}) => h(Page, { parts, theme: 'dark', at: place(), settleMs: 0, ...props, ...more })
  box = document.body.appendChild(document.createElement('div'))
  root = createRoot(box)
  await act(async () => root!.render(all()))
  await settle()
  await settle()
  return { box, again: async (more: Partial<SessionsPageProps<Types, { id: string }>>) => (await act(async () => root!.render(all(more))), await settle(), await settle()) }
}
export const shown = () => Array.from(on().querySelectorAll('[data-shown="yes"]')).map((one) => one.getAttribute('data-terminal'))
export const view = (name: string) => mounted.find((one) => naming(one.target) === name)!
export const click = (one: Element | null) => act(() => (one as HTMLElement).click())
export const live = (name: string) => act(() => view(name).tell({ at: 'live' }))

/** What the page drew in, for the tests to look at. */
export const on = () => box!
/** The page taken away, and its views with it. */
export const unmount = () => {
  act(() => root?.unmount())
  mounted.length = 0
}
