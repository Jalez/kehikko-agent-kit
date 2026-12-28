import { doorCarriesPlace, sessionNotes, subagentNotes, type PlacedGuard, type NotesPlace } from 'kehikot-module-protocol'
import type { NamedPlace } from '../run/place.js'
import type { Places, Result } from './model.js'
import type { DoorsAsked, HostPlace } from '../serve/host-place.js'

/** Only names belonging to the same place can be inherited from the launch. */
export function named<P extends Places>(key: string, places: P, started: NamedPlace, placeAt: (places: P, key: string) => NamedPlace | null, placeKey: (place: NamedPlace) => string): NamedPlace | null {
  const read = placeAt(places, key)
  /* The kehikko it was started on, when the record has none beside the space's key yet. */
  const place = read && read.kehikko === null && placeKey(started) === key ? { ...read, kehikko: started.kehikko } : read
  if (!place) return null
  const entry = Object.hasOwn(places.places, key) ? places.places[key] : undefined
  const same = placeKey(started) === key
  return {
    ...place,
    ...(entry?.kehikko?.name || (same && started.kehikkoName) ? { kehikkoName: entry?.kehikko?.name || started.kehikkoName } : {}),
    ...(same && started.partNames ? { partNames: started.partNames } : {}),
  }
}

export function notesPlace(projectPath: string, place: NamedPlace): NotesPlace {
  const kehikko = place.kehikko ? ('key' in place.kehikko ? place.kehikko.key : String(place.kehikko.id)) : null
  return {
    project: projectPath,
    epic: place.epic,
    parts: place.parts.map((id, i) => ({ id, ...(place.partNames?.[i] ? { name: place.partNames[i] } : {}) })),
    kehikko: kehikko ? { key: kehikko, ...(place.kehikkoName ? { name: place.kehikkoName } : {}) } : null,
    ...(place.space?.length ? { space: place.space.map((step) => ({ ...step })) } : {}),
  }
}

/** Resolve the issued token before consulting the provider's current filing policy. */
export function whereNow<Started extends { projectPath: string }>(
  session: string,
  token: string,
  needs: { startedOf(token: string): Started | null },
  projectRoot: (path: string) => Result<string>,
  currentPlace: (path: string, session: string, started: Started) => NamedPlace | null,
): { projectPath: string; started: Started; place: NamedPlace; kehikko: string | null } | null {
  const started = needs.startedOf(token)
  if (!started) return null
  const root = projectRoot(started.projectPath)
  if (!root.ok) return null
  const projectPath = root.value
  const place = currentPlace(projectPath, session, started)
  if (!place) return null
  const kehikko = place.kehikko && 'key' in place.kehikko ? place.kehikko.key : null
  return { projectPath, started, place, kehikko }
}

/** The main conversation alone receives messages and notices. */
export function conversationNotes(input: {
  projectPath: string
  session: string
  token: string
  needs: { doorsOf(token: string): string[] | null }
  SELF: Parameters<typeof sessionNotes>[0]['self']
  place: NamedPlace | null
  key: string | null
  kehikko: string | null
  answer: HostPlace | null
  hostDoor: string | null
  readSettings: (path: string) => { actOnMessages: boolean }
  held: () => string[] | null
  event: string
  told: Parameters<typeof sessionNotes>[2]
}) {
  const { projectPath, session, token, needs, SELF, place, key, kehikko, answer, hostDoor, readSettings, held, event, told } = input
  return sessionNotes(
    {
      place: place ? notesPlace(projectPath, place) : null,
      /* A kehikko this record names only by its old row number was not asked about: its modules are read_canvas's to say. */
      modules: place?.kehikko && !kehikko ? null : (answer?.modules ?? null),
      absent: answer?.absent ?? null,
      hostDoor,
      self: SELF,
      connected: needs.doorsOf(token),
      key,
      /* Unread messages from other agent sessions, handed by the host and now delivered (protocol 2.41.0). */
      messages: answer?.messages ?? null,
      messagesMore: answer?.messagesMore ?? 0,
      /* Only a door that carries the token lists the message tools; one without is told so, and how to get them (protocol 2.66.0). */
      messaging: answer?.messages ? { session, listed: doorCarriesPlace(needs.doorsOf(token), SELF) } : null,
      /* The person's standing permission to act on messages (protocol 2.43.0), this project's setting. */
      actOnMessages: readSettings(projectPath).actOnMessages,
      /* The skills it has (protocol 2.44.0): unknown without its folder, then the host's lists are said as they are. */
      holds: held(),
      /* The skills the person wrote for this kehikko (protocol 2.53.0): installed at the start; one added since is said with where to read it. */
      kehikkoSkills: place?.kehikko && !kehikko ? null : (answer?.kehikkoSkills ?? null),
      /* Kehikot's own changes for agents (protocol 2.62.0); each module's are on it in `modules`. Said once after an update. */
      host: answer?.host ?? null,
      /* The project's notice board (protocol 2.114.0): what other sessions and the person say is true there now, quoted, to read. Whole at a start, then each change once. */
      board: answer?.notices ?? null,
    },
    event === 'SessionStart' ? 'start' : 'prompt',
    told,
  )
}

interface Host {
  host(asked: DoorsAsked): Promise<HostPlace | null>
}

export function checkedEvent<E extends string>(
  asked: { event: string; session: string; token: string | null },
  events: readonly E[],
  program: { isId(id: string): boolean },
  pattern: RegExp,
) {
  const event = events.find((one) => one === asked.event)
  const { session, token } = asked
  if (!event || !program.isId(session) || !token || !pattern.test(token)) return null
  return { event, session, token }
}

export async function mainContext(projectPath: string, projectId: string | null, token: string, needs: Host, place: NamedPlace | null, placeKey: (place: NamedPlace) => string) {
  const key = place ? placeKey(place) : null

  const kehikko = place?.kehikko && 'key' in place.kehikko ? place.kehikko.key : null
  const answer = place ? await needs.host({ projectPath, projectId, token, kehikko, messages: true, notices: true }).catch(() => null) : null
  const hostDoor = answer?.doors.find((door) => door.module === 'kehikko')?.name ?? null
  return { place, key, kehikko, answer, hostDoor }
}

export function childNotes(projectPath: string, place: NamedPlace, unread: boolean, answer: HostPlace | null,
  SELF: Parameters<typeof subagentNotes>[0]['self'], held: () => string[] | null, history: () => Parameters<typeof subagentNotes>[2]) {
  /* What the session was last told: what changed since then is said to the subagent too (protocol 2.62.0). Nothing is written. */
  return subagentNotes(
    {
      place: notesPlace(projectPath, place),
      modules: unread ? null : (answer?.modules ?? null),
      absent: answer?.absent ?? null,
      hostDoor: answer?.doors.find((door) => door.module === 'kehikko')?.name ?? null,
      self: SELF,
      holds: held(),
      kehikkoSkills: unread ? null : (answer?.kehikkoSkills ?? null),
      /* Kehikot's own changes for agents (protocol 2.62.0), told to a subagent as to its session. */
      host: answer?.host ?? null,
      /* The project's notice board (protocol 2.114.0): a subagent edits files too. Nothing is kept as told. */
      board: answer?.notices ?? null,
    },
    answer?.guards ?? null,
    history(),
  )
}

export interface EditFiles {
  home: string | null
  checkoutOf(path: string): 'main' | 'linked' | null
}

export interface GuardCache {
  keptGuards(token: string): { at: number; guards: PlacedGuard[] } | null
  keepGuards(token: string, guards: PlacedGuard[]): void
  now?(): number
}

/** A guard lookup never consumes the session's unread messages. Null means no reliable decision. */
export async function sessionGuards(token: string, needs: GuardCache & Host, freshMs: number,
  locate: () => { projectPath: string; started: { projectId: string | null }; kehikko: string | null } | null) {
  const now = needs.now?.() ?? Date.now()
  const kept = needs.keptGuards(token)
  let guards = kept && now - kept.at < freshMs ? kept.guards : null
  if (guards === null) {
    const where = locate()
    const answer = where ? await needs.host({ projectPath: where.projectPath, projectId: where.started.projectId, token, kehikko: where.kehikko, messages: false }).catch(() => null) : null
    /* The session has a place, the host did not answer (Kehikot restarting) and nothing was kept: not known, so not "no guards". The plugin asks again. */
    if (where && !answer && !kept) return null
    guards = answer ? (answer.guards ?? []) : (kept?.guards ?? [])
    needs.keepGuards(token, guards)
  }
  return guards
}

export function launchOf<S extends { projectPath: string }>(token: string, needs: { startedOf(token: string): S | null }, projectRoot: (path: string) => Result<string>) {
  const started = needs.startedOf(token)
  if (!started) return null
  const root = projectRoot(started.projectPath)
  return root.ok ? { started, projectPath: root.value } : null
}

export function childContext(needs: Host, token: string, where: { projectPath: string; started: { projectId: string | null }; kehikko: string | null }) {
  const { projectPath, started, kehikko } = where
  return needs.host({ projectPath, projectId: started.projectId, token, kehikko, messages: false, notices: true }).catch(() => null)
}

export function filedPlace<P extends Places>(places: P | null, session: string, started: NamedPlace,
  homeOf: (places: P, session: string) => string | null, named: (key: string, places: P, started: NamedPlace) => NamedPlace | null) {
  const home = places ? homeOf(places, session) : null
  const entry = places && Object.hasOwn(places.sessions, session) ? places.sessions[session] : undefined
  return home && places ? named(home, places, started) : entry?.detached || entry?.ignored ? null : started
}

export function retryFiling<P extends Places>(read: Result<P>, session: string, left: number, needs: { later?(run: () => void, ms: number): void },
  homeOf: (places: P, session: string) => string | null, again: () => Promise<void>, delay: number) {
  const entry = read.ok && Object.hasOwn(read.value.sessions, session) ? read.value.sessions[session] : undefined
  if (left <= 1 || !needs.later || (read.ok && homeOf(read.value, session)) || entry?.ignored || entry?.detached) return
  needs.later(() => void again().catch(() => {}), delay)
}

const ownOfKey = (places: Places, key: string): string | null => (Object.hasOwn(places.places, key) ? (places.places[key]?.own ?? places.places[key]?.current ?? null) : null)

/** A token already assigned to a conversation is never handed to its replacement. */
export async function fileConversation<P extends Places>(input: {
  projectPath: string
  place: NamedPlace
  said: string
  token: string
  read: Result<P>
  settled(): Promise<string | null>
  current(): boolean
  homeOf(places: P, session: string): string | null
  isPlaceless(places: P, session: string): boolean
  needs: { log(line: string): void; told(path: string, assigned: { key: string; session: string }): void }
  byToken(places: P, token: string): unknown
  placeKey(place: NamedPlace): string
  born(path: string, place: NamedPlace, session: string, token: string | null, about: { placeless?: true }): Result<unknown>
  placeless(): boolean
  prefix: string
  command: string
}) {
  const { projectPath, place, said, token, read, needs, byToken, placeKey, born, placeless, prefix, command, homeOf, isPlaceless } = input
  if (!read.ok) return false
  const places = read.value
  function leftAlone(id: string): boolean {
    const entry = Object.hasOwn(places.sessions, id) ? places.sessions[id] : undefined
    return Boolean(homeOf(places, id) || entry?.ignored || entry?.detached || isPlaceless(places, id))
  }
  if (leftAlone(said)) return false
  const session = await input.settled()
  if (!session || !input.current()) return false
  if (session !== said && leftAlone(session)) return true
  const free = !byToken(places, token)
  const before = ownOfKey(places, placeKey(place))
  const written = born(projectPath, place, session, free ? token : null, placeless() ? { placeless: true } : {})
  if (!written.ok) {
    needs.log(`${prefix}: ${session} could not be filed under the place it was started at — ${written.error}`)
    return false
  }
  needs.log(`${prefix}: ${session} filed under the place it was started at${before ? '' : ', as its kehikko’s own (it had none)'} — no ${command} needed`)
  needs.told(projectPath, { key: placeKey(place), session })
  return true
}

export function contextRequest<E extends string, S extends { projectPath: string }>(
  asked: { event: string; session: string; token: string | null },
  events: readonly E[],
  needs: { program: { isId(id: string): boolean }; startedOf(token: string): S | null; between?: { due(token: string, projectPath: string): boolean } },
  pattern: RegExp,
  projectRoot: (path: string) => Result<string>,
) {
  const checked = checkedEvent(asked, events, needs.program, pattern)
  if (!checked) return null
  if (checked.event === 'SubagentStart') return { ...checked, child: true as const }
  const launch = launchOf(checked.token, needs, projectRoot)
  if (launch && checked.event === 'PostToolUse' && needs.between && !needs.between.due(checked.token, launch.projectPath)) return null
  return launch && { ...checked, ...launch, child: false as const }
}
