/** Inbox activity from sessions and their records. Placement and presentation come from the provider. */
import { RESEARCH_COMPLETE_EVENT, TURN_KINDS, type DoorPlace, DECISION_EVENT, REFUSED_EVENT, turnEnd, turnQuestion, type TurnEnd, type TurnKind } from 'kehikot-module-protocol'
import { decisionItem, type DecisionRecord } from '../run/decisions.js'
import { type ActivityRow, ACTIVITY_ITEMS, ACTIVITY_LABEL, ACTIVITY_DETAIL, ACTIVITY_STATE, ACTIVITY_ORDER, clip, needsYou } from '../run/rows.js'
import type { State, Unviewed, WatchSession, CutOff } from '../run/watch.js'
import { WAITING, type saidName } from '../serve/names.js'
import { activityPlace, needsYouDetail, needsYouQuestion, type Waiting } from '../serve/needs-you.js'
import { extrasItem, type Extra } from '../serve/extras-item.js'
import { decisionReply, endReply, type AnswerWay, type Standing } from '../serve/told.js'

const RESUMED_FOR = 24 * 60 * 60_000
type Place = NonNullable<ActivityRow['place']>
type Question = TurnEnd & { id: string; at: number }
type Background = Unviewed & { started?: number | null }
type Live = Parameters<typeof needsYou>[0] & {
  joined: unknown
  turnEnd: TurnEnd | null
  what: string
  ended: boolean
  id: string
  projectPath: string
  state: State | null
  stateSince: number
  label: string
  startedAt: number
  at: Parameters<typeof activityPlace>[0]
  switchedTo?: string
  waiting?: Waiting | null
  unfiled?: Question[]
  found: { agent: string; label: string; at: number; event: string }[]
}

type Entry = {
  epic: string | null
  parts: string[]
  kehikko: { key?: string } | null
  sessions: string[]
  own?: string
}
type Records<C extends CutOff> = {
  places: Record<string, Entry>
  sessions: Record<string, Omit<WatchSession, 'cutOff'> & DecisionRecord & {
    cutOff?: { open: C[] }
    added: string
    lastActive: string | null
    title?: string
    task?: unknown
    kept?: unknown
  }>
}

interface Provider<R extends Live, P extends Records<C>, C extends CutOff> {
  module: string
  PLACE_TOKEN: RegExp
  placedKeys: ReadonlyMap<string, string>
  readPlaces(project: string): { ok: true; value: P } | { ok: false }
  byToken(places: P, token: string): { id: string; home: string | null } | null
  homeOf(places: P, id: string): string | null
  tokenFor(project: string, id: string, fresh: () => string): string | null
  sameProject(run: R, project: string): boolean
  endOf(run: R): TurnEnd
  saidName(one: Parameters<typeof saidName>[0]): string
  placeEntryFor(places: P, id: string): P['places'][string] | null
  placeAt(places: P, key: string): Parameters<typeof activityPlace>[0]
  placeSpace(entry: Entry): string
  decisionRows(entry: DecisionRecord, project: string, id: string, place: Place | undefined, now: number): ActivityRow[]
  decisionPriority(row: ActivityRow): number
  cutOffWords(open: C[]): { said: string; detail: string }
  livePlace?(run: R): Place | null
  backgroundPlace?(one: Background): Place | null
  unavailable?(places: P, id: string): boolean
  started?(run: R): number
  appendRefusal?(rows: ActivityRow[], run: R, place: Place, to: { module: string; session: string }): void
  cutOffState?: 'done' | 'attention'
  requireOwner?: boolean
  useTitleWords?: boolean
  liveStateOnly?: boolean
  useRecordedTitle?: boolean
}

interface Reports {
  toldAdopted: Map<string, ActivityRow>
  now(): number
  keepDecision(project: string, id: string, asked: Question): void
  answerWay(token: string, project: string, id: string): AnswerWay
  changed(): void
  projects: ReadonlySet<string>
  know(project: string): void
  switchedToken?(token: string): boolean
  activity(project: string): ActivityRow[]
  shownIn(project: string): boolean
  ownTitles?: ReadonlyMap<string, string>
  branches?: ReadonlyMap<string, string>
}

export function rowPlace(entry: Entry | null): Place | undefined {
  if (!entry) return undefined
  return activityPlace({ ...entry, kehikko: entry.kehikko?.key ? { key: entry.kehikko.key } : null }) ?? undefined
}

export function sessionActivity<R extends Live, P extends Records<C>, C extends CutOff>(provider: Provider<R, P, C>) {
  const { module: ID, sameProject, saidName, endOf, placeEntryFor, placeAt, placeSpace, decisionRows, decisionPriority, cutOffWords } = provider


  /** Merge all sources, including provider limits, before sorting and applying the protocol cap. */
  function activityRows(runs: Iterable<R>, project: string | null = null, unviewed: Iterable<Background> = [], more: Iterable<ActivityRow> = [], titles: ReadonlyMap<string, string> = new Map(), branches: ReadonlyMap<string, string> = new Map(), asking: ReadonlyMap<string, Waiting> = new Map()): ActivityRow[] {
    const rows = liveActivity(runs, project, titles, branches, asking)
    /* The background sessions of the project's places that no run here is a view of (`Unviewed`).
       One row per session: a run holding the same session is the one that says it. */
    const said = new Set(rows.map((row) => row.id))
    for (const one of unviewed) {
      if (!one.state || said.has(one.session)) continue
      /* No turn yet, or a question seen before: not news (`needsYou`). */
      if (one.state === 'needs-you' && (!one.turned || one.seen)) continue
      if (project !== null && one.projectPath !== project) continue
      said.add(one.session)
      const placed = provider.backgroundPlace ? provider.backgroundPlace(one) : activityPlace(one.at)
      const place: NonNullable<ActivityRow['place']> = placed ?? {}
      /* What it waits for, as its plugin's hook said it (`asking`); without one, that it can't tell. */
      const waiting = one.state === 'needs-you' ? (asking.get(one.session) ?? null) : null
      const waits = waiting ? needsYouQuestion(waiting, { module: ID, session: one.session }) : null
      rows.push({
        id: one.session,
        state: ACTIVITY_STATE[one.state],
        label: clip(saidName({ label: one.label, projectPath: one.projectPath, id: one.session, words: titles.get(one.session), branch: branches.get(one.session), started: one.started }), ACTIVITY_LABEL),
        ...(Object.keys(place).length > 0 ? { place } : {}),
        ...(one.state === 'needs-you' ? { group: WAITING } : {}),
        since: one.since,
        /* A background session nobody views: its program says only that it waits; its plugin's hook may say for what. */
        detail: clip(one.state === 'needs-you' ? needsYouDetail(waiting, placed) : one.state === 'finished' ? 'turn ended' : 'working', ACTIVITY_DETAIL),
        ...(waits ? { question: waits } : {}),
        project: one.projectPath,
      })
    }
    /* What the conversations' records say besides their state: work a restart cut off, one woken after it (`recover`). */
    for (const row of more) {
      if (project !== null && row.project !== project) continue
      /* What a conversation said its finished turn was (`tellAdopted`, #748) stands for the plain finished line its state makes. */
      const plain = said.has(row.id) && row.state === 'done' && row.session === row.id ? rows.findIndex((one) => one.id === row.id && one.state === 'done' && !one.event) : -1
      if (plain >= 0) {
        rows[plain] = row
        continue
      }
      if (said.has(row.id)) continue
      said.add(row.id)
      rows.push(row)
    }
    rows.sort((a, b) => decisionPriority(a) - decisionPriority(b) || ACTIVITY_ORDER[a.state] - ACTIVITY_ORDER[b.state] || b.since - a.since || a.id.localeCompare(b.id))
    return rows.slice(0, ACTIVITY_ITEMS)
  }

  function liveActivity(runs: Iterable<R>, project: string | null, titles: ReadonlyMap<string, string>, branches: ReadonlyMap<string, string>, asking: ReadonlyMap<string, Waiting>): ActivityRow[] {
    const rows: ActivityRow[] = []
    for (const run of runs) {
      if (run.what !== 'session' || run.ended) continue
      /* One project's only, for a follower that asked for one; a page asks for every project's
         and each row says its own (`project`). */
      if (project !== null && !sameProject(run, project)) continue
      /* Its place, always (the kit's `activityPlace`): the space by its whole path, and the kehikko. */
      if (run.switchedTo) continue
      const session = run.settled ?? run.id
      const placed = provider.livePlace ? provider.livePlace(run) : activityPlace(run.at)
      const place: NonNullable<ActivityRow['place']> = placed ?? {}
      /* Its subagents' finished research (research.ts): an item each, until the person opens the session. */
      for (const one of run.found ?? []) {
        rows.push({
          id: `${session}:agent:${one.agent}`,
          state: 'done',
          label: clip(one.label.replace(/\s+/g, ' ').trim() || 'Research', ACTIVITY_LABEL),
          ...(Object.keys(place).length > 0 ? { place: { ...place, ...(place.parts ? { parts: [...place.parts] } : {}) } } : {}),
          since: one.at,
          detail: 'a subagent finished',
          event: one.event,
          project: run.projectPath,
        })
      }
      /* How its last turn ended (protocol 2.55.0), once it has: a finished session's item is this. */
      const end = run.state === 'finished' ? endOf(run) : null
      if (end?.event !== REFUSED_EVENT) provider.appendRefusal?.(rows, run, place, { module: ID, session })
      /* Before a provider assigns a durable session id there is no address for Inbox replies. */
      for (const question of run.unfiled ?? []) {
        rows.push({
          id: decisionItem(run.id, question.id),
          state: 'attention',
          label: clip(question.label ?? '', ACTIVITY_LABEL),
          ...(placed ? { place } : {}),
          since: question.at,
          detail: clip(question.detail, ACTIVITY_DETAIL),
          event: DECISION_EVENT,
          session: run.id,
          project: run.projectPath,
        })
      }
      if (end?.event === DECISION_EVENT) continue
      if (!run.state) continue
      /* A question the person has already seen, or a conversation with no turn yet, is no Inbox line. */
      if (run.state === 'needs-you' && !needsYou(run)) continue
      const state = end ? end.state : ACTIVITY_STATE[run.state]
      const waiting = run.waiting ?? asking.get(session) ?? null
      const detail = end ? end.detail : run.state === 'needs-you' ? needsYouDetail(waiting, placed) : 'working'
      /* A decision (protocol 2.55.0), or what it waits for (the kit's `needsYouQuestion`), answered in this session (2.120.0). */
      const to = run.settled ? { module: ID, session: run.settled } : null
      const question = !to ? null : end ? turnQuestion(end, to)
        : run.state === 'needs-you' ? needsYouQuestion(waiting, to) : null
      rows.push({
        id: session,
        state,
        label: clip((end?.label ?? '').replace(/\s+/g, ' ').trim() || saidName({ label: run.label, projectPath: run.projectPath, id: session, words: titles.get(session), branch: branches.get(session), started: provider.started?.(run) ?? run.startedAt }), ACTIVITY_LABEL),
        ...(state === 'attention' && !end ? { group: WAITING } : {}),
        ...(Object.keys(place).length > 0 ? { place } : {}),
        since: run.stateSince,
        detail: clip(detail, ACTIVITY_DETAIL),
        ...(end?.event ? { event: end.event } : {}),
        ...(question ? { question } : {}),
        session: session,
        project: run.projectPath,
      })
    }
    return rows
  }

  /** Decisions survive a missing home. Only attached sessions get restart notices. */
  function recordRows(places: P, projectPath: string, now: number, titles: ReadonlyMap<string, string> = new Map(), branches: ReadonlyMap<string, string> = new Map(), active?: (id: string) => State | null, gone: ReadonlySet<string> = new Set()): ActivityRow[] {
    const rows: ActivityRow[] = []
    for (const [id, entry] of Object.entries(places.sessions)) {
      if (entry.ignored) continue
      const at = placeEntryFor(places, id)
      const place = rowPlace(at)
      /* Wherever it belongs, and to no place too: the question is the person's until they answer. */
      rows.push(...decisionRows(entry, projectPath, id, place, now))
      if (!at) continue
      const title = saidName({ label: entry.label, projectPath, id, words: provider.useTitleWords ? titles.get(id) : undefined, branch: branches.get(id), started: Date.parse(entry.added) })
      const open = entry.cutOff?.open ?? []
      if (open.length > 0) {
        const { said, detail } = cutOffWords(open)
        rows.push({
          id: `cut-off:${id}`,
          /* Asks nothing of anybody: its agent is told of it, so a quiet line and never one that needs the person. */
          state: provider.cutOffState ?? 'attention',
          label: clip(`${title}: ${said}`, ACTIVITY_LABEL),
          ...(place ? { place } : {}),
          since: Math.max(...open.map((one) => one.at)),
          detail: clip(detail, ACTIVITY_DETAIL),
          project: projectPath,
        })
      }
      const resumed = entry.resumed
      const since = resumed ? Date.parse(resumed.at) : NaN
      if (resumed && !resumed.told && Number.isFinite(since) && now - since < RESUMED_FOR) {
        rows.push({
          id: `resumed:${id}`,
          state: 'done',
          label: clip(`${title}: resumed after Kehikot restarted`, ACTIVITY_LABEL),
          ...(place ? { place } : {}),
          since,
          detail: clip('It was working when Kehikot restarted, and was woken in the background and asked to check its background work and carry on.', ACTIVITY_DETAIL),
          project: projectPath,
        })
      }
    }
    /* A place that holds conversations besides its own, that will not leave by themselves (the agent kit's `extrasItem`). */
    for (const [key, entry] of Object.entries(places.places)) {
      const listed = entry.sessions.filter((id) => Object.hasOwn(places.sessions, id) && !places.sessions[id]!.ignored)
      if (listed.length < 2) continue
      const isRunId = (id: string) => Boolean(places.sessions[id]!.task && !places.sessions[id]!.kept)
      const lastOf = (id: string) => {
        const at = Date.parse(places.sessions[id]!.lastActive ?? places.sessions[id]!.added)
        return Number.isFinite(at) ? at : null
      }
      /* Historical grouping for the Inbox only. Opening requires a unique attachment. */
      const opens = entry.own && listed.includes(entry.own) ? entry.own
        : provider.requireOwner ? undefined
        : listed.filter(id => !isRunId(id)).sort((a, b) => (lastOf(b) ?? 0) - (lastOf(a) ?? 0))[0]
      const extras = listed
        .filter(id => id !== opens)
        .map((id): Extra => {
          const one = places.sessions[id]!
          const state = provider.liveStateOnly ? active?.(id) : one.working ? 'working' : one.stated?.state
          const pending = one.decision && !gone.has(`${projectPath}\0${id}`)
          const doing = state === 'working' ? 'working' : state === 'needs-you' || pending ? 'needs-you' : null
          const title = saidName({
            label: (provider.useRecordedTitle !== false && one.title) || one.label || titles.get(id) || '',
            projectPath, id, words: provider.useTitleWords ? titles.get(id) : undefined,
            branch: branches.get(id), started: Date.parse(one.added),
          })
          return { id, title, lastActive: lastOf(id), doing, run: isRunId(id) }
        })
        .sort((a, b) => (b.lastActive ?? 0) - (a.lastActive ?? 0))
      const lasting = extras.filter((one) => !one.run).map((one) => Date.parse(places.sessions[one.id]!.added)).filter(Number.isFinite)
      const words = placeSpace(entry).replace(/^space /, '')
      const item = extrasItem({ key, place: { ...entry, kehikko: entry.kehikko?.key ? { key: entry.kehikko.key } : null }, name: entry.epic === null ? 'Root' : words.charAt(0).toUpperCase() + words.slice(1), extras, since: lasting.length ? Math.min(...lasting) : now, project: projectPath, now })
      if (item) rows.push(item)
    }
    return rows
  }

  function standing(reports: Reports, project: string, item: string): Standing {
    if (!reports.activity(project).some(row => row.id === item)) return 'nowhere'
    return reports.shownIn(project) ? 'now' : 'kept'
  }

  function tellRecorded(reports: Reports, projectPath: string, places: P, hit: { id: string; home: string | null }, token: string, kind: TurnKind, label: string, choices?: string[]): string {
    const words = label.replace(/\s+/g, ' ').trim().slice(0, kind === 'needs-decision' ? 1000 : 120)
    const told = { kind, label: words, choices }
    const end = turnEnd({ told, waking: 0 })
    const at = hit.home && !provider.unavailable?.(places, hit.id) ? placeAt(places, hit.home) : null
    const place: NonNullable<ActivityRow['place']> = activityPlace(at) ?? {}
    const entry = places.sessions[hit.id]
    const question = turnQuestion(end, { module: ID, session: hit.id })
    /* A decision is its own item (`:decision`), kept in the record through the turns that follow until the
       person answers (`keepDecision`) or explicitly cancels it; how a later turn ended is the other. */
    reports.toldAdopted.delete(hit.id)
    if (end.event === DECISION_EVENT) {
      const asked = { ...end, at: reports.now(), id: crypto.randomUUID() }
      reports.keepDecision(projectPath, hit.id, asked)
      return decisionReply(words, standing(reports, projectPath, decisionItem(hit.id, asked.id)), reports.answerWay(token, projectPath, hit.id))
    }
    const row: ActivityRow = {
      id: hit.id,
      state: end.state,
      label: clip(
        (end.label ?? '').replace(/\s+/g, ' ').trim() ||
          saidName({ label: entry?.label ?? '', projectPath, id: hit.id, words: reports.ownTitles?.get(hit.id), branch: reports.branches?.get(hit.id), started: entry ? Date.parse(entry.added) : null }),
        ACTIVITY_LABEL,
      ),
      ...(Object.keys(place).length > 0 ? { place } : {}),
      since: reports.now(),
      detail: clip(end.detail, ACTIVITY_DETAIL),
      ...(end.event ? { event: end.event } : {}),
      ...(question ? { question } : {}),
      session: hit.id,
      project: projectPath,
    }
    reports.toldAdopted.set(hit.id, row)
    while (reports.toldAdopted.size > 64) reports.toldAdopted.delete(reports.toldAdopted.keys().next().value!)
    reports.changed()
    return endReply(told.kind, standing(reports, projectPath, hit.id))
  }

  const { PLACE_TOKEN, placedKeys, readPlaces, byToken, tokenFor, homeOf } = provider

  /** A placed session may report only under its own token. */
  function tellAdopted(reports: Reports, token: string, kind: string, label: string, choices?: string[]): string | null {
    if (!PLACE_TOKEN.test(token) || reports.switchedToken?.(token) || !(TURN_KINDS as readonly string[]).includes(kind)) return null
    const projects = [...new Set([...(placedKeys.has(token) ? [placedKeys.get(token)!] : []), ...reports.projects])]
    for (const projectPath of projects) {
      const read = readPlaces(projectPath)
      const hit = read.ok ? byToken(read.value, token) : null
      if (!read.ok || !hit) continue
      return tellRecorded(reports, projectPath, read.value, hit, token, kind as TurnKind, label, choices)
    }
    return null
  }

  /**
   * The same, for a key this module finds nowhere and the HOST still knows (`GET /host/place`): after a restart the
   * project may not be known here yet, or the record may not hold the key. The host says which project and
   * conversation it is; only one this module runs, with a record of its own, is told. A record with no key is given it.
   */
  function tellVouched(reports: Reports, token: string, kind: string, label: string, place: Pick<DoorPlace, 'project' | 'conversation' | 'address'>, choices?: string[]): string | null {
    if (!PLACE_TOKEN.test(token) || reports.switchedToken?.(token) || !(TURN_KINDS as readonly string[]).includes(kind) || (place.address && place.address.module !== ID)) return null
    reports.know(place.project)
    const found = tellAdopted(reports, token, kind, label, choices)
    if (found !== null) return found
    const id = place.conversation
    const read = readPlaces(place.project)
    if (!id || !read.ok || !Object.hasOwn(read.value.sessions, id)) return null
    tokenFor(place.project, id, () => token)
    return tellRecorded(reports, place.project, read.value, { id, home: homeOf(read.value, id) }, token, kind as TurnKind, label, choices)
  }

  function tellUnheard(reports: Reports, askDecision: (run: R, end: TurnEnd) => string, run: R, token: string, kind: TurnKind, words: string, choices?: string[]): string {
    const id = run.settled ?? run.id
    if (kind !== DECISION_EVENT) {
      /* Its turn's end is not heard, but it was told (#748): when it stops working, its line is this finished
         one, in these words; a new turn takes it back (`become`). */
      run.turnEnd = turnEnd({ told: { kind, label: words || (kind === RESEARCH_COMPLETE_EVENT ? run.label || 'Research' : '') }, waking: 0 })
      reports.changed()
      if (!run.joined && !reports.activity(run.projectPath).some((row) => row.id === id)) return endReply(kind, 'nowhere')
      /* Whether a page passes this project's list on to the host now; else it is kept until one does, and the agent is told so. */
      return endReply(kind, reports.shownIn(run.projectPath) ? 'now' : 'kept')
    }
    const end = turnEnd({ told: { kind, label: words, choices }, waking: 0 })
    const question = askDecision(run, end)
    return decisionReply(words, standing(reports, run.projectPath, decisionItem(id, question)), reports.answerWay(token, run.projectPath, id))
  }

  /** Refresh cached placement before handing the list to a follower. A stale place
   * must never advertise a disconnected session as the space's current parent. */
  function currentActivity(outlived: (row: ActivityRow) => boolean, ...args: Parameters<typeof activityRows>): ActivityRow[] {
    const rows = activityRows(...args)
    const { unavailable } = provider
    if (unavailable) {
      return rows.filter(row => !outlived(row)).map(row => {
        if (!row.session || !row.place) return row
        const read = readPlaces(row.project)
        if (read.ok && !unavailable(read.value, row.session)) return row
        const { place: _place, ...unplaced } = row
        return unplaced
      })
    }
    const records = new Map<string, ReturnType<typeof readPlaces>>()
    return rows.map(row => {
      if (!row.place) return row
      if (!row.project) return { ...row, place: undefined }
      const read = records.get(row.project) ?? readPlaces(row.project)
      records.set(row.project, read)
      const place = read.ok ? placeEntryFor(read.value, row.session ?? row.id) : null
      return { ...row, place: rowPlace(place) }
    }).filter(row => !outlived(row))
  }

  return { activityRows, currentActivity, recordRows, tellAdopted, tellVouched, tellUnheard }
}
