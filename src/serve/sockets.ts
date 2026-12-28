import { sayable } from '../run/fence.js'
import { size } from '../run/place.js'
import type { Viewer } from '../run/pty.js'

/**
 * A module's session socket on its own HTTP server: one path answered on the server's upgrade event, every
 * other upgrade (the dev server's own reload socket) left alone. `noServer`, because the port is the dev
 * server's and a module is one origin: a second listener would make the module's own socket cross-origin to
 * its own page. What is the module's is passed in: its name in the log, the path, the gate an upgrade passes
 * (origin and host), and what holds a socket once it is open.
 */

/** A request as far as an upgrade reads it. */
export interface UpgradeRequest {
  url?: string
  headers: { origin?: string; host?: string }
}

/** The connection an upgrade arrives on, as far as a refusal writes to it. */
export interface UpgradeSocket {
  write(data: string): unknown
  destroy(): unknown
}

/** The least a server has to be for this to attach to it (a dev server's may be HTTP/2, which is not `http.Server`). */
export interface Upgradable {
  on(event: 'upgrade', listener: (request: UpgradeRequest, socket: UpgradeSocket, head: Uint8Array) => void): unknown
}

/** An open socket, as what holds it uses it. */
export interface HeldSocket {
  open(): boolean
  sendBytes(data: Uint8Array): void
  sendText(text: string): void
  close(code?: number, reason?: string): void
  terminate(): void
}

/** What holds an open socket: told each text frame, and when it is gone. */
export interface Holder {
  heard(text: string): void
  gone(): void
}

export interface SocketOptions {
  /** The module's name, at the start of its log lines. */
  name: string
  /** The path the socket answers on. */
  path: string
  /** Whether an upgrade may open the socket; why not, for the log only. */
  gate(request: { origin?: string; host?: string }, port: number): { ok: true } | { ok: false; why: string }
  /** Hold a socket once it is open. */
  hold(socket: HeldSocket): Holder
}

/** Attach the socket to a server's upgrade event, on the port it really bound. */
export function serveSockets(server: Upgradable, port: number, log: (line: string) => void, options: SocketOptions): void {
  const { name, path } = options
  void (async () => {
    const { WebSocketServer } = await import('ws')
    const sockets = new WebSocketServer({ noServer: true })
    const upgrade = (request: UpgradeRequest, socket: UpgradeSocket, head: Uint8Array): void => {
      const url = new URL(request.url ?? '/', `http://127.0.0.1:${port}`)
      /* The dev server's own reload socket shares this server. Anything not ours is left alone. */
      if (url.pathname !== path) return
      const gate = options.gate({ origin: request.headers.origin, host: request.headers.host }, port)
      if (!gate.ok) {
        log(`${name}: refused an upgrade — ${gate.why}`)
        /* A bare 403. Which check failed is logged here and not sent. */
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
        socket.destroy()
        return
      }
      sockets.handleUpgrade(request as never, socket as never, head as never, (ws) => {
        const held = options.hold({
          open: () => ws.readyState === ws.OPEN,
          sendBytes: (data) => ws.send(data),
          sendText: (text) => ws.send(text),
          close: (code, reason) => ws.close(code, reason),
          terminate: () => ws.terminate(),
        })
        ws.on('message', (data: unknown, isBinary: boolean) => {
          if (!isBinary) held.heard(String(data))
        })
        ws.on('close', held.gone)
        ws.on('error', held.gone)
      })
    }
    server.on('upgrade', upgrade)
    log(`${name}: ready on ws://127.0.0.1:${port}${path}`)
  })().catch((error: unknown) => {
    log(`${name}: could not start — ${error instanceof Error ? error.message : String(error)}`)
  })
}

export interface SocketRuns<R extends object, O extends object> {
  name: string
  opening(text: string): O | string
  open(said: O, viewer: Viewer): Promise<R | { code: number; why: string }>
  detach(run: R, viewer: Viewer): void
  type(run: R, data: string): void
  look(run: R, viewer: Viewer, visible: boolean): void
  command(run: R, command: 'compact' | 'clear'): true | string
  resize(run: R, cols: number, rows: number): void
}

/** The adapter checks tickets and chooses installation or launch. */
export function hold<R extends object, O extends object>(ws: HeldSocket, runs: SocketRuns<R, O>, log: (line: string) => void): Holder {
  let run: R | null = null
  let ended = false
  let closing = false
  const CLOSED = { refused: 4403, silent: 4408, failed: 4500 }
  const MUST_SPEAK_WITHIN = 5000
  let admitted = false
  /* What arrives between admission and the run existing: the page sends its
     first resize a millisecond behind the opening frame. Read as a second
     opening frame it would be refused in the words for a wrong ticket — the
     race Terminal had and fixed. */
  const early: string[] = []

  const shut = (code: number, reason: string) => {
    if (closing || ended) return
    closing = true
    try {
      ws.close(code, sayable(reason))
    } catch {
      try {
        ws.terminate()
      } catch {
        /* Gone. */
      }
    }
  }

  const viewer: Viewer = {
    output: (data) => {
      if (ws.open()) ws.sendBytes(Buffer.from(data, 'utf8'))
    },
    say: (message) => {
      if (ws.open()) ws.sendText(JSON.stringify(message))
    },
    close: shut,
  }

  const silent = setTimeout(() => {
    if (!admitted) shut(CLOSED.silent, 'nothing was said')
  }, MUST_SPEAK_WITHIN)

  const heard = (text: string) => {
    if (closing || ended) return
    if (!admitted) {
      clearTimeout(silent)
      const said = runs.opening(text)
      if (typeof said === 'string') {
        log(`${runs.name}: ${said}`)
        shut(CLOSED.refused, said)
        return
      }
      admitted = true
      void runs.open(said, viewer)
        .then((opened) => {
          if ('code' in opened) return shut(opened.code, opened.why)
          /* The socket ended while the run was starting. The run is not ended
             with it: it belongs to this process, and the page that comes back
             finds it. */
          if (closing || ended || !ws.open()) return runs.detach(opened, viewer)
          run = opened
          for (const waiting of early.splice(0)) heard(waiting)
        })
        .catch((error: unknown) => {
          log(`${runs.name}: ${error instanceof Error ? error.message : String(error)}`)
          shut(CLOSED.failed, 'that could not be opened')
        })
      return
    }

    if (!run) {
      if (early.length < 64) early.push(text)
      return
    }

    return handleFrame(text, runs, run, viewer)
  }

  const gone = () => {
    if (ended) return
    ended = true
    clearTimeout(silent)
    /* The viewer leaves. The run stays. */
    if (run) runs.detach(run, viewer)
  }
  return { heard, gone }
}

function handleFrame<R extends object, O extends object>(text: string, runs: SocketRuns<R, O>, run: R, viewer: Viewer) {
  /* Every frame after the first is an envelope: `d` is what the emulator
     sent (typing, and its own replies), `r` a resize, `w` whether the view
     is the one on screen, `c` a person's press of Compact or Clear (one of
     two words, typed only when the session is at its prompt), and anything
     else is dropped rather than typed into somebody's session. */
  let said: unknown
  try {
    said = JSON.parse(text)
  } catch {
    return
  }
  if (typeof said !== 'object' || said === null) return
  const frame = said as Record<string, unknown>
  if (typeof frame.d === 'string') return runs.type(run, frame.d)
  if (typeof frame.w === 'boolean') return runs.look(run, viewer, frame.w)
  if (frame.c === 'compact' || frame.c === 'clear') {
    const done = runs.command(run, frame.c)
    return viewer.say({ commanded: { which: frame.c, ok: done === true, ...(done === true ? {} : { why: done }) } })
  }
  if (typeof frame.r === 'object' && frame.r !== null) {
    const asked = frame.r as { cols?: unknown; rows?: unknown }
    runs.resize(run, size(asked.cols, 20, 500, 80), size(asked.rows, 5, 200, 24))
  }
}

import type { RunSockets } from 'kehikot-module-protocol/run'

/** Bun's built server uses the same admission and frame handling as the dev server. */
function builtSockets(name: string, path: string, connect: (socket: HeldSocket) => Holder, log: (line: string) => void): {
  sockets: RunSockets<{ held: Holder | null }>
  listening: (port: number) => void
} {
  return {
    sockets: {
      paths: [path],
      data: () => ({ held: null }),
      open: (ws) => {
        ws.data.held = connect(
          {
            open: () => ws.readyState === 1,
            sendBytes: (data) => {
              ws.send(data)
            },
            sendText: (text) => {
              ws.send(text)
            },
            close: (code, reason) => ws.close(code, reason),
            terminate: () => ws.terminate(),
          },
        )
      },
      message: (ws, message) => {
        if (typeof message === 'string') ws.data.held?.heard(message)
      },
      close: (ws) => ws.data.held?.gone(),
      refused: (why) => log(`${name}: refused an upgrade — ${why}`),
    },
    listening: (bound) => log(`${name}: ready on ws://127.0.0.1:${bound}${path}`),
  }
}

type SocketLog = (line: string) => void

/** Both servers resolve the process's runs at startup. Each connection keeps its
 * own admission state and uses the module's opening callback. */
export function sessionServers<R extends object, O extends object, T extends
  Pick<SocketRuns<R, O>, 'detach' | 'type' | 'look' | 'command' | 'resize'> & { port: () => number | null }>(
  name: string, path: string, gate: SocketOptions['gate'], runsFor: (log: SocketLog) => T,
  opening: SocketRuns<R, O>['opening'],
  open: (runs: T, said: O, viewer: Viewer) => ReturnType<SocketRuns<R, O>['open']>,
) {
  function connect(port: () => number, log: SocketLog) {
    const runs = runsFor(log)
    runs.port = port
    return (socket: HeldSocket) => hold<R, O>(socket, {
      name, opening,
      open: (said, viewer) => open(runs, said, viewer),
      detach: runs.detach.bind(runs),
      type: runs.type.bind(runs),
      look: runs.look.bind(runs),
      command: runs.command.bind(runs),
      resize: runs.resize.bind(runs),
    }, log)
  }
  return {
    serveSessions(server: Upgradable, port: number, log: SocketLog) {
      serveSockets(server, port, log, { name, path, gate, hold: connect(() => port, log) })
    },
    sessionSockets(port: () => number, log: SocketLog) {
      return builtSockets(name, path, connect(port, log), log)
    },
  }
}
