interface Elsewhere {
  kind: 'interactive' | 'background' | 'other'
  called: string
  cwd: string
  pid: number | null
  since: number | null
  name: string
}
import { ago } from './conversations.js'
import { contextSpace, kehikkoOf, type Place, type SpaceStep } from './place.js'

/**
 * A place as the page of an agent module holds it, what the views it keeps mounted are, and a notice as the
 * line a panel draws: the same in every agent module. What is the module's is passed in: its place key
 * (bound to its id), and how a place is said in words. Pure: what is passed in is all it reads.
 */

/** A place as the page holds it: the project's folder with the key inside it. */
export interface Standing extends Place {
  /** Where the project's folder is now. After a rename, the same project (`projectId`) at a new path. */
  projectPath: string
  /**
   * The project's permanent id (protocol 2.1.0, `context.projectId`), absent from an older host.
   * What a place, a view and what is remembered are filed under (`projectOf`), so a folder renamed
   * while a session runs is the same project and not a switch to another.
   */
  projectId?: string
  kehikkoName: string
  /** What a person calls each picked part, by id. For a notice's words; never compared. */
  partNames: Record<string, string>
  /** The space the host stands in, root first (`[]` the root): what the place is filed under, and its words. */
  space: SpaceStep[]
  /** The host's row number for the kehikko today: a note beside a key, and all there is without one. */
  kehikkoId: number | null
  key: string
}

/**
 * What the host said, as a place — or null when there is nothing to open:
 * the page has not been greeted, nothing is framing it, or no project is
 * open. A session with no project is a session in no folder, which nobody
 * asked for; a plain terminal falls back to a home shell there, and this does not.
 *
 * The kehikko is named by its `key` whenever the host sends one (protocol
 * 1.1.0), because the key is the same after the project is removed and added
 * again and on another machine, and the `id` is a row number that is not. A
 * host that sends no key is an older one, and the place falls back to the id.
 */
export function standing(
  host: {
    where: 'listening' | 'unhosted' | 'hosted'
    projectPath: string | null
    epic: string | null
    parts: readonly { id: string; picked: boolean; heading?: string }[]
    kehikko: { id: number; name: string; key?: string } | null
    projectId?: string | null
    /** `context.space`: the space the host stands in. */
    space?: { path: readonly SpaceStep[] } | null
    /** `context.instance` (protocol 2.133.0): the instance the host says this is, by its space. */
    instance?: { space?: readonly string[] } | null
    /** `context.scope`: at `project` the place is the root space, the project itself. */
    scope?: string | null
  },
  placeKey: (place: Place) => string,
): Standing | null {
  if (host.where !== 'hosted' || !host.projectPath) return null
  /* Filed under the space it stands in, at any depth (the kit's `contextSpace`): never the kehikko, and picks make no other place. */
  const ids = contextSpace(host)
  const named = host.space?.path ?? []
  const root = ids.length === 0
  const place: Place = {
    /* The epic and parts a host that reads them is told; none at the root, the project itself. */
    epic: root ? null : host.epic,
    parts: root ? [] : host.parts.filter((part) => part.picked).map((part) => part.id).sort(),
    kehikko: kehikkoOf(host.kehikko),
    space: ids.map((id, at) => (named[at]?.id === id && named[at]?.name ? { id, name: named[at]!.name! } : { id })),
  }
  return {
    ...place,
    projectPath: host.projectPath,
    ...(host.projectId ? { projectId: host.projectId } : {}),
    kehikkoName: host.kehikko?.name ?? '',
    partNames: Object.fromEntries(host.parts.filter((part) => part.picked && part.heading).map((part) => [part.id, part.heading!])),
    space: place.space as SpaceStep[],
    kehikkoId: host.kehikko?.id ?? null,
    key: placeKey(place),
  }
}

/** How many terminal views the page keeps mounted. A view let go is only a viewer: its session runs on. */
export const MOST_VIEWS = 8

export interface View {
  /** This page's own number for it; a fresh one makes a fresh emulator and a fresh socket. */
  n: number
  at: Standing
  /** The session it is on. Null until the server has said which id a new one got. */
  session: string | null
  shownAt: number
  /**
   * Whether there is anything in it to keep: the program has a record of the
   * session, or somebody has typed into it. A view that is neither is let go
   * when the canvas moves on, and the server ends what was behind it.
   */
  kept: boolean
  /** A person, told the session is open in another process, chose to open a copy of it here anyway. */
  copy?: boolean
  /**
   * Opened as a new conversation this module started for its place: filed there by itself, as the
   * place's own when it has none, once its person speaks to it — nobody types the command for it.
   */
  started?: true
  /** A person asked for this new conversation ("New conversation"): the place does not switch it for its own. */
  chosen?: true
}

/** A notice of a session that needs its person or is finished, as far as its line reads it. */
export interface PlaceNotice {
  state: 'needs-you' | 'finished'
  label: string
  epic: string | null
  /** The picked parts by what a person calls them, falling back to their ids. */
  parts: string[]
  kehikko: string
  /** The picked parts' ids, as the place holds them (a press goes by id, never by name). */
  partIds?: string[]
  /** The space the place is, as the host said it (root first), for the notice's words. */
  space?: SpaceStep[]
  /** What it needs, when its turn ended needing the person (protocol 2.55.0). */
  asks?: string
  /** The kehikko's key, when the place is held by one. */
  kehikkoKey?: string | null
}

/**
 * A notice as the line a panel draws and the level it draws it at, in the
 * protocol's own format. Null when it cannot be filed: the format files
 * every line under an epic, and a session in a place with no epic, noticed
 * while the canvas is on none, has nothing true to be filed under.
 *
 * It says which of the two it is first, then which session, then where —
 * and nothing about who is speaking: the panel says that itself. Where is
 * the module's `placeWords`, the place in a person's words.
 */
export function noticeLine(
  placeWords: (at: Pick<PlaceNotice, 'epic' | 'parts' | 'kehikko' | 'space'>) => string,
  notice: Pick<PlaceNotice, 'state' | 'label' | 'epic' | 'parts' | 'kehikko' | 'partIds' | 'kehikkoKey' | 'asks' | 'space'>,
  canvasEpic: string | null,
): { epic: string; message: string; level: 'attention' | 'done'; place?: { epic: string; parts?: string[]; kehikko?: string } } | null {
  const epic = notice.epic ?? canvasEpic
  if (!epic) return null
  const what = notice.state === 'finished' ? 'Finished' : 'Waiting for you'
  const which = notice.label ? `“${notice.label}”` : 'a session with no prompt yet'
  const where = placeWords(notice)
  return {
    epic,
    /* What it needs, when its turn ended needing the person (protocol 2.55.0), before which session. */
    message: notice.asks ? `${notice.asks} (${which})${where ? ` — ${where}` : ''}` : `${what}: ${which}${where ? ` — ${where}` : ''}`,
    level: notice.state === 'finished' && !notice.asks ? 'done' : 'attention',
    /* Where a press on this line goes (protocol 1.4.0): the session's own epic, the parts' ids and the
       kehikko's key. Only for a session that has an epic of its own; more parts than a place may hold
       are left out, so that a press goes to the epic rather than to a cut-down selection. */
    ...(notice.epic
      ? {
          place: {
            epic: notice.epic,
            ...(notice.partIds?.length && notice.partIds.length <= 16 ? { parts: notice.partIds } : {}),
            ...(notice.kehikkoKey ? { kehikko: notice.kehikkoKey } : {}),
          },
        }
      : {}),
  }
}

/** How a session was opened, as far as its words read it: with which other process, if any, and what it was not given. */
export interface OpenedHow<E> {
  background?: E
  copyOf?: E
  unchecked?: 'too-old' | 'failed'
  leftOut?: string[]
}

/**
 * The word beside a session opened in a way a person should know, and what it means; null when it was opened plainly.
 * What is the module's is passed in: where another process has it, in words (`where`), what opening a copy means
 * (`copyMeans`) and the word for folders left out (`leftOut`).
 */
export function standingWords<E>(
  how: OpenedHow<E> | undefined,
  program: string,
  now: number,
  words: { where: (there: E, now: number) => string; copyMeans: string; leftOut: string },
): { word: string; means: string } | null {
  if (how?.background) {
    return { word: 'background', means: `Attached to ${words.where(how.background, now)}: no second process was started, and Remote Control is where it was. Closing this view leaves the session running.` }
  }
  if (how?.copyOf) {
    return { word: 'also open', means: `Opened here while another ${program} process has it (${words.where(how.copyOf, now)}). ${words.copyMeans}` }
  }
  if (how?.unchecked) {
    return {
      word: 'unchecked',
      means:
        how.unchecked === 'too-old'
          ? `Resumed without checking whether it is already open somewhere else: this ${program} cannot be asked. Update it to have that checked.`
          : `Resumed without checking whether it is already open somewhere else: which process holds it could not be asked.`,
    }
  }
  if (how?.leftOut?.length) return { word: words.leftOut, means: `Not given to this session: ${how.leftOut.join(' ')}` }
  return null
}

/**
 * The views to point at the project's new folder: those of the same project (by id) still holding
 * the old path. Only the path changes — the view, its socket and its session are kept.
 */
export function relinked(views: readonly View[], at: Pick<Standing, 'projectPath' | 'projectId'> | null): View[] | null {
  if (!at?.projectId) return null
  if (!views.some((one) => one.at.projectId === at.projectId && one.at.projectPath !== at.projectPath)) return null
  return views.map((one) => (one.at.projectId === at.projectId && one.at.projectPath !== at.projectPath ? { ...one, at: { ...one.at, projectPath: at.projectPath } } : one))
}

/**
 * How long a place has to be stood on before a NEW session is started for it.
 * Picking three parts is three places on the way to the fourth, and only the
 * last is wanted. Reopening a session that exists does not wait.
 */
export const SETTLE_MS = 600

/** The views to let go of, least recently shown first, never the one on screen. */
export function surplus(views: readonly View[], shown: number | null, most = MOST_VIEWS): View[] {
  const others = views.filter((view) => view.n !== shown).sort((a, b) => a.shownAt - b.shownAt)
  return others.slice(0, Math.max(0, views.length - most))
}

/** What a session is called where there is room for a few words, short enough to cost nothing. */
export function brief(label: string, most = 28): string {
  const text = label || 'New session'
  return text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text
}


function heldWhere(program: string, there: Elsewhere | null): string {
  const process = there?.pid ? ` (process ${there.pid})` : ''
  if (there?.kind === 'interactive') return `in a terminal or an editor${process}`
  return `in another ${program} process${process}`
}

/** The quiet line after "Leave it": where the conversation is, and that nothing was started here. */
export function leftSaid(program: string, label: string, there: Elsewhere | null): string {
  const which = label ? `“${label}”` : 'This conversation'
  return `${which} is open ${heldWhere(program, there)}. Nothing was started here.`
}

/** The two plain actions beside that line. */
export const COPY_HERE = 'Open a copy'
export const NEW_HERE = 'Start a new conversation'

export function elsewhereWords(kindWords: (there: Elsewhere) => string, explanation: string) {
  function whereWords(there: Elsewhere, now: number): string {
    return [kindWords(there), there.pid ? `process ${there.pid}` : '', there.cwd ? `in ${there.cwd}` : '', there.since ? `started ${ago(there.since, now)}` : ''].filter(Boolean).join(', ')
  }

  /**
   * The question, when a session cannot be shown because another process has
   * it open: what is true, and that nothing has been done about it.
   */
  function elsewhereSaid(program: string, label: string, there: Elsewhere | null, now: number): string {
    const which = label ? `“${label}”` : 'This conversation'
    const where = there ? `: ${whereWords(there, now)}` : ''
    return `${which} is already open in another ${program} process on this computer${where}. ${explanation}`
  }
  return { whereWords, elsewhereSaid }
}

export const LEAVE = { word: 'Leave it', means: 'Nothing is started here, and the other process is not touched.' }
export const LEFT_OUT = 'folders left out'

type NoticePlace = Pick<PlaceNotice, 'epic' | 'parts' | 'kehikko'> & { space?: readonly SpaceStep[] }

/** Keep the module's place key and space spelling together for notices and navigation. */
export function placeRules(projectKey: (project: { projectPath: string; projectId?: string | null }) => { key: string } | null, key: Parameters<typeof standing>[1], spaceName: (place: Omit<NoticePlace, 'kehikko'>) => string) {
  /**
   * What a project is known by on this page: its permanent id when the host sent one, else its folder
   * (`projectKey` in the protocol). The same across a rename of the folder.
   */
  const projectOf = (at: { projectPath: string; projectId?: string | null }): string => projectKey(at)?.key ?? at.projectPath

  /** One string for a place across projects: what a view is filed under. The same across a rename of the project's folder. */
  const placeId = (at: { projectPath: string; projectId?: string | null; key: string }): string => `${projectOf(at)}\n${at.key}`

  const placeWords = (at: NoticePlace) => {
    const space = at.space?.length || at.epic ? spaceName({ epic: at.epic, parts: at.parts, space: at.space }) : ''
    return [space, at.kehikko].filter(Boolean).join(' · ')
  }
  return {
    standing: (host: Parameters<typeof standing>[0]) => standing(host, key),
    projectOf, placeId, placeWords,
    noticeLine: (notice: Parameters<typeof noticeLine>[1], canvasEpic: string | null) => noticeLine(placeWords, notice, canvasEpic),
  }
}

/** How a process holding the conversation is identified. */
export function processKind(interactive: string) {
  return (there: Pick<Elsewhere, 'kind' | 'called'>): string => {
    if (there.kind === 'background') return 'a background session'
    if (there.kind === 'interactive') return interactive
    return there.called ? `a “${there.called}” session` : 'a session of another kind'
  }
}

export function unlockedCopy(program: string) {
  return {
    word: 'Open it here anyway',
    means: `${program} keeps no lock on a conversation, so it opens here too, in a second process beside the other one. Use one of the two at a time.`,
  }
}
