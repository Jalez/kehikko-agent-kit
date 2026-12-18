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
