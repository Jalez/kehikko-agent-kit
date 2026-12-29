import { readStarting, type Starting } from './attachment.js'
import { readDecisions, type DecisionRecord } from '../run/decisions.js'
export type { KeptDecision } from '../run/decisions.js'
import { KEHIKOT_DIR, PLACE_TOKEN, taskStepSchema } from 'kehikot-module-protocol'
import { folderOf } from '../serve/folder.js'
import { foldPlaces } from './places.js'
import { beside } from './belong.js'
import { restartOf } from './restart.js'
import { isKehikkoKey, placeKeys, type Place } from '../page/place.js'

export { PLACE_TOKEN }

export const FILE = 'places'
export type CutKind = 'turn' | 'ended' | 'stopped' | 'failed'
interface CutOff<K extends CutKind> { at: number; kind: K; summary: string; tasks: number }

export interface PlaceEntry {
  epic: string | null
  parts: string[]
  /**
   * The kehikko, as a person reads it. With a `key`, that is what the place is
   * filed under and `id` is only the row number a host last called it by.
   * Without one, the place is filed under `id` (an older host).
   */
  kehikko: { key?: string; id?: number; name: string } | null
  sessions: string[]
  /**
   * The session last open at this place: the one a person last chose, opened
   * or carried the conversation on in. Opened directly the next time, however
   * many others the place lists. One of `sessions`, or absent.
   */
  current?: string
  /**
   * The conversation that is this place's OWN: the one its frame names as
   * its own and goes back to. Set when the first conversation is started here,
   * and by a person's "Make this the kehikko's own". Viewing another one here
   * does not change it. One of `sessions`, or absent.
   */
  own?: string
}

export interface SessionEntry<K extends CutKind = CutKind> extends DecisionRecord {
  exhausted?: { since: number; reset: number }
  startedBy?: 'person' | 'space'
  folders?: string[]
  /** When this module first recorded it. */
  added: string
  customName?: string
  label: string
  lastActive: string | null
  /**
   * The place this conversation BELONGS to (a `placeKey`): what an agent in it
   * is told its place is (`my_place`). Written when it is started at a place,
   * when a person assigns or attaches it to one, and by "Make this the
   * kehikko's own" — never by merely viewing it somewhere. Absent: not yet
   * assigned.
   */
  home?: string
  /**
   * The token its sessions carry on every Kehikot door (protocol 2.4.0,
   * `PLACE_PARAM`): what a door hands back to find this record. Random, kept
   * with the conversation, carried on when the program continues it under a
   * new id.
   */
  token?: string
  /**
   * How this module learnt of a conversation it did not start: the program's
   * SessionStart hook (`hook`), or the program's list of what is running (`agents`). With no
   * `home`, it is listed as not yet assigned.
   */
  seen?: { via: 'hook' | 'agents'; at: string }
  /**
   * A person's say that this conversation is NOT a Kehikot one — a background
   * job, an agent's own run, something started for the computer and not for a
   * kehikko. Kept like an assignment, so it is never listed or asked about
   * again; assigning it later takes it back.
   */
  ignored?: { at: string }
  /**
   * When a person last took it off the place it belonged to (`detach`): from then on it belongs
   * where a person says, and this module never files it anywhere on its own again
   * (`autoFile` in context.ts). Cleared when a person assigns it.
   */
  detached?: string
  /**
   * Started or woken in the background by this module: its saved options — the
   * name, the plugin folder and the doors file — are this module's, so it is woken with none
   * given (a flag would carry it on as a copy). See "The background" in program.ts.
   */
  background?: true
  /**
   * Since when this module has seen it working, while it still is: cleared when its turn ends,
   * when it stops for the person, and when a person ends it here. Still set at the next start of
   * this module and not running: a restart cut it off mid-turn (see `recover` in live.ts).
   */
  working?: string
  /**
   * When a person had it on screen while it was waiting for them: that question is not news, here or
   * after a restart (`needsYou` in live.ts). Cleared when it is next seen working or finished.
   */
  looked?: string
  /**
   * The state this module last saw it in, and since when (ms). What its Inbox item's `since` is
   * kept from, here and after a restart: the same state said again is the same item, never news
   * (`entered` in live.ts). Replaced when it moves to another state.
   */
  stated?: { state: 'working' | 'needs-you' | 'finished'; since: number }
  /** When this module last woke it after a restart had cut it off; `told` once the person has had it on screen. */
  resumed?: { at: string; told?: boolean }
  /**
   * Its background tasks that were cut off or failed, as its transcript says (cutoff.ts): read up
   * to `through` (ms), so each is said once; `open` until the person moves the conversation on.
   */
  cutOff?: { through: number; open: CutOff<K>[] }
  /**
   * The step of a plan it was started for (`agent.tasks`'s `start`, protocol 2.117.0), as the host wrote it:
   * what `/api/kehikot/place` says beside its place (protocol 2.124.0), a hint the host checks against its
   * own record of the start. Written once, when the task's conversation is first recorded.
   */
  step?: { module: string; epic: string; id: string }
  /**
   * A restart cut it off mid-turn and the person's setting says to carry on: the next time its place
   * is opened it is resumed with this module's one sentence (`RESUME_LINE`), once.
   */
  resumeLine?: true
  /** Seen working or finishing at least once: it has had a turn, so a question from it is a real one, after a restart too (the kit's restart state). */
  turned?: true
  /** It only reads (`agent.tasks`' `start { prepare: true }`, protocol 2.126.0): every start and resume of it is held to reading. Never taken away. */
  prepare?: true
  /**
   * Kehikot started it for a space (`agent.tasks`'s `start`): every start and resume of it is run in the permission mode
   * the person chose for those ("Permission mode for runs that spaces start", `Program.permits`), unless it only reads.
   * Written once, when the task starts; a conversation the person opened never has it.
   */
  task?: true
  /** A person made this run a place's own: it is theirs, and stays (the agent kit's `record/runs`). */
  kept?: true
  /** When this run left its place's list, having ended done and idle (the agent kit's `sweepRuns`). Gone when it works again. */
  cleared?: string
  /**
   * The title the host started it with (`agent.tasks`'s `start { title }`): its label while its program
   * calls it by its first prompt, the brief, after a restart too (`titled` in live.ts). Written once, when it is born.
   */
  title?: string
  /**
   * The folder it was started in (protocol 2.117.0, `agent.tasks`'s `start { folder }`): the space's worktree, by its
   * real path. Every lookup and every resume of it is in this folder (the kit's `serve/folder`); absent, the project's.
   * Written once, when it is born.
   */
  folder?: string
}

export interface Places<K extends CutKind = CutKind> {
  starting?: Starting
  version: 1
  places: Record<string, PlaceEntry>
  sessions: Record<string, SessionEntry<K>>
  /**
   * Entries filed under an older key (epic, parts and kehikko), by a release from before a place was its
   * space's instance (protocol 2.133.0). Kept in the file as they were and never looked up: what they held
   * is the space's entry now (`foldPlaces`). Not written as a field of its own — they go back into `places`.
   */
  filed?: Record<string, PlaceEntry>
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

export const NO_PROJECT =
  'Nothing has said which project this is, so there is nowhere to keep anything. Open a project in the host, '
  + 'or send projectPath.'

interface ModelOptions<K extends CutKind> {
  kinds: readonly K[]
  legacyDecision?: (decision: { at?: unknown; text?: unknown; choices?: unknown }) => unknown
  extraFields?: (entry: {
    exhausted?: { since: number; reset: number }
    startedBy?: unknown
    folders?: unknown
  }) => Pick<SessionEntry, 'exhausted' | 'startedBy' | 'folders'>
  untitled?: boolean
}

/** Decode the version-one project file with the provider's legacy field rules. */
export function recordModel<K extends CutKind>(module: string, options: ModelOptions<K>) {
  const { readPlaceKey, spaceKeyOf } = placeKeys(module)
  const WHERE = `<project>/${KEHIKOT_DIR}/${module.slice('kehikot.'.length)}/${FILE}.json`
  const empty = (): Places<K> => ({ version: 1, places: {}, sessions: {} })

  /**
   * What was read, in the shape this file promises. Anything that is not that
   * shape is left out rather than trusted: the file is in somebody's project
   * and may have been edited by hand, or by a release that wrote more.
   */
  function tidy(raw: unknown): Places<K> {
    const out = empty()
    if (typeof raw !== 'object' || raw === null) return out
    const { places, sessions } = raw as { places?: unknown; sessions?: unknown }
    readPlaceEntries(places, out)
    if (typeof sessions === 'object' && sessions !== null) {
      for (const [id, value] of Object.entries(sessions)) {
        if (!id || id.length > 128 || typeof value !== 'object' || value === null) continue
        const entry = value as {
          exhausted?: { since: number; reset: number }
          startedBy?: unknown
          folders?: unknown
          added?: unknown
          customName?: unknown
          label?: unknown
          lastActive?: unknown
          home?: unknown
          token?: unknown
          seen?: { via?: unknown; at?: unknown }
          ignored?: { at?: unknown }
          detached?: unknown
          background?: unknown
          working?: unknown
          looked?: unknown
          turned?: unknown
          resumeLine?: unknown
          stated?: { state?: unknown; since?: unknown }
          resumed?: { at?: unknown; told?: unknown }
          cutOff?: { through?: unknown; open?: unknown }
          decision?: { at?: unknown; text?: unknown; choices?: unknown }
          step?: unknown
          prepare?: unknown
          task?: unknown
          kept?: unknown
          cleared?: unknown
          title?: unknown
          folder?: unknown
        }
        const via = entry.seen?.via
        const cut = cutOffOf(entry.cutOff)
        const step = stepOf(entry.step)
        const decision = entry.decision && options.legacyDecision ? options.legacyDecision(entry.decision) : entry.decision
        out.sessions[id] = {
          ...options.extraFields?.(entry),
          added: typeof entry.added === 'string' ? entry.added : '',
          ...(typeof entry.customName === 'string' && entry.customName.trim() ? { customName: entry.customName.trim().slice(0, 200) } : {}),
          label: typeof entry.label === 'string' ? entry.label.slice(0, 200) : '',
          lastActive: typeof entry.lastActive === 'string' ? entry.lastActive : null,
          ...(typeof entry.home === 'string' && readPlaceKey(entry.home) ? { home: entry.home } : {}),
          ...(typeof entry.token === 'string' && PLACE_TOKEN.test(entry.token) ? { token: entry.token } : {}),
          ...((via === 'hook' || via === 'agents') && typeof entry.seen?.at === 'string' ? { seen: { via, at: entry.seen.at } } : {}),
          ...(typeof entry.ignored?.at === 'string' ? { ignored: { at: entry.ignored.at } } : {}),
          ...(typeof entry.detached === 'string' ? { detached: entry.detached } : {}),
          ...(entry.background === true ? { background: true as const } : {}),
          ...(typeof entry.working === 'string' ? { working: entry.working } : {}),
          ...(typeof entry.looked === 'string' ? { looked: entry.looked } : {}),
          ...restartOf(entry),
          ...((entry.stated?.state === 'working' || entry.stated?.state === 'needs-you' || entry.stated?.state === 'finished') &&
          typeof entry.stated.since === 'number' && Number.isSafeInteger(entry.stated.since) && entry.stated.since >= 0
            ? { stated: { state: entry.stated.state, since: entry.stated.since } }
            : {}),
          ...(typeof entry.resumed?.at === 'string' ? { resumed: { at: entry.resumed.at, ...(entry.resumed.told === true ? { told: true } : {}) } } : {}),
          ...(cut ? { cutOff: cut } : {}),
          ...readDecisions({ ...entry, decision }),
          ...(step ? { step } : {}),
          ...(entry.prepare === true ? { prepare: true as const } : {}),
          ...(entry.task === true ? { task: true as const } : {}),
          ...(entry.kept === true ? { kept: true as const } : {}),
          ...(typeof entry.cleared === 'string' ? { cleared: entry.cleared } : {}),
          ...(!options.untitled && typeof entry.title === 'string' && entry.title ? { title: entry.title.slice(0, 200) } : {}),
          ...folderOf(entry),
        }
      }
    }
    /* A place is its space's instance (protocol 2.133.0): older entries are found under their space, nothing rewritten (the agent kit's `foldPlaces`). */
    return { version: 1, ...readStarting(raw, readPlaceKey), ...foldPlaces(out, { spaceKeyOf }, (lead, sessions) => ({ ...lead, sessions })) }
  }

  function readPlaceEntries(places: unknown, out: Places<K>) {
    if (typeof places === 'object' && places !== null) {
      for (const [key, value] of Object.entries(places)) {
        const place = readPlaceKey(key)
        if (!place || typeof value !== 'object' || value === null) continue
        const entry = value as { kehikko?: { key?: unknown; id?: unknown; name?: unknown } | null; sessions?: unknown; current?: unknown; own?: unknown }
        const seen = entry.kehikko?.id
        const listed: string[] = Array.isArray(entry.sessions) ? [...new Set(entry.sessions.filter((one): one is string => typeof one === 'string' && one.length > 0 && one.length <= 128))] : []
        out.places[key] = {
          epic: place.epic,
          parts: place.parts,
          /* Which kehikko is read off the KEY. Of what is beside it only the name is taken, and the id as a note. */
          /* A space's key names no kehikko (protocol 2.133.0): the kehikko it was last on is what is beside it. */
          kehikko: beside(place.kehikko ?? besideOf(entry.kehikko), typeof entry.kehikko?.name === 'string' ? entry.kehikko.name : '', typeof seen === 'number' ? seen : undefined),
          sessions: listed,
          ...(typeof entry.current === 'string' && listed.includes(entry.current) ? { current: entry.current } : {}),
          ...(typeof entry.own === 'string' && listed.includes(entry.own) ? { own: entry.own } : {}),
        }
      }
    }
  }

  /** A cut-off mark as read back, or null for anything that is not one. At most eight tasks are kept open. */
  function cutOffOf(raw: { through?: unknown; open?: unknown } | undefined): { through: number; open: CutOff<K>[] } | null {
    if (!raw || typeof raw.through !== 'number' || !Number.isFinite(raw.through)) return null
    const open = Array.isArray(raw.open)
      ? raw.open.flatMap((one: unknown): CutOff<K>[] => {
          const said = one as Partial<CutOff<K>> | null
          if (!said || typeof said.at !== 'number' || typeof said.summary !== 'string') return []
          const kind = options.kinds.find(one => one === said.kind)
          if (!kind) return []
          return [{ at: said.at, kind, summary: said.summary.slice(0, 200), tasks: typeof said.tasks === 'number' && said.tasks > 0 ? Math.min(99, Math.trunc(said.tasks)) : 1 }]
        })
      : []
    return { through: raw.through, open: open.slice(-8) }
  }

  return { empty, tidy, WHERE }
}

/** The kehikko written beside a space's key, as a place holds one: by key, else by row number; none when neither reads. */
export function besideOf(said: { key?: unknown; id?: unknown } | null | undefined): Place['kehikko'] {
  if (!said) return null
  if (isKehikkoKey(said.key)) return { key: said.key }
  return typeof said.id === 'number' && Number.isSafeInteger(said.id) ? { id: said.id } : null
}

/** A kept step as read back (`taskStepSchema`'s shape), or null for anything that is not one. */
function stepOf(raw: unknown): { module: string; epic: string; id: string } | null {
  const read = taskStepSchema.safeParse(raw)
  return read.success ? { module: read.data.module, epic: read.data.epic, id: read.data.id } : null
}
