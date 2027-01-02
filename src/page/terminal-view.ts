import { createElement as h, useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from 'react'
import { FitAddon } from '@xterm/addon-fit'
import { SearchAddon } from '@xterm/addon-search'
import { Terminal } from '@xterm/xterm'
import { NOT_COVERED, probeServer, ticket, type Covered, type FindCount } from 'kehikot-module-protocol/client'
export { findSlot } from 'kehikot-module-protocol/client/find'
import { xtermFind, type FindSlot, type XtermFind } from 'kehikot-module-protocol/client/find'

import { typedByPerson } from './input.js'
import { useKeepLast } from './keep-last.js'
import { landOn, releaseGate, type Landed } from './land-on.js'
import { heldOutput } from './held-output.js'
import { letGo } from './let-go.js'
import type { Kehikko } from './place.js'
import { settleSize } from './settle-size.js'

/**
 * The page's one gate for keys after Go to it (protocol 2.120.0, `releaseGate`): armed the moment the
 * Inbox's item is opened — before any view takes the keyboard — so a held Enter that pressed Go repeats
 * into no session, whichever view comes on screen. Let go of a key and it opens again.
 */
export const keyGate = releaseGate()

/**
 * How long a view waits before it opens its socket again after the connection was lost — closed with no
 * reason of the server's (a code under 4000: the front dropped it, the module or the host restarted, the
 * machine slept). Doubled on each attempt that fails, up to `RECONNECT_MAX_MS`.
 */
export const RECONNECT_FIRST_MS = 250
export const RECONNECT_MAX_MS = 5_000

/** What the view says over its screen while it attaches again: never a live-looking screen that takes keys and says nothing. */
export const RECONNECTING = 'Connection lost — reconnecting… what you type is sent when it is back.'

/** How long after an answer is pasted its Enter is sent: as long as the server waits after Compact (`ENTER_AFTER`). */
export const ENTER_AFTER_MS = 250

/**
 * One view of one run: xterm in the page, and a socket to the session the
 * server is holding.
 *
 * It is Terminal's `terminal-view.tsx` with one thing turned round. There,
 * the view OWNS the shell: unmounting it closes the socket and the pty dies.
 * Here the view is a viewer. The session belongs to the server (`live.ts`);
 * this attaches to it, is sent the screen as it stands, and follows along.
 * Unmounting closes the socket and nothing else — which is what lets a page
 * reload, a place switched away from, or a view let go to keep the page
 * light all leave an agent exactly where it was.
 *
 * What came over unchanged, each for the reason Terminal found the hard way
 * (its file has the essays): nothing is opened until the container has a real
 * width; a container with no size is not a container two columns wide; what
 * is typed before the socket opens is kept and flushed in order rather than
 * dropped; a keystroke can be what connects.
 *
 * ## Two kinds of frame, and why
 *
 * What the program prints arrives as BINARY and is written to the emulator
 * unread. What this module's server says to its own page — which session
 * this is, what it is called — arrives as TEXT. The kind of the frame is the
 * envelope, so nothing a program prints can be read as the second.
 *
 * The same view in every agent module. What the server says (`Said`) and the commands it takes (`Command`)
 * are the module's, passed in as types; nothing here reads them beyond handing them on. The emulator's
 * stylesheet (`@xterm/xterm/css/xterm.css`) is imported by the module's page, not here.
 */

/** xterm's palette, which does not follow the page's CSS: it paints with colours it was handed. */
function palette(theme: 'light' | 'dark', clear = noBackground()) {
  const colours = theme === 'dark'
    ? { background: '#0a0a0a', foreground: '#e5e5e5', cursor: '#e5e5e5', selectionBackground: '#333333' }
    : { background: '#ffffff', foreground: '#171717', cursor: '#171717', selectionBackground: '#d4d4d4' }
  return clear ? { ...colours, background: '#00000000' } : colours
}

/**
 * Whether the container draws no background (Settings › Appearance, protocol 2.82.0): the page's
 * `<html>` says so in `data-kehikot-background`, put there by the protocol's client. The emulator
 * then paints no background of its own either, and the canvas shows through.
 */
function noBackground(): boolean {
  return typeof document !== 'undefined' && document.documentElement.getAttribute('data-kehikot-background') === 'none'
}

export type Standing =
  | { at: 'opening' }
  | { at: 'live' }
  /** `code` is the server's reason as a number (see `CLOSED` in live.ts); 0 when the socket simply went. */
  | { at: 'closed'; code: number; why: string }

/**
 * The page's own word in what the view hands on: `typed` is said here, the first time a PERSON types into
 * this view. What the emulator answers the program by itself comes out of the same event and is not that
 * (see `input.ts`): it is sent on, and says nothing about the view. Everything else in a module's `Said`
 * is its server's word, handed on as it came.
 */
export interface SaidTyped {
  typed?: boolean
}

/**
 * What this view asks the server to put it on. The session and the place are fixed for the life of
 * the view; the project's folder is the one it is in when the view connects, which after a rename is
 * the new one (the same `projectId`).
 */
export type Target =
  | { what: 'install' }
  | {
      what: 'session'
      projectPath: string
      /** The project's permanent id, when the host sent one. */
      projectId?: string
      place: { epic: string | null; parts: string[]; kehikko: Kehikko | null; kehikkoName: string; kehikkoId?: number; partNames?: Record<string, string>; space?: { id: string; name?: string }[] }
      /** Null is a new session. */
      session: string | null
      /** The person chose to open a copy of a session another process has open. Said in the opening frame, as a word. */
      copy?: boolean
      exact?: true
    }
  /**
   * A view of one running terminal instance. Keep the requested conversation ID separate from its watch handle.
   */
  | { what: 'watch'; session: string; handle: string; settled: string | null }

export interface TerminalViewProps<S extends SaidTyped = SaidTyped, C extends string = string> {
  /**
   * Where the view puts what lands on a question after Go to it in Kehikot's Inbox (protocol 2.120.0,
   * `kehikot-agent-kit/page/land-on`): the screen left on the question, or said why not, and a held key
   * kept out of the session. Given only to the view on screen. Null when nothing is attached yet. Never types.
   */
  lander?: MutableRefObject<((question: string | null, live: boolean) => Landed | null) | null>
  /**
   * Said once, when the first of the program's bytes are drawn in the emulator or the socket ends
   * (protocol 2.70.0): the page's `ready()`, so the host's cover comes off over a drawn screen.
   */
  onDrawn?: () => void
  /**
   * Where the view puts its search of the screen and the scrollback, for the host's find bar
   * (protocol 2.69.0, `xtermFind`). Given only to the view on screen.
   */
  finder?: FindSlot
  /** The count again, when new output changed it under an open search. */
  onFound?: (count: FindCount) => void
  theme: 'light' | 'dark'
  target: Target
  /**
   * Open the session even while this view is hidden, at the emulator's own size, and fit it when it
   * is shown. Said for the view under the tile (protocol 2.58.0): a box too small for a terminal still
   * holds the place's session, so the tile has a real one to show — a new conversation is started,
   * and filed under the place by itself once its person speaks to it — instead of nothing until the
   * container is made larger.
   */
  background?: boolean
  /**
   * Where the view puts what sends Compact or Clear over its socket — the one the person's keys go
   * through — for the line under it. Given only to the view on screen. False when the socket is not open.
   */
  commands?: MutableRefObject<((which: C) => boolean) | null>
  /**
   * Where the view puts what types a person's answer into the session (the tile's Answer, protocol
   * 2.58.0): pasted as the emulator pastes, then Enter a moment later, on the socket the person's keys
   * go through. Given only to the view on screen. False when the socket is not open.
   */
  typer?: MutableRefObject<((text: string, current?: () => boolean, finish?: (sent: boolean) => void) => boolean) | null>
  /**
   * Whether this is the view on screen. The others are hidden by the parent and keep following — their
   * socket stays open, and what the program prints is held, not drawn (`kehikot-agent-kit/page/held-output`),
   * until they are shown.
   */
  shown: boolean
  /**
   * Whether the host has this page on screen (`useHost().visible`, protocol 2.45.0). The host hides a page
   * on a kehikko the person left, or in a folded container, with opacity, which nothing inside the frame can
   * see. Off, the view holds what the program prints and paints nothing, and catches up when it is on
   * again. A view's `watched` says it too; this is for a view that is not filed as watched (a task's view).
   * Default true: an older host never says.
   */
  onScreen?: boolean
  /**
   * Whether this is the view of the place the canvas is on — which it still
   * is while a list is drawn over it. The server is told, because a view
   * mounted behind another keeps its socket and is not somebody looking: a
   * session nobody is looking at, waiting at its prompt, is put away after a
   * long while and resumed when its place is opened (`QUIET_REST` in live.ts).
   */
  watched?: boolean
  onStanding?: (standing: Standing) => void
  /**
   * How much of this page the host's revealed header and footer cover now (`useHost().covered`,
   * protocol 2.42.0; the module says `reveal: 'over'`). The emulator is MOVED so its last line stays
   * above them, never refitted: a refit is a SIGWINCH and a full redraw, twice per hover. See
   * `kehikot-agent-kit/page/keep-last`. Nothing covered (an older host, focus mode off) moves nothing.
   */
  covered?: Covered
  /** The server's own word: which session this turned out to be, and what it is called. */
  onSaid?: (said: S) => void
}

export function TerminalView<S extends SaidTyped = SaidTyped, C extends string = string>({
  theme,
  target,
  shown,
  watched = shown,
  onScreen = true,
  onStanding,
  covered = NOT_COVERED,
  onSaid,
  commands,
  typer,
  lander,
  finder,
  onFound,
  background = false,
  onDrawn,
}: TerminalViewProps<S, C>) {
  /* Read inside the effect below, which runs once. A view is never re-pointed
     at another session: the parent mounts another for that. It is kept current,
     so that a view which connects after its project's folder was renamed says
     the folder the project is in now, never the old one. */
  const start = useRef(target)
  start.current = target
  const holder = useRef<HTMLDivElement>(null)
  const term = useRef<Terminal | null>(null)
  const replying = useRef(false)
  const inputVersion = useRef(0)
  const line = useRef<WebSocket | null>(null)
  const drawnLine = useRef<WebSocket | null>(null)
  const looking = useRef(watched)
  looking.current = watched

  /* Held in refs and read inside the effect rather than listed as
     dependencies: a parent that re-created a callback on every render would
     otherwise tear the socket down with it. */
  const told = useRef(onStanding)
  told.current = onStanding
  const said = useRef(onSaid)
  said.current = onSaid
  const drawnNow = useRef(onDrawn)
  drawnNow.current = onDrawn
  const behind = useRef(background)
  behind.current = background
  /* The search of this view's emulator, once it has one (`xtermFind`), and who hears a count that changed by itself. */
  const searching = useRef<XtermFind | null>(null)
  /* The same search, for landing on a question (protocol 2.120.0). */
  const scrollback = useRef<SearchAddon | null>(null)
  const gate = useRef(keyGate)
  const themeNow = useRef(theme)
  themeNow.current = theme
  const found = useRef(onFound)
  found.current = onFound
  /* Set by the effect below: connect now, if nothing is connected yet and it may be. */
  const connectNow = useRef<(() => void) | null>(null)
  /* Whether the person can see this view, as the page knows it; the effect below adds what only the
     browser knows (in the viewport, the window shown). Read by `paintNow`, which it sets. */
  const seen = useRef(shown && watched && onScreen)
  seen.current = shown && watched && onScreen
  const paintNow = useRef<(() => void) | null>(null)
  /* The connection was lost and the view is attaching again: said over the screen until it is back. */
  const [reconnecting, setReconnecting] = useState(false)

  useEffect(() => {
    const node = holder.current
    if (!node) return

    const terminal = new Terminal({
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: 12,
      scrollback: 5000,
      cursorBlink: true,
      theme: palette(theme),
      /* The search addon's marks are decorations, which xterm still calls a proposed API. */
      allowProposedApi: true,
      /* A see-through background, for a container that draws none (`noBackground`). */
      allowTransparency: true,
    })
    const fit = new FitAddon()
    terminal.loadAddon(fit)
    const search = new SearchAddon()
    terminal.loadAddon(search)
    const finding = xtermFind(search, terminal, { onCount: (count) => found.current?.(count), theme: () => themeNow.current })
    searching.current = finding
    scrollback.current = search
    /* After Go to it, a held key's repeats are not typed into the session (`releaseGate`). */
    terminal.attachCustomKeyEventHandler?.((event) => gate.current.pass(event))
    /* xterm 6 emits capitals on keypress but leaves the browser's default insertion
       enabled. A later IME replacement (keyCode 229) can then resend the helper's
       entire value. Cancel only the native insertion of keys xterm already handled. */
    const handled = terminal.onKey?.(({ domEvent }) => {
      if (domEvent.type === 'keypress' && !domEvent.isComposing && !terminal.options.screenReaderMode) {
        domEvent.preventDefault()
      }
    })
    terminal.open(node)
    term.current = terminal

    /* What the program prints is drawn only where somebody can see it (`held-output`): the page's word
       (`seen`), the viewport (a container scrolled off the canvas, a wrapper `hidden`) and the window. */
    let inView = true
    const windowShown = () => typeof document === 'undefined' || document.visibilityState !== 'hidden'
    const output = heldOutput((bytes, parsed) => terminal.write(bytes, parsed), {
      painting: seen.current && windowShown(),
      /* A catch-up longer than a frame is parsed out of sight, so the screen does not scroll through it. */
      concealed: (hidden) => {
        node.style.visibility = hidden ? 'hidden' : ''
      },
    })
    const paint = () => output.paint(seen.current && inView && windowShown())
    paintNow.current = paint
    const viewport =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver((entries) => {
          const last = entries[entries.length - 1]
          if (!last) return
          inView = last.isIntersecting
          paint()
        })
    viewport?.observe(node)
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', paint)

    /* A hidden view measures zero on both axes, so this is also what keeps a
       view mounted behind another from opening until it is shown. */
    const usable = () => node.clientWidth > 40 && node.clientHeight > 40
    /* Whether it may connect: it has a real size, or it was said to run behind the tile anyway. */
    const may = () => usable() || behind.current

    let socket: WebSocket | null = null
    const waiting: string[] = []
    /* The session the server said this view is on (a new one has an id once it is started): what the view
       asks for when it attaches again, so a lost connection never starts another conversation. */
    let named: string | null = null
    const initial = start.current
    let watchedSession = initial.what === 'watch' ? initial.settled : null
    /* Lost connections in a row, and the attempt waiting to be made: see `RECONNECT_FIRST_MS`. */
    let lost = 0
    let again: ReturnType<typeof setTimeout> | null = null
    /* Attached before: the screen the server sends on attaching replaces the one in the emulator. */
    let attached = false
    /* Set by this effect's cleanup. A socket closed BY the cleanup still
       reports its close, a tick later, and that is not news about the run:
       React mounts every view twice in development, and the first one's
       closing socket was being read as "the connection could not be made". */
    let left = false

    const connect = () => {
      if (socket || left) return
      /* Hidden behind the tile, it measures nothing: it opens at the emulator's own size, and is
         fitted once it is shown (the observer below). */
      if (usable()) {
        try {
          fit.fit()
        } catch {
          return
        }
      }
      const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
      const live = new WebSocket(`${scheme}://${location.host}/session`)
      live.binaryType = 'arraybuffer'
      socket = live
      line.current = live

      live.onopen = () => {
        if (left) return live.close()
        const asked = start.current
        live.send(
          JSON.stringify(
            asked.what === 'install'
              ? { ticket: ticket(), install: true, cols: terminal.cols, rows: terminal.rows }
              : asked.what === 'watch'
                ? { ticket: ticket(), watch: asked.handle, ...(looking.current ? {} : { w: false }), cols: terminal.cols, rows: terminal.rows }
                : {
                  ticket: ticket(),
                  projectPath: asked.projectPath,
                  ...(asked.projectId ? { projectId: asked.projectId } : {}),
                  place: asked.place,
                  session: named ?? asked.session,
                  ...(asked.exact ? { exact: true } : {}),
                  ...(asked.copy ? { copy: true } : {}),
                  /* Not on screen as it opens (behind another view, or the host keeps the page hidden): attaching is not a look. */
                  ...(looking.current ? {} : { w: false }),
                  cols: terminal.cols,
                  rows: terminal.rows,
                },
          ),
        )
        /* The pty is put at this size on attach: a settle that fits to it has nothing to say. */
        settled.known({ cols: terminal.cols, rows: terminal.rows })
        told.current?.({ at: 'live' })
        setReconnecting(false)
        if (visible.current) terminal.focus()
        /* Whatever was typed while this was opening, in order, after the opening frame. */
        for (const data of waiting.splice(0)) live.send(JSON.stringify({ d: data }))
        /* Taken for on screen unless said otherwise: it usually is, having just been shown. */
        if (!looking.current) live.send(JSON.stringify({ w: false }))
      }

      let ended = false
      /* The first of the program's bytes on this socket: the screen as it stands. */
      let first = true
      live.onmessage = (event: MessageEvent) => {
        if (left || socket !== live) return
        if (typeof event.data !== 'string') {
          /* The program's bytes, straight through and never parsed: drawn, or held while nobody can see them. */
          const bytes = new Uint8Array(event.data as ArrayBuffer)
          if (!first) return output.take(bytes)
          first = false
          lost = 0
          setReconnecting(false)
          /* Attached again: the server sends the whole screen, so the old one goes first, and what was
             held for it with it. Otherwise every line on it would be there twice. */
          if (attached) {
            output.forget()
            terminal.reset()
            terminal.write(bytes, () => { drawnLine.current = live })
            return
          }
          attached = true
          /* Drawn wherever the view is: the host takes its cover off a page once they are (`onDrawn`), and a
             page whose cover is up is one the host keeps hidden. */
          terminal.write(bytes, () => {
            drawnLine.current = live
            drawnNow.current?.()
          })
          return
        }
        try {
          const heard: unknown = JSON.parse(event.data)
          if (typeof heard === 'object' && heard !== null) {
            const { session, exists } = heard as { session?: unknown; exists?: unknown }
            const target = start.current
            if (typeof session === 'string' && session) {
              const expected = target.what === 'watch' ? watchedSession : target.what === 'session' && target.exact ? target.session : null
              if (expected && session !== expected) {
                live.close(4003, 'The terminal changed conversations.')
                return
              }
              if (target.what === 'watch' && exists === true) watchedSession = session
              named = session
            }
            said.current?.(heard as S)
          }
        } catch {
          /* Not this module's word. Dropped, not drawn. */
        }
      }
      const closed = (code: number, why: string) => {
        if (ended || left || socket !== live) return
        ended = true
        /* A session that ended and a server that stopped both end the socket.
           Ask which, so a page whose server has gone says that. */
        if (code < 4000) void probeServer()
        /* Lost, not ended: the server gave no reason of its own. The session is still the server's, and the
           person is still typing into this view, so it attaches again by itself — what they type meanwhile
           waits in `waiting` and is sent once it is back. An install is a run of its own, not reattached. */
        if (code < 4000 && start.current.what !== 'install') {
          socket = null
          line.current = null
          lost += 1
          const wait = Math.min(RECONNECT_FIRST_MS * 2 ** (lost - 1), RECONNECT_MAX_MS)
          told.current?.({ at: 'opening' })
          setReconnecting(true)
          again = setTimeout(() => {
            again = null
            if (!left) connect()
          }, wait)
          return
        }
        told.current?.({ at: 'closed', code, why })
        drawnNow.current?.()
      }
      live.onclose = (event: CloseEvent) => closed(event.code >= 4000 ? event.code : 0, event.reason || 'the connection ended')
      live.onerror = () => closed(0, 'the connection could not be made')
    }

    let typed = false
    const typing = terminal.onData((data: string) => {
      /* Everything is sent on: the program's questions have to be answered.
         Only what a person typed says the view holds something. */
      inputVersion.current++
      if (!typed && typedByPerson(data)) {
        typed = true
        said.current?.({ typed: true } as S)
      }
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ d: data }))
        return
      }
      /* Bounded, oldest first out: what survives is what was most recently meant. */
      waiting.push(data)
      if (waiting.length > 512) waiting.shift()
      if (!socket && !again && may()) connect()
    })

    /* Fitted and sent once the box has held still, not on every frame of it moving (`kehikot-agent-kit/page/settle-size`):
       each size is a SIGWINCH, and the program reprints its conversation on every one, leaving the
       last copy in the scrollback — nine of them for one 200ms animation of the host's grid. */
    const settled = settleSize(
      () => {
        /* An absent measurement is not a small one: do nothing at all. */
        if (!usable()) return null
        try {
          fit.fit()
        } catch {
          return null
        }
        return { cols: terminal.cols, rows: terminal.rows }
      },
      (size) => {
        if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ r: size }))
      },
    )
    const resized = new ResizeObserver(() => {
      /* A view torn down (StrictMode's first mount) connects nothing, whatever is still delivered to it. */
      if (left) return
      if (!socket) {
        if (!again && may()) connect()
        return
      }
      settled.observe()
    })
    resized.observe(node)

    /* Already laid out when this mounted: it has its size now and should not
       wait for an observation that may not come.

       One turn later, and not on this line: under StrictMode React runs this effect, its cleanup and
       the effect again before anything else gets a turn. Connecting here opened a socket for the
       first of those and closed it still connecting, which the browser logged as an error on every
       load ("WebSocket is closed before the connection is established"). The cleanup cancels this,
       so the view that stays is the only one that opens a socket (as in the Terminal module). Nothing
       typed is lost to the wait: `waiting` holds it, and a keystroke connects by itself. */
    const soon = setTimeout(() => {
      if (may()) connect()
    }, 0)
    connectNow.current = () => {
      if (!socket && !again && !left && may()) connect()
    }

    return () => {
      left = true
      connectNow.current = null
      paintNow.current = null
      viewport?.disconnect()
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', paint)
      clearTimeout(soon)
      if (again) clearTimeout(again)
      resized.disconnect()
      settled.dispose()
      handled?.dispose()
      typing.dispose()
      /* The viewer leaves. The session, on the server, is not touched. A socket still connecting is
         let go of rather than closed (`kehikot-agent-kit/page/let-go`): closing it is what the browser logs as a failure. */
      if (socket) letGo(socket)
      line.current = null
      searching.current = null
      finding.dispose()
      terminal.dispose()
      term.current = null
    }
    /* The theme is deliberately not a dependency: a theme change must not
       reconnect anything. It is applied to the live emulator below. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (term.current) term.current.options.theme = palette(theme)
  }, [theme])

  /* The container's background is switched on <html> by the client, not passed down: heard there. */
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return
    const heard = new MutationObserver(() => {
      if (term.current) term.current.options.theme = palette(themeNow.current)
    })
    heard.observe(document.documentElement, { attributes: true, attributeFilter: ['data-kehikot-background'] })
    return () => heard.disconnect()
  }, [])

  /* Became the view behind the tile after it was mounted: it connects, hidden — a turn later, as at
     mount, so a StrictMode remount never opens a socket only to drop it still connecting. */
  useEffect(() => {
    if (!background) return
    const soon = setTimeout(() => connectNow.current?.(), 0)
    return () => clearTimeout(soon)
  }, [background])

  /* Compact and Clear, for the line under this view: a frame on this view's own socket, and the keyboard back to the terminal. */
  useEffect(() => {
    if (!commands) return
    const send = (which: C) => {
      const live = line.current
      if (!live || live.readyState !== WebSocket.OPEN) return false
      live.send(JSON.stringify({ c: which }))
      term.current?.focus()
      return true
    }
    commands.current = send
    return () => {
      if (commands.current === send) commands.current = null
    }
  }, [commands])

  /* The host's find bar, for the view on screen: its search of the screen and the scrollback. */
  useEffect(() => {
    if (!finder) return
    const find: NonNullable<FindSlot['current']> = (query, ask) => (searching.current ? searching.current(query, ask) : 'unsupported')
    finder.current = find
    return () => {
      if (finder.current === find) finder.current = null
    }
  }, [finder])

  /* The tile's Answer: the words pasted as a person's paste is, and Enter after it, as Compact is typed. */
  useLayoutEffect(() => {
    if (!typer) return
    const type = (text: string, current?: () => boolean, finish?: (sent: boolean) => void) => {
      const live = line.current
      const emulator = term.current
      if (replying.current || !live || live.readyState !== WebSocket.OPEN || !emulator) return false
      replying.current = !!current
      emulator.paste(text)
      const version = inputVersion.current
      setTimeout(() => {
        const ok = line.current === live && live.readyState === WebSocket.OPEN &&
          (!current || (current() && typer.current === type && version === inputVersion.current))
        if (ok) live.send(JSON.stringify({ d: '\r' }))
        replying.current = false
        finish?.(ok)
      }, ENTER_AFTER_MS)
      return true
    }
    typer.current = type
    return () => {
      if (typer.current === type) typer.current = null
    }
  }, [typer])

  /* Go to it (protocol 2.120.0): the screen left on the question, or the conversation and why; nothing typed. */
  useEffect(() => {
    if (!lander) return
    const land = (question: string | null, live: boolean): Landed | null => {
      const emulator = term.current
      if (!visible.current || behind.current || document.visibilityState === 'hidden' || !emulator || !line.current || drawnLine.current !== line.current || line.current.readyState !== WebSocket.OPEN) return null
      gate.current.arm()
      return landOn(emulator, scrollback.current, question, { live })
    }
    lander.current = land
    return () => {
      if (lander.current === land) lander.current = null
    }
  }, [lander])

  /* On screen, or behind another view: said to the server as it changes. */
  useEffect(() => {
    const live = line.current
    if (live && live.readyState === WebSocket.OPEN) live.send(JSON.stringify({ w: watched }))
  }, [watched])

  /* Shown, hidden, the page put on screen or taken off it: drawn from now, or held from now. */
  useEffect(() => {
    paintNow.current?.()
  }, [shown, watched, onScreen])

  /* This became the view on screen: take the keyboard. */
  const visible = useRef(shown)
  visible.current = shown
  useEffect(() => {
    if (shown) term.current?.focus()
  }, [shown])

  /* After the effect that makes the emulator, so it is there to be read. */
  useKeepLast(holder, term, covered)

  /* The holder is moved, never resized, while the host's rows cover the page; the wrapper clips it. */
  return h(
    'div',
    { className: 'relative h-full w-full overflow-hidden' },
    h('div', { ref: holder, className: 'h-full w-full' }),
    reconnecting
      ? h(
        'div',
        {
          role: 'status',
          'data-reconnecting': '',
          className: 'pointer-events-none absolute inset-x-0 top-0 bg-amber-100 px-2 py-0.5 text-[11px] text-amber-900 dark:bg-amber-950 dark:text-amber-100',
        },
        RECONNECTING,
      )
      : null,
  )
}

export interface SessionMessage<State, Elsewhere, Command, Context, Limits = never> {
  session?: string | null
  label?: string
  opened?: string
  /** Whether the program has a record of the session yet. */
  exists?: boolean
  typed?: boolean
  /** What the session's program says it is doing, when it has said; null takes back what was said. */
  state?: State | null
  since?: number
  /**
   * The session is open in another process that cannot be attached to, and
   * nothing was started: who has it. Said just before the socket is closed.
   */
  elsewhere?: Elsewhere
  /** This is a view of a session the program runs in the background: the process that holds it. */
  background?: Elsewhere
  /** This is a copy, opened on purpose beside another process that has the conversation: that process. */
  copyOf?: Elsewhere
  /** The session was resumed without the program having been asked whether it runs elsewhere, and why. */
  unchecked?: 'too-old' | 'failed'
  /** Why folders on the project's list were not given to the session when it was started, a sentence each. */
  leftOut?: string[]
  /**
   * The project's folder was renamed while the session ran: where it is now, or null when the
   * program runs in its project's folder. Said on opening and when the server follows a rename.
   */
  moved?: string | null
  /** The folder the program was started in, and still has as its project root. */
  cwd?: string
  /**
   * The project's "Other folders sessions may work in" are not the ones the session was started
   * with (`changed`), or are again (`same`): they apply when it restarts. Said on opening and on a save.
   */
  folders?: 'changed' | 'same'
  /** The session's context (meter.ts), and why Compact and Clear cannot be pressed now — null when they can. */
  meter?: { session: string; context: Context | null; ready: string | null; limits?: Limits | null }
  /** The server's answer to Compact or Clear: typed, or why not. */
  commanded?: { which: Command; ok: boolean; why?: string }
}


/** A task lookup can lack the optional project identity and kehikko name. */
export function taskTarget(at: {
  projectPath: string
  projectId?: string | null
  watch?: string
  watchSession?: string | null
  exact?: true
  place: { epic: string | null; parts: string[]; kehikko: Kehikko | null; kehikkoName?: string | null }
}, session: string): Target {
  if (at.watch) return { what: 'watch', session, handle: at.watch, settled: at.watchSession ?? null }
  return {
    what: 'session', projectPath: at.projectPath, session, exact: at.exact,
    ...(at.projectId ? { projectId: at.projectId } : {}),
    place: { epic: at.place.epic, parts: at.place.parts, kehikko: at.place.kehikko, kehikkoName: at.place.kehikkoName ?? '' },
  }
}
