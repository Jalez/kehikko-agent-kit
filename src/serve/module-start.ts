import type { Before, RunOptions } from 'kehikot-module-protocol/run'
import { originFor, registerAt } from 'kehikot-module-protocol/serve'

type Log = (line: string) => void
type Module = { ID: string; PREFERRED_PORT: number }

/** Registration is an explicit action, separate from starting the server. */
export function registerModule({ ID, PREFERRED_PORT }: Module, dir: string, port?: string,
  write = registerAt, log: Log = line => console.log(line)) {
  const written = write({ id: ID, origin: originFor(Number(port ?? PREFERRED_PORT)), dir })
  log(`registered: ${written.file} -> ${written.url} (${written.dir})`)
  if (written.was) log(`  (was ${written.was.url} in ${written.was.dir})`)
  log('Start the app with ./run.sh, then reload the host; it sweeps the directory on every read.')
}

type Options = RunOptions
interface Doors extends Pick<Options, 'answer' | 'stream' | 'ours'> {
  MANIFEST: Options['manifest']
  BUILD: Options['build']
  TICKET: Options['ticket']
  MOST_READ: Options['maxBodyBytes']
  servingAt(origin: string): void
}

/** Keep the host-only handler ahead of ordinary doors. Session callbacks follow
 * the bound port even when the preferred port was occupied. */
export async function serveModule<T>(
  run: (options: RunOptions<T>) => Promise<{ port: number }>,
  dir: string, { ID, PREFERRED_PORT }: Module, doors: Doors,
  live: {
    sessionSockets(port: () => number, log: Log): { sockets: NonNullable<RunOptions<T>['sockets']>; listening(port: number): void }
    theRuns(log: Log): { endAll(): void }
  },
  host: (log: Log) => Before, start?: (log: Log) => void,
) {
  const log = (line: string) => console.log(line)
  start?.(log)
  let port = PREFERRED_PORT
  const sessions = live.sessionSockets(() => port, log)
  const running = await run({
    id: ID, prefer: PREFERRED_PORT, dir,
    manifest: doors.MANIFEST, answer: doors.answer, stream: doors.stream,
    build: doors.BUILD, ticket: doors.TICKET, maxBodyBytes: doors.MOST_READ,
    ours: doors.ours, sockets: sessions.sockets, before: host(log),
    onStop: () => live.theRuns(log).endAll(),
  })
  port = running.port
  doors.servingAt(originFor(port))
  sessions.listening(port)
}
