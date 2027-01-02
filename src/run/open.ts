import { attachedIds, AttachmentConflict, canOpenExactAt } from '../record/attachment.js'
import { ORPHANED, type Top } from '../serve/top.js'
import type { Refusal } from './project.js'
import type { Viewer } from './pty.js'
import type { NamedPlace } from './place.js'

interface Request {
  projectPath: string
  projectId?: string | null
  place: NamedPlace
  session: string | null
  cols: number
  rows: number
  unwatched?: boolean
  exact?: boolean
  copy?: boolean
}
interface Live {
  switchedTo?: string
  ended?: boolean
  key?: string | null
  projectPath?: string
  projectId?: string | null
  joined: unknown
  owned: boolean
  copyOf: unknown
  settled: string | null
}
type Result<T> = { ok: true; value: T } | { ok: false; error: string }
interface OpenPort<R, A> {
  CLOSED: { refused: number; orphaned: number }
  projectRoot(path: string): Result<string>
  readPlaces(path: string): Result<Parameters<typeof attachedIds>[0]>
  placeKey(place: NamedPlace): string
  know(path: string): void
  find(id: string): R | null
  topOf(path: string, id: string): Promise<Top | Refusal | null>
  claim(run: R, path: string, project: string | null): boolean
  remember(run: R, place: NamedPlace): void
  attach(run: R, viewer: Viewer, cols: number, rows: number, how: 'attached' | 'background' | 'copy' | 'resumed' | 'new', watched: boolean): void
  newId(): string
  start(path: string, id: string, asked: A): Promise<R | Refusal>
}

/** One per run manager. Concurrent viewers share parent lookup and launch, but attach separately. */
export class SessionOpener<R extends Live> {
  private readonly resolving = new Map<string, Promise<Top | Refusal | null>>()
  private readonly starting = new Map<string, Promise<R | Refusal>>()

  async open<A extends Request>(asked: A, viewer: Viewer, port: OpenPort<R, A>): Promise<R | Refusal> {
    const { projectRoot, readPlaces, placeKey, CLOSED } = port
    const root = projectRoot(asked.projectPath)
    if (!root.ok) return { code: CLOSED.refused, why: root.error }
    const projectPath = root.value
    const unavailable = () => ({ code: CLOSED.refused, why: 'The exact conversation is unavailable at this space.' })
    const exactKey = asked.exact ? placeKey(asked.place) : null
    const exactRecorded = (session: string) => {
      const read = readPlaces(projectPath)
      return exactKey !== null && read.ok && canOpenExactAt(read.value, exactKey, session)
    }
    const exactRun = (run: R) => run.settled === asked.session && !run.ended && !run.switchedTo && !run.copyOf &&
      (!run.key || run.key === exactKey) && (!run.projectPath || run.projectPath === projectPath) &&
      (!run.projectId || !asked.projectId || run.projectId === asked.projectId)
    if (asked.exact && (!asked.session || asked.copy || !exactRecorded(asked.session))) return unavailable()
    if (!asked.session) {
      const read = readPlaces(projectPath)
      if (!read.ok) return { code: CLOSED.refused, why: read.error }
      const attached = attachedIds(read.value, placeKey(asked.place))
      if (attached.length > 1) return { code: CLOSED.refused, why: new AttachmentConflict().message }
      if (attached.length) asked = { ...asked, session: attached[0]! }
    }
    if (!asked.exact) port.know(projectPath)

    /* A sub-agent's conversation recorded as the place's (the kit's rule, the same in every agent module): never
       resumed by itself but as the conversation that spawned it, which the record is rewritten to; one whose parent
       is not here is said in plain words. */
    if (!asked.exact && asked.session && !port.find(asked.session)) {
      const key = JSON.stringify([projectPath, asked.session])
      const lookup = this.resolving.get(key) ?? port.topOf(projectPath, asked.session)
      this.resolving.set(key, lookup)
      const top = await lookup.finally(() => {
        if (this.resolving.get(key) === lookup) this.resolving.delete(key)
      })
      if (top && 'code' in top) return top
      if (top && 'orphan' in top) return { code: CLOSED.orphaned, why: ORPHANED }
      if (top && top.id !== asked.session) {
        viewer.say({ session: top.id })
        asked = { ...asked, session: top.id }
      }
    }

    const running = asked.session ? port.find(asked.session) : null
    if (running) {
      if (asked.exact && !exactRun(running)) return unavailable()
      if (running.switchedTo) return { code: CLOSED.refused, why: 'This terminal switched conversations. Close it before reopening the original conversation.' }
      if (!asked.exact) {
        if (!port.claim(running, projectPath, asked.projectId ?? null)) return { code: CLOSED.refused, why: 'That session is running in another project.' }
        port.remember(running, asked.place)
      }
      port.attach(running, viewer, asked.cols, asked.rows, 'attached', !asked.unwatched)
      return running
    }

    const id = asked.session ?? port.newId()
    const inFlight = this.starting.get(id)
    const started = inFlight ?? port.start(projectPath, id, asked)
    if (!inFlight) {
      this.starting.set(id, started)
      const release = () => this.starting.delete(id)
      void started.then(release, release)
    }
    const run = await started
    if ('code' in run) {
      /* Said before the socket closes: a close reason is 123 bytes, and this is what the page asks its person with. */
      if (asked.exact && run.elsewhere) return { code: CLOSED.refused, why: run.why }
      if (run.elsewhere) viewer.say({ elsewhere: run.elsewhere, session: id })
      return run
    }
    if (asked.exact && (!exactRun(run) || !exactRecorded(id))) return unavailable()
    port.attach(run, viewer, asked.cols, asked.rows, inFlight ? 'attached' : run.joined && !run.owned ? 'background' : run.copyOf ? 'copy' : run.settled ? 'resumed' : 'new', !asked.unwatched)
    return run
  }
}
