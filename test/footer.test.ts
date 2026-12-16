import { describe, expect, test } from 'bun:test'
import { LIMITS, footerItemsSchema, footerLayout, type FooterItem, type FooterItemInput as ProtocolItem } from 'kehikot-module-protocol'

import { FOOT, FOOTER_LIMITS, clip, contextLevel, doorsWords, footerItems, type FooterContext, type FooterState, type FooterWords } from '../src/page/footer.ts'

/** The footer the host draws: the items declared for each state the page's own rows show, in a module's words. */

const WINDOW = 258_400
const COMPACT_AT = 232_560
const WARN_AT = COMPACT_AT - WINDOW / 10
const ctx = (tokens: number | null, window = WINDOW): FooterContext => ({
  tokens,
  window,
  percent: tokens === null || !window ? null : Math.round((tokens / window) * 100),
  compactAt: COMPACT_AT,
  soon: tokens !== null && tokens >= WARN_AT,
  model: { name: 'Model 5' },
  cost: null,
  compacted: null,
  afterCompact: false,
})
const calm = ctx(100_000)
const soon = ctx(210_000)
const compacting = ctx(240_000)

const k = (n: number) => `${Math.round(n / 1000)}k`
/** A module's words: a program called Example, whose context says "compacts soon" and "compacting". */
const words: FooterWords = {
  program: 'Example CLI',
  runs: 'Example',
  compactMeans: 'Compact: Example’s own /compact.',
  clearMeans: 'Clear: Example’s own /clear.',
  hereCommand: '/kehikot-here',
  noneConnected: 'No conversation is connected to this kehikko.',
  startedHere: 'A new Example conversation.',
  marks: { working: { glyph: '●' }, 'needs-you': { glyph: '◆' }, finished: { glyph: '○' } },
  contextWords: (c) => {
    const percent = c.percent === null ? '—' : `${c.percent}%`
    const warning = c.soon && c.tokens !== null ? `${percent} — ${c.tokens >= c.compactAt ? 'compacting' : 'compacts soon'}` : null
    return { percent, warning, title: `Context: ${c.tokens ?? 0} of ${c.window} tokens; compacts by itself at about ${c.compactAt}` }
  },
  tokensSaid: k,
  costSaid: (usd) => `$${usd.toFixed(2)}`,
}

const none: FooterState = { line: null, moved: null, doors: null, ended: null, installFailed: null }
const line = (more: Partial<NonNullable<FooterState['line']>> = {}): FooterState => ({ ...none, line: { context: calm, ready: null, said: null, ...more } })

/** Declared, then read as the host reads it. */
const parsed = (state: FooterState, w: FooterWords = words): FooterItem[] => footerItemsSchema.parse(footerItems(state, w))
const byId = (items: FooterItem[], id: string) => items.find((one) => one.id === id)

describe('what the kit says of the protocol', () => {
  test('its limits are the protocol’s', () => {
    for (const [name, most] of Object.entries(FOOTER_LIMITS) as [string, number][]) expect([name, most]).toEqual([name, LIMITS[name as keyof typeof LIMITS]])
  })

  test('what it declares is the protocol’s footer item, as the host is handed it', () => {
    const declared: ProtocolItem[] = footerItems(line(), words)
    expect(declared.length).toBeGreaterThan(0)
  })
})

describe('the footer declared', () => {
  test('nothing to show is an empty footer', () => {
    expect(footerItems(none, words)).toEqual([])
    expect(parsed(none)).toEqual([])
  })

  test('the line: the context meter, the model, Compact and Clear — Clear asks first, and nobody but the person presses', () => {
    const items = parsed(line())
    expect(items.map((one) => `${one.kind}:${one.id}:${one.align}`)).toEqual(['meter:context:start', 'text:model:start', 'run:compact:end', 'run:clear:end'])
    const context = byId(items, 'context') as Extract<FooterItem, { kind: 'meter' }>
    expect(context.value).toBeCloseTo(0.39)
    expect(context.text).toBe('100k / 258k')
    expect(context.level).toBe('normal')
    expect(context.tooltip).toContain('compacts by itself at about')
    expect(byId(items, 'model')).toMatchObject({ kind: 'text', text: 'Model 5', optional: true })
    const compact = byId(items, FOOT.COMPACT) as Extract<FooterItem, { kind: 'run' }>
    const clear = byId(items, FOOT.CLEAR) as Extract<FooterItem, { kind: 'run' }>
    expect(compact.confirm).toBe(false)
    expect(clear.confirm).toBe(true)
    expect(compact.agents).toBe(false)
    expect(clear.agents).toBe(false)
    expect(compact.disabled).toBeNull()
    expect(compact.icon).toBe('refresh')
    expect(compact.tooltip).toBe(words.compactMeans)
    expect(clear.tooltip).toBe(words.clearMeans)
  })

  test('the context meter warns where the module says soon, and is critical where it compacts by itself, in words too', () => {
    expect(contextLevel(calm)).toBe('normal')
    expect(contextLevel(soon)).toBe('warn')
    expect(contextLevel(compacting)).toBe('critical')
    expect(byId(parsed(line({ context: soon })), 'context')).toMatchObject({ level: 'warn', text: '81% — compacts soon' })
    expect(byId(parsed(line({ context: compacting })), 'context')).toMatchObject({ level: 'critical', text: '93% — compacting' })
  })

  test('a module may say the meter’s warning its own way', () => {
    const own: FooterWords = { ...words, meterWarning: (c) => (c.soon ? `${c.percent}% — filling up` : null) }
    expect(byId(parsed(line({ context: soon }), own), 'context')).toMatchObject({ level: 'warn', text: '81% — filling up' })
    expect(byId(parsed(line({ context: calm }), own), 'context')).toMatchObject({ text: '100k / 258k' })
  })

  test('a figure counted after a compaction is marked as about', () => {
    expect(byId(parsed(line({ context: { ...calm, afterCompact: true } })), 'context')).toMatchObject({ text: '≈100k / 258k' })
  })

  test('nothing sent yet is said, not drawn as an empty meter, with the program’s name', () => {
    const items = parsed(line({ context: null }))
    expect(byId(items, 'context')).toMatchObject({ kind: 'text', text: 'Context: nothing sent yet', tooltip: 'Nothing has been sent in this conversation yet: Example CLI counts the window from its first request.' })
    expect(byId(items, 'model')).toBeUndefined()
  })

  test('a window that is not known is said as tokens, never drawn as a share of nothing', () => {
    const items = parsed(line({ context: ctx(225_000, 0) }))
    expect(byId(items, 'context')).toMatchObject({ kind: 'text', text: 'Context: 225k tokens' })
  })

  test('the model’s line: cost, live or at the last stop, and compactions', () => {
    const priced = parsed(line({ context: { ...calm, cost: { usd: 0.42, live: false }, compacted: { times: 2 } } }))
    expect(byId(priced, 'model')).toMatchObject({ text: 'Model 5 · $0.42 (last stop) · compacted 2×' })
    expect(byId(parsed(line({ context: { ...calm, cost: { usd: 1, live: true }, compacted: { times: 1 } } })), 'model')).toMatchObject({ text: 'Model 5 · $1.00 · compacted' })
  })

  test('the module’s own items go after the model and before Compact', () => {
    const items = parsed(line({ extra: [{ kind: 'meter', id: 'usage', label: 'Week', value: 0.41, text: '41%', align: 'end', optional: true }] }))
    expect(items.map((one) => one.id)).toEqual(['context', 'model', 'usage', FOOT.COMPACT, FOOT.CLEAR])
  })

  test('not ready: Compact and Clear are there, and say why they wait', () => {
    const why = 'It is working: it waits until it is back at its prompt.'
    const items = parsed(line({ ready: why }))
    expect(byId(items, FOOT.COMPACT)).toMatchObject({ disabled: `Compact waits: ${why}` })
    expect(byId(items, FOOT.CLEAR)).toMatchObject({ disabled: `Clear waits: ${why}` })
  })

  test('what the last press came to stands first', () => {
    expect(parsed(line({ said: 'Compact sent: Example is compacting the conversation.' }))[0]).toMatchObject({ kind: 'text', id: 'said' })
  })

  test('the rows along the bottom are a sentence each, with a run where they had a button', () => {
    const long = `/Users/someone/Projects/${'a-very-long-folder-name/'.repeat(8)}thesis`
    const items = parsed({
      ...none,
      moved: { to: long, notMoved: null, working: true, canRestart: true },
      doors: { added: ['Paper'], removed: [], working: false },
      installFailed: { failed: 'Example could not be installed: npm exited with 1.', log: false },
    })
    expect(byId(items, 'moved')).toMatchObject({ kind: 'text', level: 'warn' })
    expect((byId(items, 'moved') as { text: string }).text.endsWith('…')).toBe(true)
    expect(byId(items, FOOT.RESTART_MOVED)).toMatchObject({ kind: 'run', label: 'Restart in the new folder', disabled: 'It is working. Restart it when it is idle.' })
    expect(byId(items, FOOT.DISMISS_MOVED)).toMatchObject({ kind: 'run', optional: true })
    expect(byId(items, 'doors')).toMatchObject({ text: 'Restart to load Paper’s tools.' })
    expect(byId(items, FOOT.RESTART_DOORS)).toMatchObject({ disabled: null })
    expect(byId(items, 'install-failed')).toMatchObject({ level: 'critical', text: 'Example could not be installed: npm exited with 1.' })
    expect(byId(items, FOOT.INSTALL_LOG)).toMatchObject({ kind: 'toggle', label: 'See the log', checked: false, optional: true })
    expect(byId(items, FOOT.TRY_AGAIN)).toMatchObject({ kind: 'run', label: 'Try again' })
    expect(byId(parsed({ ...none, ended: { why: 'the session ended (0)' } }), FOOT.RESUME)).toMatchObject({ kind: 'run', label: 'Resume', icon: 'play' })
  })

  test('the folder renamed says which program still uses the old path, and why it was not restarted', () => {
    const items = parsed({ ...none, moved: { to: '/new', notMoved: 'It could not be restarted.', working: false, canRestart: false } })
    expect(byId(items, 'moved')).toMatchObject({ tooltip: "This folder was renamed to /new. Example still uses the old path; restart in the new folder when it's idle. It could not be restarted." })
    expect(byId(items, FOOT.RESTART_MOVED)).toMatchObject({ disabled: 'There is no session here to restart.' })
  })

  test('the kehikko’s modules changed: added, gone and at an old address, each said, with one Restart', () => {
    expect(doorsWords(['Paper'], ['Flows'])).toBe('Restart to load Paper’s tools. Flows left this kehikko; its tools stay until a restart.')
    const moved = parsed({ ...none, doors: { added: [], removed: [], moved: ['paper'], working: false } })
    expect(byId(moved, 'doors')).toMatchObject({ text: 'paper is at an old address in this session. Restart it to reconnect.' })
    expect(byId(moved, FOOT.RESTART_DOORS)).toMatchObject({ kind: 'run', label: 'Restart' })
    expect(doorsWords([], [], ['a', 'b'])).toBe('a, b are at an old address in this session. Restart it to reconnect.')
    expect(parsed({ ...none, doors: { added: [], removed: [], working: false } })).toEqual([])
  })

  test('a conversation that cannot be resumed offers a new one instead of Resume', () => {
    const items = parsed({ ...none, ended: { why: 'Its conversation is not on this computer. Start a new conversation.', fresh: true } })
    expect(byId(items, FOOT.START_NEW)).toMatchObject({ kind: 'run', label: 'Start a new conversation' })
    expect(byId(items, FOOT.RESUME)).toBeUndefined()
  })

  test('the fullest footer fits the protocol’s limits, and narrow it keeps the context and folds the rest', () => {
    const items = parsed({
      line: { context: compacting, ready: null, said: 'Clear sent: a new conversation starts here.' },
      moved: { to: '/x', notMoved: 'It could not be restarted.', working: false, canRestart: true },
      doors: { added: ['Paper'], removed: ['Flows'], working: false },
      ended: null,
      installFailed: null,
    })
    expect(items.length).toBeLessThanOrEqual(16)
    const narrow = footerLayout(items, 200)
    expect(narrow.start.map((one) => one.id)).toContain('context')
    expect(narrow.overflow.map((one) => one.id)).toContain(FOOT.CLEAR)
  })

  test('clip keeps one line, and cuts it with an ellipsis', () => {
    expect(clip('one\ntwo', 20)).toBe('one two')
    expect(clip('abcdef', 4)).toBe('abc…')
  })
})

describe('the footer: what is going on, which the header does not say', () => {
  test('the conversation on screen leads the row, with what it is besides this module’s own, and a long title is cut to fit', () => {
    const items = parsed({ ...none, session: { state: 'finished', label: 'tighten the methods', how: { word: 'background', means: 'Attached to a session running elsewhere.' } } })
    expect(items[0]).toMatchObject({ kind: 'text', id: 'session', text: '○ Finished · tighten the methods · background', level: 'normal' })
    expect(items[0]!.tooltip).toBe('Finished: tighten the methods. Attached to a session running elsewhere.')
    expect(parsed({ ...none, session: { state: null, label: '', how: null } })[0]).toMatchObject({ text: 'A new conversation' })
    const long = parsed({ ...none, session: { state: 'working', label: 'x'.repeat(400), how: null } })[0] as { text: string }
    expect(long.text.endsWith('…')).toBe(true)
  })

  test('kept when the row is at its narrowest, before the meters', () => {
    const items = parsed({ ...none, session: { state: 'needs-you', label: 'a', how: null }, ended: { why: 'it ended' } })
    expect(footerLayout(items, 180).start[0]).toMatchObject({ id: 'session', level: 'warn', text: '◆ Needs you · a' })
  })

  test('a disconnect is said with Dismiss beside it', () => {
    const items = parsed({ ...none, disconnected: 'Disconnected “a” from this kehikko.' })
    expect(items.map((one) => `${one.kind}:${one.id}`)).toEqual(['text:disconnected', `run:${FOOT.DISMISS_DISCONNECTED}`])
  })

  test('nothing connected: the module’s sentence, and Copy of its command only where the host writes the clipboard', () => {
    expect(parsed({ ...none, unconnected: { copy: false, copied: null } }).map((one) => one.id)).toEqual(['unconnected'])
    expect(byId(parsed({ ...none, unconnected: { copy: false, copied: null } }), 'unconnected')).toMatchObject({ text: words.noneConnected })
    expect(byId(parsed({ ...none, unconnected: { copy: false, copied: null, started: true } }), 'unconnected')).toMatchObject({ text: words.startedHere })
    const items = parsed({ ...none, unconnected: { copy: true, copied: null } })
    expect(byId(items, FOOT.COPY_HERE)).toMatchObject({ kind: 'run', copy: { plain: '/kehikot-here' }, label: 'Copy /kehikot-here' })
    expect(byId(parsed({ ...none, unconnected: { copy: true, copied: 'yes' } }), FOOT.COPY_HERE)).toMatchObject({ label: 'Copied' })
    expect(byId(parsed({ ...none, unconnected: { copy: true, copied: 'failed' } }), FOOT.COPY_HERE)).toMatchObject({ tooltip: 'Could not copy: select /kehikot-here and copy it' })
  })
})

describe('the project’s other folders changed while the session ran', () => {
  test('says it applies on a restart, and offers that restart, not while it works', () => {
    const items = parsed({ ...none, folders: { working: false } })
    expect(byId(items, 'folders')).toMatchObject({ kind: 'text', text: 'The folders sessions may work in changed. That applies when the session restarts.' })
    expect(byId(items, FOOT.RESTART_FOLDERS)).toMatchObject({ kind: 'run', label: 'Restart', tooltip: 'Ends this session and resumes it with the folders set now', disabled: null })
    expect(byId(parsed({ ...none, folders: { working: true } }), FOOT.RESTART_FOLDERS)).toMatchObject({ disabled: 'It is working. Restart it when it is idle.' })
    expect(footerItems({ ...none, folders: null }, words)).toEqual([])
  })
})
