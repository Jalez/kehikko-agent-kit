import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from 'bun:test'
import { act, cleanup, render } from '@testing-library/react'
import { StrictMode } from 'react'

/**
 * Moved from the agent modules' own `test/terminal-view.test.tsx` with the view, unchanged but for where it imports it.
 *
 * The real `TerminalView`, with a stand-in emulator and a stand-in socket, and
 * the one question asked of it: is every byte the program said written into
 * the emulator exactly once?
 *
 * "It sometimes adds previously written text as duplicate" has a short list of
 * causes on this side of the socket: two sockets to one view (an effect that
 * ran twice without its cleanup, a re-render that reconnected), the screen the
 * server sends on attach written into an emulator that already holds it, or a
 * resize the pty was told about over and over — each a SIGWINCH, and the
 * program reprints its conversation on every one. The first two are asserted here
 * directly; the server's half of the third (the screen, then what followed, and
 * nothing twice) is in each module's `live.test.ts`. The last is asserted by counting what
 * the view sends: one resize for a box that moved for a while.
 */

/* Every emulator made, with everything written into it. */
const emulators: FakeTerminal[] = []
class FakeTerminal {
  cols = 80
  rows = 24
  written: string[] = []
  disposed = false
  options: Record<string, unknown> = {}
  private typed: ((data: string) => void) | null = null
  constructor() {
    emulators.push(this)
  }
  loadAddon(addon: { activate?: (terminal: FakeTerminal) => void }) {
    addon.activate?.(this)
  }
  open() {}
  focus() {}
  write(data: string | Uint8Array, parsed?: () => void) {
    this.written.push(typeof data === 'string' ? data : new TextDecoder().decode(data))
    parsed?.()
  }
  onRender() {
    return { dispose() {} }
  }
  onData(heard: (data: string) => void) {
    this.typed = heard
    return {
      dispose: () => {
        this.typed = null
      },
    }
  }
  type(data: string) {
    this.typed?.(data)
  }
  clearSelection() {}
  /* xterm's own reset: the screen and the scrollback emptied. What was written before is gone from it. */
  reset() {
    this.written = []
    this.resets += 1
  }
  resets = 0
  dispose() {
    this.disposed = true
  }
}

/* What the next fit measures. */
let measured = { cols: 100, rows: 30 }
/* How many times anything fitted the emulator: a hover must not. */
let fits = 0
class FakeFit {
  private terminal: FakeTerminal | null = null
  activate(terminal: FakeTerminal) {
    this.terminal = terminal
  }
  fit() {
    fits += 1
    if (!this.terminal) return
    this.terminal.cols = measured.cols
    this.terminal.rows = measured.rows
  }
}

mock.module('@xterm/xterm', () => ({ Terminal: FakeTerminal }))
mock.module('@xterm/addon-fit', () => ({ FitAddon: FakeFit }))
/* The search addon reads the real emulator's insides; this one has none, and records what it was asked.
   The protocol's own tests run `xtermFind` over the real one. */
const searched: { how: 'next' | 'prev' | 'clear'; query?: string; options?: { caseSensitive?: boolean; wholeWord?: boolean } }[] = []
class FakeSearch {
  activate() {}
  findNext(query: string, options: { caseSensitive?: boolean; wholeWord?: boolean }) {
    searched.push({ how: 'next', query, options })
    return false
  }
  findPrevious(query: string, options: { caseSensitive?: boolean; wholeWord?: boolean }) {
    searched.push({ how: 'prev', query, options })
    return false
  }
  clearDecorations() {
    searched.push({ how: 'clear' })
  }
  onDidChangeResults() {
    return { dispose() {} }
  }
}
mock.module('@xterm/addon-search', () => ({ SearchAddon: FakeSearch }))
mock.module('@xterm/xterm/css/xterm.css', () => ({}))

/* Every socket opened, with every frame the page sent on it. */
const sockets: FakeSocket[] = []
class FakeSocket {
  static CONNECTING = 0
  static OPEN = 1
  static CLOSING = 2
  static CLOSED = 3
  readyState = FakeSocket.CONNECTING
  sent: string[] = []
  onopen: (() => void) | null = null
  onmessage: ((event: { data: unknown }) => void) | null = null
  onclose: ((event: { code: number; reason: string }) => void) | null = null
  onerror: (() => void) | null = null
  constructor(readonly url: string) {
    sockets.push(this)
  }
  send(frame: string) {
    this.sent.push(frame)
  }
  close() {
    this.readyState = FakeSocket.CLOSED
  }
  addEventListener() {}
  removeEventListener() {}
  /* The server's side. */
  opens() {
    act(() => {
      this.readyState = FakeSocket.OPEN
      this.onopen?.()
    })
  }
  /* The program's bytes arrive binary; the server's own word arrives as text. */
  says(data: string) {
    this.onmessage?.({ data: new TextEncoder().encode(data).buffer })
  }
  drops() {
    this.closes(1006, '')
  }
  /* Closed by the server, with its reason (>= 4000), or by the way there (1006). */
  closes(code: number, reason: string) {
    act(() => {
      this.readyState = FakeSocket.CLOSED
      this.onclose?.({ code, reason })
    })
  }
  /* The server's own word, as text. */
  tells(word: Record<string, unknown>) {
    act(() => this.onmessage?.({ data: JSON.stringify(word) }))
  }
  get typed() {
    return this.sent.map((frame) => JSON.parse(frame) as { d?: string }).filter((frame) => typeof frame.d === 'string').map((frame) => frame.d)
  }
  get resizes() {
    return this.sent.map((frame) => JSON.parse(frame) as { r?: unknown }).filter((frame) => frame.r)
  }
  binaryType = 'blob'
}

/* The observers, so a test can say the box moved. */
const observers: { fire: () => void }[] = []
class FakeObserver {
  constructor(private readonly heard: () => void) {}
  observe() {
    observers.push({ fire: () => this.heard() })
  }
  disconnect() {}
}

const saved = { WebSocket: globalThis.WebSocket, ResizeObserver: globalThis.ResizeObserver }
const width = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')
const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight')
beforeAll(() => {
  globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket
  globalThis.ResizeObserver = FakeObserver as unknown as typeof ResizeObserver
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 800 })
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 400 })
})
afterAll(() => {
  globalThis.WebSocket = saved.WebSocket
  globalThis.ResizeObserver = saved.ResizeObserver
  if (width) Object.defineProperty(HTMLElement.prototype, 'clientWidth', width)
  if (height) Object.defineProperty(HTMLElement.prototype, 'clientHeight', height)
})
afterEach(() => {
  cleanup()
  emulators.length = 0
  sockets.length = 0
  observers.length = 0
  measured = { cols: 100, rows: 30 }
})

/* After the stand-ins above: the view's emulator and addons are theirs. */
const { TerminalView } = await import('../src/page/terminal-view.ts')
const { SETTLE_MS } = await import('../src/page/settle-size.ts')
const { RECONNECT_FIRST_MS, RECONNECTING } = await import('../src/page/terminal-view.ts')
type Target = import('../src/page/terminal-view.ts').Target

const turn = (ms = 0) => act(() => new Promise((done) => setTimeout(done, ms)))
const live = () => emulators.filter((one) => !one.disposed)
const times = (emulator: FakeTerminal, line: string) => emulator.written.join('').split('\r\n').filter((one) => one === line).length

const PLACE = { epic: 'thesis', parts: [], kehikko: { key: '4072c9e5' }, kehikkoName: 'writing' }
const at = (projectPath: string): Target => ({ what: 'session', projectPath, projectId: 'p_aaaaaaaaaaaaaaaa', place: PLACE, session: null })
const atSession = (projectPath: string, session: string): Target => ({ what: 'session', projectPath, projectId: 'p_aaaaaaaaaaaaaaaa', place: PLACE, session })

describe('every byte the program says is written once', () => {
  test('mounted under StrictMode: one emulator left, one socket, each line once', async () => {
    render(
      <StrictMode>
        <TerminalView theme="light" target={at('/p/a')} shown />
      </StrictMode>,
    )
    await turn()
    expect(live().length).toBe(1)
    expect(sockets.length).toBe(1)
    sockets[0]!.opens()
    for (let n = 0; n < 5; n += 1) sockets[0]!.says(`line ${n}\r\n`)
    for (let n = 0; n < 5; n += 1) expect(times(live()[0]!, `line ${n}`)).toBe(1)
  })

  test('rendered again — another theme, hidden and shown, the project renamed (same id), twice quickly — opens nothing and writes nothing twice', async () => {
    const view = render(<TerminalView theme="light" target={at('/p/a')} shown />)
    await turn()
    sockets[0]!.opens()
    sockets[0]!.says('first\r\n')
    view.rerender(<TerminalView theme="dark" target={at('/p/a')} shown />)
    view.rerender(<TerminalView theme="dark" target={at('/p/a')} shown={false} watched={false} />)
    view.rerender(<TerminalView theme="dark" target={at('/p/renamed')} shown />)
    view.rerender(<TerminalView theme="dark" target={at('/p/renamed')} shown />)
    await turn()
    sockets[0]!.says('second\r\n')
    expect(sockets.length).toBe(1)
    expect(emulators.length).toBe(1)
    expect(times(emulators[0]!, 'first')).toBe(1)
    expect(times(emulators[0]!, 'second')).toBe(1)
  })

  test('a dropped socket is opened again by the view itself, into an emulator emptied first: each line once', async () => {
    render(<TerminalView theme="light" target={at('/p/a')} shown />)
    await turn()
    sockets[0]!.opens()
    sockets[0]!.says('one\r\ntwo\r\n')
    sockets[0]!.drops()
    await turn(RECONNECT_FIRST_MS + 20)
    expect(sockets.length).toBe(2)
    expect(live().length).toBe(1)
    sockets[1]!.opens()
    /* The server sends the screen as it stands, then what follows. */
    sockets[1]!.says('one\r\ntwo\r\n')
    sockets[1]!.says('three\r\n')
    for (const line of ['one', 'two', 'three']) expect(times(live()[0]!, line)).toBe(1)
  })
})

describe('typing after the connection dropped (the front lost it, the module or the host restarted)', () => {
  test('what is typed while the socket is gone reaches the session once it is back, in order, after the opening frame', async () => {
    const stood: string[] = []
    const view = render(<TerminalView theme="light" target={at('/p/a')} shown onStanding={(next) => stood.push(next.at)} />)
    await turn()
    sockets[0]!.opens()
    sockets[0]!.tells({ session: 'abc', exists: true })
    act(() => emulators[0]!.type('h'))
    sockets[0]!.drops()
    /* Said over the screen, so nobody types into what looks live and is not. */
    expect(view.getByRole('status').textContent).toBe(RECONNECTING)
    act(() => emulators[0]!.type('e'))
    act(() => emulators[0]!.type('y'))
    await turn(RECONNECT_FIRST_MS + 20)
    expect(sockets.length).toBe(2)
    sockets[1]!.opens()
    act(() => emulators[0]!.type('!'))
    act(() => sockets[1]!.says('screen\r\n'))
    expect(view.queryByRole('status')).toBeNull()
    /* Every key once: none lost in the gap, none sent again on the new socket. */
    expect(sockets[0]!.typed).toEqual(['h'])
    expect(sockets[1]!.typed).toEqual(['e', 'y', '!'])
    /* The session the server said it is, never a new one: the view asked for `session: null`. */
    expect(JSON.parse(sockets[1]!.sent[0]!)).toMatchObject({ session: 'abc' })
    /* Never said closed: the page draws no "ended" over a connection that comes back. */
    expect(stood).not.toContain('closed')
    expect(stood.at(-1)).toBe('live')
  })

  test('a server that does not answer yet is tried again, later each time, until it does', async () => {
    render(<TerminalView theme="light" target={atSession('/p/a', 'abc')} shown />)
    await turn()
    sockets[0]!.opens()
    sockets[0]!.drops()
    await turn(RECONNECT_FIRST_MS + 20)
    expect(sockets.length).toBe(2)
    act(() => emulators[0]!.type('x'))
    sockets[1]!.drops()
    await turn(RECONNECT_FIRST_MS + 20)
    /* The second wait is longer than the first. */
    expect(sockets.length).toBe(2)
    await turn(RECONNECT_FIRST_MS * 2)
    expect(sockets.length).toBe(3)
    sockets[2]!.opens()
    expect(sockets[2]!.typed).toEqual(['x'])
  })

  test('a session the server ended (its own reason) is not opened again; that is the page\u2019s to say', async () => {
    const stood: { at: string; code?: number }[] = []
    render(<TerminalView theme="light" target={atSession('/p/a', 'abc')} shown onStanding={(next) => stood.push(next)} />)
    await turn()
    sockets[0]!.opens()
    sockets[0]!.closes(4000, 'the session ended')
    await turn(RECONNECT_FIRST_MS * 4)
    expect(sockets.length).toBe(1)
    expect(stood.at(-1)).toMatchObject({ at: 'closed', code: 4000 })
  })

  test('a view let go while it waits to reconnect opens nothing', async () => {
    const view = render(<TerminalView theme="light" target={atSession('/p/a', 'abc')} shown />)
    await turn()
    sockets[0]!.opens()
    sockets[0]!.drops()
    view.unmount()
    await turn(RECONNECT_FIRST_MS * 4)
    expect(sockets.length).toBe(1)
  })
})

describe('behind the tile (protocol 2.58.0)', () => {
  const hidden = () => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 0 })
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 0 })
  }
  const laidOut = () => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 800 })
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 400 })
  }
  afterEach(laidOut)

  test('a hidden view opens nothing; said to run behind the tile, it opens the session at the emulator’s own size', async () => {
    hidden()
    const view = render(<TerminalView theme="light" target={at('/p/a')} shown={false} />)
    await turn()
    expect(sockets.length).toBe(0)
    view.rerender(<TerminalView theme="light" target={at('/p/a')} shown background />)
    await turn()
    expect(sockets.length).toBe(1)
    sockets[0]!.opens()
    expect(JSON.parse(sockets[0]!.sent[0]!)).toMatchObject({ projectPath: '/p/a', session: null, cols: 80, rows: 24 })
  })

  test('mounted behind the tile under StrictMode: one socket; shown large, the pty is told the size it has', async () => {
    hidden()
    const view = render(
      <StrictMode>
        <TerminalView theme="light" target={at('/p/a')} shown background />
      </StrictMode>,
    )
    await turn()
    expect(sockets.length).toBe(1)
    sockets[0]!.opens()
    laidOut()
    view.rerender(
      <StrictMode>
        <TerminalView theme="light" target={at('/p/a')} shown />
      </StrictMode>,
    )
    for (const one of observers) one.fire()
    await turn(SETTLE_MS + 20)
    expect(sockets.length).toBe(1)
    expect(sockets[0]!.resizes).toEqual([{ r: { cols: 100, rows: 30 } }])
  })
})

describe('the pty is told a size once the box holds still', () => {
  test('a box that moves for a while — the host grid animating a fold — is one resize, at the size it ended at', async () => {
    render(<TerminalView theme="light" target={at('/p/a')} shown />)
    await turn()
    sockets[0]!.opens()
    for (let step = 0; step < 12; step += 1) {
      measured = { cols: 100 - step * 2, rows: 30 }
      for (const one of observers) one.fire()
      await turn(15)
    }
    await turn(SETTLE_MS + 20)
    expect(sockets[0]!.resizes).toEqual([{ r: { cols: 78, rows: 30 } }])
  })

  test('a box shown again at the size the pty already has says nothing', async () => {
    render(<TerminalView theme="light" target={at('/p/a')} shown />)
    await turn()
    sockets[0]!.opens()
    for (const one of observers) one.fire()
    await turn(SETTLE_MS + 20)
    expect(sockets[0]!.resizes).toEqual([])
  })
})

describe('the host\u2019s header and footer revealed over the terminal (protocol 2.42.0)', () => {
  test('a hover in and out fits nothing and tells the pty nothing; the terminal is moved, then put back', async () => {
    const view = render(<TerminalView theme="light" target={at('/p/a')} shown />)
    await turn()
    sockets[0]!.opens()
    await turn(SETTLE_MS + 20)
    const before = fits
    const holder = view.container.querySelector('.overflow-hidden > div') as HTMLElement
    view.rerender(<TerminalView theme="light" target={at('/p/a')} shown covered={{ top: 32, bottom: 32 }} />)
    await turn(SETTLE_MS + 20)
    expect(holder.style.transform).toMatch(/^translateY\(-?\d+px\)$/)
    view.rerender(<TerminalView theme="light" target={at('/p/a')} shown covered={{ top: 0, bottom: 0 }} />)
    await turn(SETTLE_MS + 20)
    expect(holder.style.transform).toBe('')
    expect(fits).toBe(before)
    expect(sockets[0]!.resizes).toEqual([])
  })
})

describe('find and drawn, as the host asks them (protocols 2.70.0 and 2.74.0)', () => {
  test('the view on screen puts its search in the slot: the addon is asked, close clears, and it leaves with the view', async () => {
    const { findSlot } = await import('kehikot-module-protocol/client/find')
    const slot = findSlot()
    searched.length = 0
    const view = render(<TerminalView theme="light" target={at('/p/a')} shown finder={slot} />)
    await turn()
    expect(await slot.onFind('needle', { caseSensitive: true, wholeWord: false, direction: 'prev' })).toEqual({ total: 0, current: 0 })
    expect(searched.at(-1)).toMatchObject({ how: 'prev', query: 'needle', options: { caseSensitive: true, wholeWord: false } })
    expect(await slot.onFind('', { caseSensitive: false, wholeWord: false, direction: 'close' })).toBeUndefined()
    expect(searched.at(-1)).toEqual({ how: 'clear' })
    view.unmount()
    expect(await slot.onFind('needle', { caseSensitive: false, wholeWord: false, direction: 'next' })).toBe('unsupported')
  })

  test('drawn once the first of the program\u2019s bytes are in the emulator, not before', async () => {
    let drawn = 0
    render(<TerminalView theme="light" target={at('/p/a')} shown onDrawn={() => void (drawn += 1)} />)
    await turn()
    sockets[0]!.opens()
    expect(drawn).toBe(0)
    act(() => sockets[0]!.says('hello\r\n'))
    expect(drawn).toBeGreaterThan(0)
  })
})

describe('what the view asks to be put on', () => {
  const opening = () => JSON.parse(sockets[0]!.sent[0]!) as Record<string, unknown>

  test('a session at its place: the project, the place and the session, never a watch', async () => {
    render(<TerminalView theme="light" target={{ what: 'session', projectPath: '/p/a', projectId: 'p_aaaaaaaaaaaaaaaa', place: PLACE, session: 'abc' }} shown />)
    await turn()
    sockets[0]!.opens()
    expect(opening()).toMatchObject({ projectPath: '/p/a', projectId: 'p_aaaaaaaaaaaaaaaa', place: PLACE, session: 'abc', cols: 100, rows: 30 })
    expect(opening().watch).toBeUndefined()
  })

  test('a conversation by its id alone (`watch`): no project and no place, so nothing is filed anywhere', async () => {
    render(<TerminalView theme="light" target={{ what: 'watch', session: 'abc' }} shown watched={false} />)
    await turn()
    sockets[0]!.opens()
    expect(Object.keys(opening()).filter((key) => key !== 'ticket').sort()).toEqual(['cols', 'rows', 'w', 'watch'])
    expect(opening()).toMatchObject({ watch: 'abc', w: false })
  })
})

describe('drawn only where somebody can see it (`held-output`)', () => {
  const text = (emulator: FakeTerminal) => emulator.written.join('')

  for (const [hiddenBy, hide] of [
    ['behind another view', { shown: false, watched: false }],
    ['on a page the host keeps hidden', { shown: true, watched: false }],
    ['in a task view the host keeps hidden', { shown: true, onScreen: false }],
  ] as const) {
    test(`${hiddenBy}: the first bytes are drawn, the rest held; shown again, all of it once, in order`, async () => {
      let drawn = 0
      const view = render(<TerminalView theme="light" target={at('/p/a')} shown onDrawn={() => void (drawn += 1)} />)
      await turn()
      sockets[0]!.opens()
      view.rerender(<TerminalView theme="light" target={at('/p/a')} onDrawn={() => void (drawn += 1)} {...hide} />)
      await turn()
      act(() => sockets[0]!.says('screen\r\n'))
      expect(drawn).toBe(1)
      act(() => sockets[0]!.says('one\r\n'))
      act(() => sockets[0]!.says('two\r\n'))
      expect(text(emulators[0]!)).toBe('screen\r\n')
      view.rerender(<TerminalView theme="light" target={at('/p/a')} shown />)
      await turn()
      expect(text(emulators[0]!)).toBe('screen\r\none\r\ntwo\r\n')
      act(() => sockets[0]!.says('three\r\n'))
      for (const line of ['screen', 'one', 'two', 'three']) expect(times(emulators[0]!, line)).toBe(1)
      expect(sockets.length).toBe(1)
    })
  }

  test('a window that is not on screen holds; shown again, it catches up', async () => {
    let state: DocumentVisibilityState = 'visible'
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
    try {
      render(<TerminalView theme="light" target={at('/p/a')} shown />)
      await turn()
      sockets[0]!.opens()
      act(() => sockets[0]!.says('screen\r\n'))
      state = 'hidden'
      act(() => void document.dispatchEvent(new Event('visibilitychange')))
      act(() => sockets[0]!.says('away\r\n'))
      expect(text(emulators[0]!)).toBe('screen\r\n')
      state = 'visible'
      act(() => void document.dispatchEvent(new Event('visibilitychange')))
      expect(text(emulators[0]!)).toBe('screen\r\naway\r\n')
    } finally {
      /* Back to the document's own. */
      delete (document as unknown as Record<string, unknown>).visibilityState
    }
  })
})
