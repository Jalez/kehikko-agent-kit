import { PROJECT_ID } from 'kehikot-module-protocol'
import { sameTicket, type ToolReporter } from 'kehikot-module-protocol/serve'
import { CLOSED_ORPHANED } from '../serve/top.js'
import type { DoorsAsked, HostPlace, SessionDoor } from '../serve/host-place.js'
import type { FindProviders } from '../serve/work-queue.js'
import type { TurnRecorder } from '../record/turns.js'
import type { Screen, Spawn } from './pty.js'
import type { ActivityRow } from './rows.js'
import type { Notice } from './live.js'
import type { Stated } from './watch.js'
import { size, readPlace, type NamedPlace } from './place.js'

export const CLOSED = {
  ended: 4000,

  rested: 4001,
  installed: 4010,
  notInstalled: 4011,
  refused: 4403,
  missing: 4404,
  silent: 4408,

  elsewhere: 4409,

  orphaned: CLOSED_ORPHANED,

  moved: 4002,
  failed: 4500,
} as const

export type Opening<Task = {}> =
  | { what: 'install'; cols: number; rows: number }
  | ({
      what: 'session'
      projectPath: string
      projectId?: string | null
      place: NamedPlace
      session: string | null
      copy?: true
      exact?: true
      unwatched?: true
      folder?: string
      cols: number
      rows: number
    } & Task)

/** Trusted fields supplied by task launchers only, never taken from an opening frame. */
export type TaskFields<Key extends string> = Partial<Record<Key, string>> & { prepare?: true; task?: true; placeless?: true }
export interface TaskWatch { watch: string; watchSession: string | null }
export type WatchOpening = { what: 'watch'; handle: string; unwatched?: true; cols: number; rows: number }
interface Identity {
  isId(id: string): boolean
}

export function opening(raw: unknown, ticket: string, program: Identity): Opening | string
export function opening(raw: unknown, ticket: string, program: Identity, watch: true): Opening | WatchOpening | string
export function opening(raw: unknown, ticket: string, program: Identity, watch = false): Opening | WatchOpening | string {
  if (typeof raw !== 'string') return 'The first frame must be text.'
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return 'The first frame must be JSON naming a ticket.'
  }
  if (typeof parsed !== 'object' || parsed === null) return 'The first frame must be a JSON object.'
  const held = parsed as Record<string, unknown>
  if (typeof held.ticket !== 'string' || !sameTicket(held.ticket, ticket)) {
    return 'That did not carry this module’s ticket. Only the page this module serves has it.'
  }
  const cols = size(held.cols, 20, 500, 80)
  const rows = size(held.rows, 5, 200, 24)
  if (held.exact === true && (held.install === true || held.watch !== undefined)) return 'An exact opening requires a session.'
  if (held.install === true) return { what: 'install', cols, rows }
  /* A server-issued handle for one running terminal in the `agent.tasks` view. */
  if (watch && held.watch !== undefined) {
    if (typeof held.watch !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(held.watch)) return 'That is not a terminal watch handle.'
    return { what: 'watch', handle: held.watch, ...(held.w === false ? { unwatched: true as const } : {}), cols, rows }
  }

  if (typeof held.projectPath !== 'string' || !held.projectPath) return 'A session belongs to a project, and no project was named.'
  const place = readPlace(held.place)
  if (!place) return 'That did not say which place the session is for.'
  const session = held.session ?? null
  if (session !== null && (typeof session !== 'string' || !program.isId(session))) return 'That is not a session id.'
  if (held.exact === true && (session === null || held.copy === true)) return 'An exact opening requires a session and cannot open a copy.'
  const projectId = typeof held.projectId === 'string' && PROJECT_ID.test(held.projectId) ? held.projectId : null
  return {
    what: 'session',
    projectPath: held.projectPath,
    ...(projectId ? { projectId } : {}),
    place,
    session,
    ...(held.exact === true ? { exact: true as const } : {}),
    ...(held.copy === true && session !== null ? { copy: true as const } : {}),
    ...(held.w === false ? { unwatched: true as const } : {}),
    cols,
    rows,
  }
}

export interface Showing {
  projectPath: string

  key: string
  place: NamedPlace

  onScreen: boolean
  since: number
}

export interface Follower<Context> {
  notices: boolean

  project?: string | null
  state(stated: Stated): void
  notice(notice: Notice): void

  activity?(rows: ActivityRow[]): void

  sessions?(project: string, assigned?: { key: string; session: string }): void

  context?(said: Metered<Context>): void
}

export interface Metered<Context> {
  session: string
  context: Context | null
}

export interface SessionsChanged {
  project: string
  key?: string
  session?: string
}

export interface RunsOptions<Program, Posting> {
  spawn: Spawn
  screen: (cols: number, rows: number) => Screen | Promise<Screen>
  program?: Program
  grace?: number
  quiet?: number
  stale?: number
  heldWait?: number
  port?: () => number | null
  every?: number | null
  watchEvery?: number | null
  meterEvery?: number | null
  now?: () => number
  log?: (line: string) => void
  doors?: (asked: DoorsAsked) => Promise<SessionDoor[] | null>
  posting?: Posting
  place?: (asked: DoorsAsked) => Promise<HostPlace | null>
  fetch?: typeof fetch
  configBase?: string
  host?: string | null
  tools?: ToolReporter
  services?: FindProviders
  recorder?: TurnRecorder | null
}

/** One token cache per module. Refreshing a token also moves it to the back. */
export function placementCache() {
  const placedKeys = new Map<string, string>()
  function rememberPlaced(token: string, projectPath: string): void {
    placedKeys.delete(token)
    placedKeys.set(token, projectPath)
    while (placedKeys.size > 500) placedKeys.delete(placedKeys.keys().next().value!)
  }
  return { placedKeys, rememberPlaced }
}

export function onlyEntry<P extends { places: Record<string, unknown> }>(
  places: P,
  id: string,
  homeOf: (places: P, id: string) => string | null | undefined,
  attachedIds: (places: P, key: string) => readonly string[],
): P['places'][string] | null {
  const key = homeOf(places, id)
  if (!key) return null
  const ids = attachedIds(places, key)
  return ids.length === 1 && ids[0] === id ? (places.places[key] as P['places'][string]) : null
}

export function uncheckedLine(name: string, why: 'too-old' | 'failed', method = 'lsof'): string {
  const said =
    why === 'too-old'
      ? `This ${name} cannot say whether a conversation is already open somewhere else, so this one was resumed without checking. Update ${name} to have that checked.`
      : `Which process holds this conversation could not be asked (${method}), so it was resumed without checking whether it is open somewhere else.`
  return `\x1b[2m${said}\x1b[0m\r\n`
}

export function singlePlace<P extends { places: Record<string, unknown> }>(
  home: Parameters<typeof onlyEntry<P>>[2],
  attached: Parameters<typeof onlyEntry<P>>[3],
) {
  return (places: P, id: string) => onlyEntry(places, id, home, attached)
}

/** Give each activity reader its own bounded placement history. */
export function placedActivity<P extends object, A>(activity: (port: P & { placedKeys: Map<string, string> }) => A, port: P) {
  const cache = placementCache()
  return { ...cache, ...activity({ ...port, placedKeys: cache.placedKeys }) }
}
