/**
 * The least of a terminal the Runs core drives, and of a socket that watches one: the same in every agent
 * module, moved here from each module's `live.ts`. The module's pty spawns; the kit never does — it is handed
 * a `Spawn`, and ends only a pty it was handed.
 */

/** The least of a pty the Runs core uses, so a test can stand one in. */
export interface Pty {
  pid: number
  write(data: string): void
  resize(cols: number, rows: number): void
  kill(): void
  onData(heard: (chunk: string) => void): unknown
  onExit(heard: (exit: { exitCode: number }) => void): unknown
}

export type Spawn = (
  file: string,
  args: string[],
  options: { cwd: string; cols: number; rows: number; env: NodeJS.ProcessEnv },
) => Pty | Promise<Pty>

/** The second emulator: fed what the pty says, asked for the screen when a viewer arrives. */
export interface Screen {
  write(data: string, done?: () => void): void
  resize(cols: number, rows: number): void
  /** The screen and its scrollback, as bytes a fresh emulator can be written. */
  serialize(): string
  dispose(): void
}

/** One socket watching a run. `output` is the program's bytes; `say` is this module's own word. */
export interface Viewer {
  output(data: string): void
  say(message: Record<string, unknown>): void
  close(code: number, reason: string): void
}

/** The process and everything it started: the group first, then the pty. */
export function kill(pty: Pty): void {
  try {
    if (pty.pid > 1) process.kill(-pty.pid, 'SIGHUP')
  } catch {
    /* Already gone, or never had its own group. */
  }
  try {
    pty.kill()
  } catch {
    /* Same. */
  }
}

/** One viewer's socket as `hold` needs it, whichever server holds it: `ws` under Vite, Bun's own under `serve.ts`. */
export interface Connection {
  open: () => boolean
  /** Bytes, sent as a binary frame: what the program printed. */
  sendBytes: (data: Uint8Array) => void
  /** Text: what this module says to its own page. */
  sendText: (text: string) => void
  close: (code: number, reason: string) => void
  terminate: () => void
}

/** What a server tells a held connection: a text frame heard, or the socket gone. */
export interface Held {
  heard: (text: string) => void
  gone: () => void
}
