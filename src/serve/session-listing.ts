import { attachedIds } from '../record/belong.js'
import { isCleared, isDetached, listedAt, type sessionRecords } from '../record/sessions.js'
import type { CutKind, Places, Result, SessionEntry } from '../record/model.js'
import { elsewhereOf, type Elsewhere } from '../run/project.js'
import type { PlaceKeys } from '../page/place.js'
import { hasDecisionAt } from '../record/attachment.js'
import { isRun } from '../record/runs.js'
import type { Waiting } from './needs-you.js'

type State = keyof typeof DOING
type Active = Parameters<typeof elsewhereOf>[0] & { session: string }
type Running = { known: true; active: Active[] } | { known: false; why: 'too-old' | 'failed' }
export interface SessionRun {
  id: string
  settled: string | null
  key: string | null
  projectPath: string
  projectId: string | null
  label: string
  startedAt: number
  state: State | null
  stateSince: number
  joined: Active | null
  copyOf: Active | null
  waiting?: Waiting | null
}
export interface Transcript {
  id: string
  label: string
  title?: string
  lastActive: number
  next?: string[]
  firstPrompt?: string
  lastPrompt?: string
  prs?: { number: number; url: string }[]
}
export interface MeterReading {
  tokens: number | null
  window: number
  windowSure: boolean
  percent: number | null
  compactAt: number
  soon: boolean
  model: unknown
  cost: { usd: number; live: boolean } | null
  compacted: { times: number; last: { at: number | null } } | null
  afterCompact: boolean
  split: unknown
  at: number | null
}
export interface Source<D> {
  name: string
  sessions(root: string, ids: string[]): Promise<D[]>
  find(): Found | Promise<Found>
  supports(file: string): Promise<{ ok: boolean; missing: string | null }>
  install(): { line: string; lands: string }
}
interface Found { file: string | null; looked: string[]; usual: string[] }
export interface Registry<R, C> {
  sessions(): R[]
  know(root: string): void
  claim(run: R, root: string, id: string | null): void
  settle(run: R): Promise<unknown>
  running(file?: string): Promise<Running>
  others(running: Running, id: string): { background: Active | null; open: Active | null }
  sighted(root: string, id: string, via: 'agents', name: string): void
  contextOf(root: string, id: string): Promise<C | null>
}
type Records<K extends CutKind> = Pick<ReturnType<typeof sessionRecords<K>>, 'follow' | 'homeOf' | 'ownOf' | 'recordedIds' | 'sessionsAt'> & {
  readPlaces(root: string): Result<Places<K>>
  projectRoot(path: string | null): Result<string>
}

/** One session, as a row in a list. */
export interface Row<Context> {
  origin?: string
  id: string
  customName?: string
  /** What it is called: its name, else the program's title for it, else its first prompt. `''` when it has none yet. */
  label: string
  /** The first line of its first prompt, when that is not already the label. */
  firstPrompt?: string
  /** The last thing its person said. */
  lastPrompt?: string
  /** The pull requests it opened or pushed to, newest last. */
  prs?: { number: number; url: string }[]
  /** Milliseconds, or null when nothing is known. */
  lastActive: number | null
  /** Whether this module is running it now. */
  running: boolean
  /**
   * What its program last said it is doing, and since when — for one that is
   * running and has said. Absent otherwise: a copy too old to say, a session
   * nobody has spoken to yet, one that is not running.
   */
  state?: State
  since?: number
  /**
   * Set when the record lists it for this place and the program has nothing
   * by that id on this computer: it ran on another one, or its transcript has
   * been cleaned away here. It cannot be opened, and is shown so that the
   * list agrees with the file.
   */
  missing?: true
  /** A run Kehikot started for the space: listed while it is not done, and never what the place opens. */
  task?: true
  /** Whether a recorded conversation here is waiting on a decision. No question content is included. */
  attention?: true
  /**
   * Set when the program is running it in a process this module did not
   * start, as the program itself said a moment ago (the provider’s process check):
   * `background` is a session with no terminal, and opening it here attaches
   * to it — no second process; anything else is open in a terminal or an
   * editor, cannot be attached to, and opening it here asks first. Absent
   * when nothing else has it, and when the program cannot be asked.
   */
  elsewhere?: Elsewhere
  /**
   * For one this module is running: `background` when what runs here is a
   * view of a background session, `copy` when a person opened it here beside
   * another process that has it too. Absent for a session that is only here.
   */
  as?: 'background' | 'copy'
  /**
   * How full its context window is, its model, cost and compactions, as its transcript and — for
   * one started here — its own status line say (meter.ts). Only on the place's own rows; absent
   * when nothing is known.
   */
  context?: Context
  /**
   * Among the project's others: the places of the SAME TOP-LEVEL SPACE that already
   * hold this session — under other sub-spaces, or on another kehikko — in words.
   * Those are the ones most likely to be wanted, and they are listed first.
   */
  near?: string[]
  /**
   * Among the project's others: it belongs to no place (never assigned, or taken off one with
   * "Disconnect this conversation") and was not said to be no Kehikot conversation. The chooser never
   * lists these: typing the command in one connects it.
   */
  unplaced?: true
}

export interface Listing<Context> {
  ok: true
  program: {
    name: string
    /** The binary, or null when it was not found. `foundAt` is the same with the home folder as `~`. */
    found: string | null
    foundAt: string | null
    looked: string[]
    /** The same, short enough for one sentence: PATH as one word, then the usual places. */
    where: string
    /** What an installed copy lacks, when it is too old to use. Null otherwise. */
    lacks: string | null
    install: { line: string; lands: string }
    /**
     * Whether the program could be asked what is running elsewhere: `yes`, or
     * why not. `too-old` is a copy whose leases cannot be read;
     * its rows never say `elsewhere`, which is then not the same as nothing
     * running elsewhere.
     */
    asked: 'yes' | 'too-old' | 'failed'
  }
  /** The sessions of this place, in the order they were added. */
  sessions: Row<Context>[]
  /** The one last open here, which opens directly. Null, or absent, when the place has none. */
  current?: string | null
  /** This place's OWN conversation: the one its frame names as its own. Null when it has none. */
  attached?: string[]
  own?: string | null
  /** Where each listed conversation belongs, by id, when it belongs to another place: that place in a few words. */
  homes?: Record<string, string>
  /** Whether sessions started outside Kehikot are reported here (the SessionStart hook is installed). */
  hook?: boolean
  /**
   * The project's other sessions: they belong to no place, or to another.
   * The ones another place of this space holds first (`near`), then the rest,
   * each by when it was last active.
   */
  others: Row<Context>[]
  /**
   * Everything running, in any project. Said, and not counted against
   * anything: there is no number of sessions at which an open is refused.
   */
  running: { id: string; label: string; projectPath: string; place: string | null; here: boolean; startedAt: number; state?: State; since?: number }[]
}

/**
 * The run that is running conversation `id` now: the one whose process is on it. A run is on the
 * conversation it last settled on — after `/clear` or `/resume` in it, the new one — so the
 * conversation it was opened under, and has left, is not running in it any more.
 */
export function runOf<Run extends SessionRun>(live: readonly Run[], id: string): Run | undefined {
  return live.find((one) => (one.settled ?? one.id) === id)
}

/** A state in words an agent reads without the key to `needs-you`. */
export const DOING = { working: 'working on a turn', 'needs-you': 'waiting for its person', finished: 'its turn is over; at its prompt' } as const

/** Bind the page and the read-only agent view to the same project and session registry. */
export function sessionListing<Run extends SessionRun, Recorded extends Transcript, Context extends MeterReading,
  Runs extends Registry<Run, Context>, Program extends Source<Recorded>, K extends CutKind = CutKind>(
  liveModule: { theRuns(): Runs; sameProject(run: Run, root: string, id?: string | null): boolean },
  provider: { headOf(id: string, known: Map<string, Recorded>, holding: Set<string>): string; home(): string },
  record: Records<K>, keys: PlaceKeys, FOLDERED: Program,
  placeSpace: (entry: Places['places'][string]) => string,
  meter: { contextWords(c: Context): { line: string }; costSaid(usd: number): string; percentOf(n: number, window: number): number },
  policy: {
    windowField: string
    keyNow?: (run: Run) => string | null
    visible?: (run: Run) => boolean
    prime?: (root: string) => Promise<void>
    resolveRoot?: (path: string) => Promise<Result<string>>
    learn?: (runs: Runs, one: Recorded) => void
    followLabel?: (one: Recorded | undefined, kept?: SessionEntry) => string | undefined
    title: (runs: Runs, id: string, one: Recorded | undefined, kept?: SessionEntry) => string | undefined
    origin?: (entry: SessionEntry) => string
    hook?: () => Promise<boolean>
  },
) {
  const { theRuns, sameProject } = liveModule
  const { headOf, home } = provider
  const { follow, homeOf, ownOf, projectRoot, readPlaces, recordedIds, sessionsAt } = record
  const { readPlaceKey, spaceKeyOf } = keys
  const { contextWords, costSaid, percentOf } = meter
  const keyNow = policy.keyNow ?? ((run: Run) => run.key)

  function contextSaid(context: Context) {
    return {
      said: `${contextWords(context).line}${context.soon ? ' — compacts soon' : ''}`,
      tokens: context.tokens,
      window: context.window,
      [policy.windowField]: context.windowSure,
      percent: context.percent,
      compactsAtAbout: context.compactAt,
      compactsAtPercent: percentOf(context.compactAt, context.window),
      compactsSoon: context.soon,
      ...(context.afterCompact ? { afterCompact: true } : {}),
      model: context.model,
      ...(context.cost ? { cost: { usd: Number(context.cost.usd.toFixed(4)), said: costSaid(context.cost.usd), live: context.cost.live } } : {}),
      ...(context.compacted ? { compacted: { times: context.compacted.times, last: { ...context.compacted.last, at: context.compacted.last.at === null ? null : new Date(context.compacted.last.at).toISOString() } } } : {}),
      ...(context.split ? { lastRequest: context.split } : {}),
      at: context.at === null ? null : new Date(context.at).toISOString(),
    }
  }

  /** A running session's state, as the fields a row carries: nothing when nothing is known. */
  const stated = (run: Run | undefined): { state?: State; since?: number } => (run?.state ? { state: run.state, since: run.stateSince } : {})

  /**
   * Where a session is running besides here, as a row says it.
   *
   * For one this module runs, what the run itself knows: the background
   * session it is a view of, or the process it was opened as a copy beside.
   * For one it does not, what the program said just now.
   */
  function besides(id: string, run: Run | undefined, running: Running, runs: Runs): { elsewhere?: Elsewhere; as?: 'background' | 'copy' } {
    if (run) {
      if (run.joined) return { elsewhere: elsewhereOf(run.joined), as: 'background' }
      if (run.copyOf) return { elsewhere: elsewhereOf(run.copyOf), as: 'copy' }
      return {}
    }
    const { background, open } = runs.others(running, id)
    const there = background ?? open
    return there ? { elsewhere: elsewhereOf(there) } : {}
  }

  /** A recorded place in a few words: its space ("space Auth › Login"), and what its kehikko is called. */
  function placeSaid(entry: Places['places'][string]): string {
    return [placeSpace(entry), entry.kehikko?.name || ''].filter(Boolean).join(' · ')
  }

  /**
   * The project's sessions that are not this place's, most likely wanted first:
   * the ones another place of the SAME TOP-LEVEL SPACE holds — other sub-spaces, another
   * kehikko — and then the rest, each group by when it was last active (which
   * is the order `held` arrives in).
   *
   * A place with no space has no "same space": nothing is near it.
   */
  function ordered(held: readonly Recorded[], here: readonly string[], key: string, places: Places<K>): { one: Recorded; near: string[] }[] {
    const epic = readPlaceKey(key)?.epic ?? null
    const shown = new Set(here)
    /* The places that list each conversation come from the record's index (`listedAt`), never a scan of every place for every conversation. */
    const all = held
      .filter((one) => !shown.has(one.id))
      .map((one) => ({
        one,
        near: epic === null ? [] : listedAt(places, one.id).flatMap((other) => (other !== key && places.places[other]!.epic === epic ? [placeSaid(places.places[other]!)] : [])),
      }))
    return [...all.filter((each) => each.near.length), ...all.filter((each) => !each.near.length)]
  }

  /**
   * What the page draws a place from.
   *
   * A place's sessions are the ones the record lists for it, plus any that is
   * running for it and does not exist yet — a new session nobody has spoken to
   * is in memory only (see `record.ts`), and a page that reloads has to find it
   * rather than start a second one beside it.
   */
  async function listingData(projectPath: string, key: string, runs: Runs, program: Program, projectId: string | null) {
    const root = policy.resolveRoot ? await policy.resolveRoot(projectPath) : projectRoot(projectPath)
    if (!root.ok) return root
    /* A key an older page spelled (epic, parts and kehikko) is its space's: asked for under the one spelling. */
    const filed = spaceKeyOf(key)
    if (!filed) return { ok: false as const, error: 'That is not a place.' }
    key = filed
    if (policy.prime) await policy.prime(root.value)
    const recorded = readPlaces(root.value)
    if (!recorded.ok) return recorded
    /* The page framed in this project: the background sessions of all its places are listed from now on, viewed or not. */
    runs.know(root.value)

    const found = await program.find()
    const able = found.file ? await program.supports(found.file) : { ok: true, missing: null, tells: false, lists: false }
    const sessions = runs.sessions()
    const live = policy.visible ? sessions.filter(policy.visible) : sessions
    /* A session started before this project's folder was renamed is still this project's: it is
       followed to the new folder (`claim`), never matched by the path string alone. */
    for (const run of live) runs.claim(run, root.value, projectId)
    const ours = (run: Run) => sameProject(run, root.value, projectId)
    /* A running session that had not been recorded, or named, the last time the
       program spoke may have been since: somebody is about to read the list. */
    await Promise.all(live.filter((run) => !run.settled || !run.label).map((run) => runs.settle(run).catch(() => {})))
    /* With the ids the record names, which may be under the folder's old name (a renamed project). */
    const all = await program.sessions(root.value, recordedIds(recorded.value))
    if (policy.learn) for (const one of all) policy.learn(runs, one)
    const known = new Map(all.map((one) => [one.id, one]))
    /* Asked now, for this list, and kept nowhere: what is running elsewhere a
       moment from now is asked again when a session is opened (live.ts). */
    const running: Running = found.file && able.ok ? await runs.running(found.file) : { known: false, why: 'failed' }

    /* A conversation the program carried on under a new id is listed under the new one: the old id
       is a step behind it, and opening it would start another copy of an old point in it. The
       record is brought along, so that the next open — here or anywhere — goes straight there. */
    const holding = new Set<string>([...(running.known ? running.active.map((one) => one.session) : []), ...runs.sessions().flatMap((run) => (run.settled ? [run.settled] : []))])
    let read = recorded
    for (const id of sessionsAt(recorded.value, key)) {
      // The Inbox still addresses this decision by its original session id.
      if (hasDecisionAt(read.value, key, id)) continue
      const head = headOf(id, known, holding)
      if (head === id) continue
      const moved = follow(root.value, id, head, { label: policy.followLabel ? policy.followLabel(known.get(head), recorded.value.sessions[id]) : known.get(head)?.label, lastActive: known.get(head)?.lastActive })
      if (!moved.ok) continue
      const again = readPlaces(root.value)
      if (!again.ok) return again
      read = again
    }
    /* What has been carried on elsewhere is not offered beside where it went. */
    const held = all.filter((one) => !(one.next ?? []).some((next) => known.has(next)))

    /* A session running in this folder that nothing here started and no place holds is a fact
       about this project too: listed as not yet assigned, never guessed into a place. */
    if (running.known) {
      for (const one of running.active) {
        if (one.cwd !== root.value || live.some((run) => run.id === one.session || run.settled === one.session)) continue
        if (!homeOf(read.value, one.session)) runs.sighted(root.value, one.session, 'agents', one.name)
      }
      const again = readPlaces(root.value)
      if (again.ok) read = again
    }

    return { ok: true as const, root, key, read, found, able, live, ours, running, held, known, runs, program }
  }

  type ListingData = Extract<Awaited<ReturnType<typeof listingData>>, { ok: true }>

  function listingRow({ live, read, known, runs, running }: ListingData) {
    return (id: string): Row<Context> => {
      const run = runOf(live, id)
      const kept = Object.hasOwn(read.value.sessions, id) ? read.value.sessions[id] : undefined
      const keptAt = kept?.lastActive ? Date.parse(kept.lastActive) : NaN
      const said = known.get(id)
      const label = kept?.customName || policy.title(runs, id, said, kept) || run?.label || kept?.label || ''
      return {
        id,
        label,
        ...(kept?.customName ? { customName: kept.customName } : {}),
        ...(said?.firstPrompt && said.firstPrompt !== label ? { firstPrompt: said.firstPrompt } : {}),
        ...(said?.lastPrompt && said.lastPrompt !== label ? { lastPrompt: said.lastPrompt } : {}),
        ...(said?.prs?.length ? { prs: said.prs } : {}),
        lastActive: known.get(id)?.lastActive ?? (Number.isFinite(keptAt) ? keptAt : (run?.startedAt ?? null)),
        running: Boolean(run),
        ...stated(run),
        /* Neither the program's nor running: all there is of it here is the row in the record. */
        ...(known.has(id) || run ? {} : { missing: true as const }),
        /* A run Kehikot started for the space: never what the place opens, and gone from it once done (the agent kit's `record/runs`). */
        ...(kept?.task && !kept.kept ? { task: true as const } : {}),
        ...besides(id, run, running, runs),
      }
    }
  }

  /** The project's permanent id (`context.projectId`), when the page has one: what a run is matched by. */
  async function listing(
    projectPath: string,
    key: string,
    runs: Runs = theRuns(),
    program: Program = FOLDERED,
    projectId: string | null = null,
  ): Promise<Listing<Context> | { ok: false; error: string }> {
    const data = await listingData(projectPath, key, runs, program, projectId)
    if (!data.ok) return data
    return renderListing(data)
  }

  async function renderListing(data: ListingData): Promise<Listing<Context>> {
    const { root, key, read, found, able, live, ours, running, held, runs, program } = data
    const row = listingRow(data)
    const here = sessionsAt(read.value, key)
    for (const run of live) {
      const id = run.settled ?? run.id
      /* One a person disconnected is not put back by its run still going. */
      if (ours(run) && keyNow(run) === key && !here.includes(id) && !isDetached(read.value, id) && !isCleared(read.value, id)) here.push(id)
    }

    const included = new Set(here)
    for (const id of Object.keys(read.value.sessions)) {
      if (!included.has(id) && hasDecisionAt(read.value, key, id)) here.push(id)
    }
    const attached = attachedIds(read.value, key)
    const install = program.install()
    return {
      ok: true,
      program: {
        name: program.name,
        found: found.file,
        foundAt: found.file ? tidy(found.file) : null,
        looked: found.looked,
        where: lookedIn(found.usual),
        lacks: able.ok ? null : able.missing,
        install: { line: install.line, lands: install.lands },
        asked: running.known ? 'yes' : running.why,
      },
      sessions: await Promise.all(
        here.map(async (id) => {
          const one = row(id)
          const entry = read.value.sessions[id]
          if (hasDecisionAt(read.value, key, id)) one.attention = true
          if (policy.origin && Object.hasOwn(read.value.sessions, id) && entry) one.origin = policy.origin(entry)
          const context = one.missing ? null : await runs.contextOf(root.value, id).catch(() => null)
          return context ? { ...one, context } : one
        }),
      ),
      current: (() => {
        const entry = Object.hasOwn(read.value.places, key) ? read.value.places[key] : undefined
        return entry?.current && here.includes(entry.current) ? entry.current : null
      })(),
      attached,
      own: (() => {
        // During a conflict the recorded owner is only a clue for the chooser.
        // Routing still requires ownOf, and restore considers all attachments.
        if (attached.length > 1) {
          const saved = read.value.places[key]?.own
          return saved && attached.includes(saved) ? saved : null
        }
        const own = ownOf(read.value, key)
        return own && here.includes(own) && !isRun(read.value, own) ? own : null
      })(),
      homes: Object.fromEntries(
        here.flatMap((id) => {
          const home = homeOf(read.value, id)
          return home && home !== key && Object.hasOwn(read.value.places, home) ? [[id, placeSaid(read.value.places[home]!)]] : []
        }),
      ),
      hook: policy.hook ? await policy.hook() : false,
      others: ordered(held, here, key, read.value).map(({ one, near }) => ({
        ...row(one.id),
        ...(near.length ? { near } : {}),
        ...(!homeOf(read.value, one.id) && !(Object.hasOwn(read.value.sessions, one.id) && read.value.sessions[one.id]!.ignored) ? { unplaced: true as const } : {}),
      })),
      running: live.map((run) => ({
        id: run.settled ?? run.id,
        label: run.label,
        projectPath: run.projectPath,
        place: keyNow(run),
        here: ours(run) && keyNow(run) === key && !isDetached(read.value, run.settled ?? run.id),
        startedAt: run.startedAt,
        ...stated(run),
      })),
    }
  }

  /** Where the program was looked for, in few enough words for one sentence. The whole list is `looked`. */
  function lookedIn(usual: readonly string[], at = home()): string {
    return ['PATH', ...usual.slice(0, 3).map((dir) => tidy(dir, at))].join(', ')
  }

  /** A path with the home folder written as `~`, as a person would say it. */
  function tidy(path: string, at = home()): string {
    return at && path.startsWith(`${at}/`) ? `~${path.slice(at.length)}` : path
  }

  async function sessionSnapshot(project: string | null, epic: string | null) {
    const root = projectRoot(project)
    if (!root.ok) throw new Error(root.error)
    const read = readPlaces(root.value)
    if (!read.ok) throw new Error(read.error)
    const recorded = await FOLDERED.sessions(root.value, recordedIds(read.value))
    const held = new Map(recorded.map((one) => [one.id, one]))
    const runs = theRuns()
    const live = runs.sessions()
    const running = await runs.running()
    /* Each listed session's context, read from its transcript (only what was appended since the last look). */
    const ids = [...new Set([...recordedIds(read.value), ...recorded.map((one) => one.id), ...live.map((run) => run.settled ?? run.id)])].slice(0, 300)
    const contexts = new Map(await Promise.all(ids.map(async (id) => [id, await runs.contextOf(root.value, id).catch(() => null)] as const)))
    return { root, read, epic, recorded, held, runs, live, running, contexts }
  }

  return { FOLDERED, contextSaid, besides, ordered, listing, lookedIn, keyNow, sessionSnapshot, sameProject, keys, sessionsAt }
}
