import type { OpenStep } from './open-step.js'
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'

import type { Answers, Holder, answerFor, stillAnswered } from './answers.js'
import type { Kehikko } from './place.js'
import type { Standing } from './terminal-view.js'

/**
 * The state of an agent module's Sessions page, and what keeps it: the place's list read (and read
 * again), the views the page keeps mounted and which one each place shows, what opens by itself when a
 * place is stood on, what each view's socket says, and the feed of every running session. The same in
 * every agent module; the page drawn from it is the module's. What differs is handed in: the module's
 * types (`SessionsTypes`), its rules for a place (`SessionsParts`) and its server (`SessionsApi`).
 */

/** Keep the ordinary blank terminal when empty, but never select another saved session after Delete. */
export function afterDetach(step: OpenStep, detached: boolean): OpenStep | null {
  return detached && step.do === 'open' && step.session !== null ? null : step
}

/** Whether two reads of a place's list say the same: then the one already held is kept, and nothing is drawn again. */
export function sameListing(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b)
}

/** Whether the activity list said again is the one already held: then nothing is drawn again for it. */
export function sameItems(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a === b || (a.length === b.length && JSON.stringify(a) === JSON.stringify(b))
}

/** Whether the host's greeting says it takes `activity.set`, and so makes notices from it. */
export function holdsActivity(answers: readonly string[] | null | undefined): boolean {
  return Array.isArray(answers) && answers.includes('activity.set')
}

/** A place as the page holds it: the project's folder with the key inside it (the module's `Standing`). */
export interface CorePlace {
  projectPath: string
  projectId?: string
  key: string
  kehikko?: Kehikko | null
  kehikkoName: string
  kehikkoId: number | null
  parts: readonly string[]
  partNames: Record<string, string>
}

/** One row of a place's list, as far as the page lays what was said since over it. */
export interface CoreRow {
  task?: boolean
  attention?: true
  missing?: boolean
  id: string
  running?: boolean
  label?: string
}

/** A missing local transcript and competing attachments both need a person's choice. */
export function needsAttachmentChoice(listing: SessionsTypes['listing'] | null) {
  if (!listing) return false
  const ids = listing.attached ?? (listing.own ? [listing.own] : [])
  if (!ids.length) return Boolean(listing.own) || listing.sessions.some(row => !row.task && row.missing)
  return ids.length > 1 || !listing.sessions.some(row => row.id === ids[0] && !row.missing && !row.task)
}

/** The module's own types, which the core carries through without reading further. */
export interface SessionsTypes {
  place: CorePlace
  listing: { own?: string | null; attached?: readonly string[]; sessions: readonly CoreRow[]; others?: readonly CoreRow[] }
  state: unknown
  context: unknown
  elsewhere: Holder
  said: CoreSaid
  command: string
}

/** What a view's socket said, as far as the core acts on it (the module's `Said`). */
export interface CoreSaid<T = unknown, C = unknown, E = Holder> {
  session?: string | null
  label?: string
  opened?: string
  exists?: boolean
  typed?: boolean
  state?: T | null
  since?: number
  elsewhere?: E
  background?: E
  copyOf?: E
  unchecked?: 'too-old' | 'failed'
  leftOut?: string[]
  moved?: string | null
  folders?: 'changed' | 'same'
  meter?: { session: string; context: C | null; ready: string | null }
  commanded?: { which: string; ok: boolean; why?: string }
}

/** A view the page keeps mounted (the module's `View`). */
export interface CoreView<P extends CorePlace = CorePlace> {
  n: number
  at: P
  session: string | null
  shownAt: number
  kept: boolean
  copy?: boolean
  started?: true
  chosen?: true
  exact?: true
}

/** What the core asks of the module's server. */
export interface SessionsApi<M extends SessionsTypes> {
  place(projectPath: string, key: string, projectId?: string | null): Promise<M['listing']>
  rekey(projectPath: string, kehikko: { key: string; name: string; id?: number }): Promise<void>
  showing?(page: string, at: { projectPath: string; key: string; kehikkoName: string; partNames: string[]; onScreen: boolean } | null): Promise<void>
  feed?(
    notices: boolean,
    heard: {
      state(stated: { session: string; state: M['state'] | null; since: number }): void
      notice(notice: never): void
      activity?(items: never[]): void
      sessions?(event?: { key?: string; session?: string }): void
      context?(said: { session: string; context: M['context'] | null }): void
      attached?(): void
    },
    project?: string | null,
    page?: string,
  ): () => void
}

/** One thing another module asked to have shown here (`context.show`, the protocol's `SharedShow`). */
export interface Shown {
  subject: string
  id: string
  at?: string
}

/** What opens for a place: the module's `decide`. */
export type { OpenStep } from './open-step.js'

/** The module's rules for a place and its words for a notice, as the core uses them. */
export interface SessionsParts<M extends SessionsTypes, N = never> {
  /** The module's id, as the host's containers name it. */
  id: string
  /** The extension a notice is sent through. */
  notices: string
  /** The server's reasons for closing a socket that the page acts on. */
  codes: { moved: number; rested: number; elsewhere: number; missing: number }
  /** How many terminal views the page keeps mounted. */
  mostViews: number
  placeId(at: Pick<CorePlace, 'projectPath' | 'projectId' | 'key'>): string
  projectOf(at: Pick<CorePlace, 'projectPath' | 'projectId'>): string
  relinked(views: readonly CoreView<M['place']>[], at: Pick<CorePlace, 'projectPath' | 'projectId'> | null): CoreView<M['place']>[] | null
  surplus(views: readonly CoreView<M['place']>[], shown: number | null, most?: number): CoreView<M['place']>[]
  decide(listing: M['listing'], showing?: string | null): OpenStep
  connected(listing: M['listing'] | null): readonly { id: string }[]
  /** What to do about a `context.show`: the module's `showStep`, with the protocol's `showIsNews`. */
  showStep(show: Shown | null, actedOn: Shown | null, listing: M['listing'] | null): { do: 'none' | 'wait' | 'not-here' } | { do: 'switch'; session: string }
  noticeLine(notice: N, canvasEpic: string | null): Record<string, unknown> | null
  /** What each place showed last, kept across reloads. */
  remembered: { at(project: string): { read(key: string): string | null; keep(key: string, session: string | null): void } }
  /** What a person answered about a conversation another process has open. */
  answers: Answers
  answerFor: typeof answerFor
  stillAnswered: typeof stillAnswered
  /** Anything more the module reads from what a view's socket said (its own meter's fields). */
  onSaid?(heard: M['said']): void
}

/** The host, for what the core asks of it; null when nothing is framing the page. */
export interface CoreHosted {
  emit(extension: string, payload: Record<string, unknown>): Promise<unknown>
  activity?: (items: never[]) => void
  answers?: readonly string[] | null
}

export interface SessionsInput<M extends SessionsTypes, I = unknown> {
  at: M['place'] | null
  api: SessionsApi<M>
  settleMs: number
  hosted: CoreHosted | null
  canvasEpic: string | null
  containers: string
  show: Shown | null
  goTo?: { view: MutableRefObject<string | null>; doings: MutableRefObject<readonly I[]> }
}

/** The state core of the Sessions page: everything the module's page draws, and what changes it. */
export function useSessionsCore<M extends SessionsTypes, I = unknown, N = never>(input: SessionsInput<M, I>, parts: SessionsParts<M, N>) {
  const { at, api, settleMs, hosted, canvasEpic, containers, show, goTo } = input
  const { placeId, projectOf, relinked, surplus, decide, connected, remembered, answers, answerFor, stillAnswered } = parts
  type View = CoreView<M['place']>
  type Elsewhere = M['elsewhere']
  type Row = M['listing']['sessions'][number]
  const [views, setViews] = useState<View[]>([])
  // A successful explicit detach leaves the choice to the person for this visit.
  // Internal drops (failed launches, retries) still use normal restoration.
  const [detachedAt, setDetachedAt] = useState<string | null>(null)
  /** Which view each place shows, by `placeId`. */
  const [shownBy, setShownBy] = useState<Record<string, number>>({})
  const [standings, setStandings] = useState<Record<number, Standing>>({})
  const [labels, setLabels] = useState<Record<string, string>>({})
  /** What each running session's program last said it is doing. Null is "said, and taken back". */
  const [states, setStates] = useState<Record<string, { state: M['state'] | null; since: number }>>({})
  const [listing, setListing] = useState<{ id: string; value: M['listing'] } | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)
  /** A conversation connected to a place from inside it: put on screen there once the list has it. */
  const [switchTo, setSwitchTo] = useState<{ place: string; session: string } | null>(null)
  /**
   * The session this place would open is open in another process, and nothing
   * was started: who has it, and whether the person has said to leave it
   * (`left`) or already chose a copy while that same process has it (`copy`:
   * opened again as a copy, not asked). Kept only while the canvas stays on
   * the place — coming back asks the program again. What the person ANSWERED
   * is kept longer (`answers`), tied to the other process's pid and start
   * time, so the question is put once per conversation and process.
   */
  const [blocked, setBlocked] = useState<{ place: string; session: string; there: Elsewhere | null; left: boolean; copy?: true } | null>(null)
  /** What each view turned out to be: a view of a background session, a copy, or one resumed unchecked. */
  const [hows, setHows] = useState<Record<number, { background?: Elsewhere; copyOf?: Elsewhere; unchecked?: 'too-old' | 'failed'; leftOut?: string[] }>>({})
  /**
   * Views whose session runs in a folder the project has since left (renamed or moved): where the
   * project is now, as the server said it, by view number. And the ones the person dismissed the
   * line for, by the folder it was about, so a second rename says so again.
   */
  const [moves, setMoves] = useState<Record<number, string | null>>({})
  const [dismissed, setDismissed] = useState<Record<number, string>>({})
  /** What the server said when a restart in the new folder was not done. */
  const [notMoved, setNotMoved] = useState<string | null>(null)
  /** The installer's own view, while it runs and after it fails. */
  const [log, setLog] = useState(false)
  const [installing, setInstalling] = useState<{ n: number; failed: string | null } | null>(null)
  /** The list read again because the server said something changed (the feed's `sessions`, a session that came to exist), or a press. */
  const [again, setAgain] = useState(0)
  /** Each session's context as last said: by its view's socket, the feed, or the list. Null is "nothing known". */
  const [contexts, setContexts] = useState<Record<string, M['context'] | null>>({})
  /** Why Compact and Clear cannot be pressed for each view's session now, by view number; null when they can. */
  const [readies, setReadies] = useState<Record<number, string | null>>({})
  /** The server's answer to the last Compact or Clear pressed in each view. */
  const [commanded, setCommanded] = useState<Record<number, { which: M['command']; ok: boolean; why?: string; at: number }>>({})
  /** What sends Compact or Clear through the socket of the view on screen (`TerminalView`). */
  const commands = useRef<((which: M['command']) => boolean) | null>(null)
  /** What types a person's answer into the session on screen, through its socket (`TerminalView`). */
  const typer = useRef<((text: string, current?: () => boolean, finish?: (sent: boolean) => void) => boolean) | null>(null)
  /** What the sessions are doing, as the server last listed it: what the tile reads (protocol 2.58.0). */
  const [doings, setDoings] = useState<I[]>([])
  if (goTo) goTo.doings.current = doings
  /** The project's other folders changed since a view's session started: they apply when it restarts. */
  const [refolded, setRefolded] = useState<Record<number, boolean>>({})
  const count = useRef(0)
  /** The kehikot whose older entries this page has asked the server to bring across to their key, and those it did. */
  const brought = useRef(new Map<string, Promise<void>>())
  const rekeyed = useRef(new Set<string>())
  /** Try again pressed, and its asking not answered yet: "Trying…", with what was refused still under it. */
  const [trying, setTrying] = useState(false)
  const tryingNow = useRef(trying)
  tryingNow.current = trying
  const standingOn = useRef(at)
  standingOn.current = at

  const id = at ? placeId(at) : null
  const read = listing && listing.id === id ? listing.value : null
  /* The list as it was read, with what has been said since laid over it: a
     state changes far more often than the list is asked for. */
  const here = useMemo<M['listing'] | null>(() => {
    if (!read) return null
    const now = (row: Row): Row => {
      const measured = Object.hasOwn(contexts, row.id) ? contexts[row.id] : undefined
      const metered = (measured === undefined ? row : measured ? { ...row, context: measured } : (({ context: _was, ...rest }: Row & { context?: unknown }) => rest)(row)) as Row & { state?: unknown; since?: number }
      const said = Object.hasOwn(states, row.id) ? states[row.id] : undefined
      if (!said || !row.running) return metered
      const { state: _was, since: _when, ...rest } = metered
      return (said.state ? { ...rest, state: said.state, since: said.since } : rest) as Row
    }
    /* The project's others are carried as read: nothing here draws what they are doing (`connected` reads this place's own). */
    return { ...read, sessions: read.sessions.map(now) }
  }, [read, states, contexts])
  useEffect(() => {
    if (detachedAt !== id) setDetachedAt(null)
  }, [id, detachedAt])
  const view = id !== null ? (views.find((one) => one.n === shownBy[id]) ?? null) : null
  /*
   * The conversations whose state and context this page draws: this place's, and the one on screen. The feed says
   * every running conversation's news, and in a project with hundreds of spaces nearly all of it is about others:
   * drawing the whole page again for each of those made what was typed wait. Their news is let pass; the list
   * carries their state whenever it is read again.
   */
  const drawn = useRef<ReadonlySet<string>>(new Set())
  drawn.current = new Set([...(read?.sessions.map((one) => one.id) ?? []), ...views.flatMap((one) => (one.session ? [one.session] : []))])
  if (goTo) goTo.view.current = view?.session ?? null

  /* The canvas moved, or something changed that the list should reflect. */
  const project = at?.projectPath ?? null
  const projectId = at?.projectId ?? null
  const key = at?.key ?? null
  useEffect(() => {
    if (!project || !key) return
    let live = true
    /* Another place, or the list asked again: what was refused is not this answer — except on Try again, where it
       stays under "Trying…" until the new answer replaces it. */
    if (!tryingNow.current) setRefusal(null)
    /*
     * A host that names the kehikko by key: before the first read of a place
     * on it, what an older release filed under its row number is brought
     * across (`rekey` in the module's record). Asked once per kehikko and name for the
     * life of the page, and BEFORE the read, so that the place is not found
     * empty — and a new session started in it — a moment before its own
     * sessions arrive.
     */
    const on = standingOn.current
    const keyed = on?.kehikko && 'key' in on.kehikko ? on.kehikko.key : null
    let ready: Promise<void> = Promise.resolve()
    if (on && keyed) {
      const which = `${project}\n${keyed}\n${on.kehikkoName}`
      const known = brought.current.get(which)
      const asked = known ?? api.rekey(project, { key: keyed, name: on.kehikkoName, ...(on.kehikkoId === null ? {} : { id: on.kehikkoId }) })
      if (!known) {
        brought.current.set(which, asked)
        /* Only an asking that went through is kept; one that failed is let go, so the next read asks again. */
        asked.then(
          () => rekeyed.current.add(which),
          () => brought.current.get(which) === asked && brought.current.delete(which),
        )
      }
      ready = asked
    }
    ready
      .then(() => api.place(project, key, projectId))
      .then((value) => {
        if (!live) return
        const read = placeId({ projectPath: project, projectId: projectId ?? undefined, key })
        /* The same list read again is the same value: nothing below it is drawn again for a read that changed nothing. */
        setListing((was) => (was && was.id === read && sameListing(was.value, value) ? was : { id: read, value }))
        setRefusal(null)
        setTrying(false)
      })
      .catch((error: unknown) => {
        if (!live) return
        /* The server's own sentence, the host's when it was the host that refused (`ask` reads it from the answer). */
        setRefusal(error instanceof Error ? error.message : String(error))
        setTrying(false)
      })
    return () => {
      live = false
    }
  }, [project, projectId, key, again, api])

  /*
   * The same project at a new folder: renamed or moved while its sessions ran. Nothing is let go and
   * nothing is reopened — the views are told the new folder, so that one which connects from now on
   * says it, and the server follows the run there when the list above is read.
   */
  useEffect(() => {
    setViews((all) => relinked(all, at) ?? all)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, projectId])

  /*
   * Another place. A question about the last one is not about this one;
   * and a view left behind with nothing in it — a new session
   * nobody typed into — is let go rather than kept, so that walking through
   * places does not leave a process at each. The server ends what was behind
   * it a little later, unless somebody comes back first.
   */
  useEffect(() => {
    setBlocked(null)
    setNotMoved(null)
    const gone = views.filter((one) => !one.kept && placeId(one.at) !== id).map((one) => one.n)
    if (!gone.length) return
    setViews((all) => all.filter((one) => !gone.includes(one.n)))
    setShownBy((all) => Object.fromEntries(Object.entries(all).filter(([, shown]) => !gone.includes(shown))))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const drop = (n: number) => {
    setViews((all) => all.filter((one) => one.n !== n))
    setShownBy((all) => Object.fromEntries(Object.entries(all).filter(([, shown]) => shown !== n)))
    setStandings(({ [n]: _gone, ...rest }) => rest)
    setHows(({ [n]: _was, ...rest }) => rest)
    setMoves(({ [n]: _moved, ...rest }) => rest)
    setReadies(({ [n]: _ready, ...rest }) => rest)
    setCommanded(({ [n]: _answer, ...rest }) => rest)
  }

  /*
   * A view whose session the server ended on the person's press, to resume it in the project's new
   * folder: replaced in place by a fresh view of the same session, which connects with the folder
   * the project is in now. Not a new choice of session and not a question: the same one, again.
   */
  const reopen = (one: View) => {
    count.current += 1
    const now = standingOn.current
    const next: View = { ...one, n: count.current, at: now && placeId(now) === placeId(one.at) ? now : one.at, shownAt: Date.now() }
    setViews((all) => all.map((each) => (each.n === one.n ? next : each)))
    setShownBy((all) => Object.fromEntries(Object.entries(all).map(([place, shown]) => [place, shown === one.n ? next.n : shown])))
    setStandings(({ [one.n]: _gone, ...rest }) => rest)
    setHows(({ [one.n]: _was, ...rest }) => rest)
    setMoves(({ [one.n]: _moved, ...rest }) => rest)
  }

  /**
   * Try again, on a refused list: "Trying…" until the new answer, and never waiting on an earlier asking — one that
   * failed, or one still hanging from before the refusal, is let go and asked afresh; only one that went through is kept.
   */
  const tryAgain = () => {
    for (const which of [...brought.current.keys()]) if (!rekeyed.current.has(which)) brought.current.delete(which)
    setTrying(true)
    setAgain((n) => n + 1)
  }

  const needsChoice = needsAttachmentChoice(here)

  /** Put a session on screen for this place: null is a new one. `copy` is a person's answer to "it is open elsewhere". */
  const open = (session: string | null, copy = false, chosen = false, exact = false) => {
    if (!at || id === null) return
    setDetachedAt(null)
    setBlocked(null)
    const was = views.find((one) => one.n === shownBy[id])
    if (was && session && was.session === session && standings[was.n]?.at !== 'closed' && (!exact || was.exact)) return
    count.current += 1
    const row = here?.sessions.find(row => row.id === session)
    const task = Boolean(row?.task)
    const exactView = exact || Boolean(!copy && (task || row?.attention && !here?.attached?.includes(row.id)))
    const next: View = { n: count.current, at, session, shownAt: Date.now(), kept: false, ...(exactView ? { exact: true as const } : {}), ...(copy && session ? { copy: true } : {}), ...(session ? {} : { started: true as const }), ...(chosen && !session ? { chosen: true as const } : {}) }
    const kept = [...views.filter((one) => one.n !== was?.n), next]
    const gone = surplus(kept, next.n, parts.mostViews).map((one) => one.n)
    setViews(kept.filter((one) => !gone.includes(one.n)))
    setShownBy((all) => ({ ...Object.fromEntries(Object.entries(all).filter(([, shown]) => !gone.includes(shown))), [id]: next.n }))
    if (session && !exactView) remembered.at(projectOf(at)).keep(at.key, session)
  }

  /** "Open a copy": kept as the answer for as long as the same process has the conversation, then opened. */
  const copyHere = (stuck: { session: string; there: Elsewhere | null }) => {
    if (at) answers.keep(projectOf(at), stuck.session, answerFor('copy', stuck.there))
    open(stuck.session, true)
  }

  /*
   * What this place holds has arrived: decide, once, what to do about it.
   *
   * Only when nothing is on screen for the place. A view that is already
   * there — the person was here before, and its session has been running
   * since — is shown as it is.
   */
  const opened = useRef(open)
  opened.current = open
  const selection = at && here ? remembered.at(projectOf(at)).read(at.key) : null
  const showActed = useRef<{ show: Shown; place: string | null } | null>(null)
  useEffect(() => {
    if (showActed.current && showActed.current.place !== id) showActed.current.place = null
  }, [id])
  const acted = showActed.current
  const showStep = parts.showStep(show, acted?.show ?? null, here)
  const addressed = show?.at?.startsWith('inbox-') || show?.at?.startsWith('opened-')
  const actedHere = acted?.place === id && acted.show.subject === 'agent-session'
  const requestedHere = show?.subject === 'agent-session'
    ? showStep.do === 'switch' || showStep.do === 'wait' || (addressed && showStep.do === 'not-here') ||
      (actedHere && acted.show.id === show.id && acted.show.at === show.at)
    : !show && actedHere
  const restore = !requestedHere && at && here && !view && !installing && (here.attached?.length ?? 0) <= 1
    ? afterDetach(decide(here, selection), detachedAt === id) : null
  const recovery = {
    live: view && standings[view.n]?.at === 'live' ? view.session : null,
    // A browser preference alone grants no permission to touch a server record.
    stale: at && here && selection && !(view?.session === selection && standings[view.n]?.at === 'live') && !here.own && !here.attached?.length && !here.sessions.some(one => one.id === selection && !one.missing)
      ? { id: selection, clear: () => {
          const saved = remembered.at(projectOf(at))
          if (saved.read(at.key) === selection) saved.keep(at.key, null)
          setListing(was => was?.id === id ? null : was)
          setAgain(n => n + 1)
        } }
      : null,
  }
  useEffect(() => {
    if (!at || !here || view || installing || requestedHere) return
    /* Asked about, and not answered with "open it": nothing opens here by itself. */
    if (blocked && blocked.place === id) return
    const step = restore
    if (step?.do !== 'open') return
    if (step.session) {
      /* Answered before, about the process that has it now: the answer stands, and nothing is asked
         (`page/answers`). Another process, or none: the answer lapsed, and the place goes its usual way. */
      const scope = projectOf(at)
      const answered = answers.read(scope, step.session)
      const there = (here.sessions.find((one) => one.id === step.session) as { elsewhere?: Elsewhere } | undefined)?.elsewhere
      if (answered && stillAnswered(answered, there) && id !== null) {
        if (answered.answer === 'copy') return opened.current(step.session, true)
        setBlocked({ place: id, session: step.session, there: there ?? null, left: true })
        return
      }
      if (answered) answers.keep(scope, step.session, null)
      return opened.current(step.session)
    }
    /* A new session waits a moment for the canvas to stop moving. */
    const waited = setTimeout(() => opened.current(null, false, detachedAt === id), settleMs)
    return () => clearTimeout(waited)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, here, view === null, installing === null, blocked === null, requestedHere, restore?.do, restore?.do === 'open' ? restore.session : null])

  /* The server refused a session the person already chose a copy of, while the same process has it: the copy, again, unasked. */
  useEffect(() => {
    if (!at || !here || view || installing || requestedHere || needsChoice || !blocked?.copy || blocked.place !== id) return
    opened.current(blocked.session, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocked, view === null, installing === null, needsChoice, requestedHere])

  /*
   * A conversation connected to this place while something else is on screen:
   *
   *  - the one just connected here from inside it (`switchTo`), once the list has it;
   *  - or, for a new conversation nobody has spoken to yet, whichever the place now opens.
   *
   * Nothing else is switched away from: a conversation the person is in stays on screen.
   */
  useEffect(() => {
    if (!at || !here || !view || installing || id === null || requestedHere) return
    const ids = connected(here).map((one) => one.id)
    if (switchTo && switchTo.place === id && ids.includes(switchTo.session)) {
      setSwitchTo(null)
      if (view.session !== switchTo.session) opened.current(switchTo.session)
      return
    }
    if ((selection && !here.attached?.length && !here.own) || view.session !== null || view.kept || view.chosen || !ids.length) return
    const step = decide(here, null)
    if (step.do === 'open' && step.session) opened.current(step.session)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here, switchTo, view?.n, requestedHere])

  /* An exact host request takes precedence even before a terminal exists.
   * Keep it spent for this visit so a failed open cannot restore another chat. */
  useEffect(() => {
    if (!show || id === null || installing || showStep.do === 'none' || showStep.do === 'wait') return
    showActed.current = { show, place: addressed || showStep.do === 'switch' ? id : null }
    if (showStep.do === 'switch') opened.current(showStep.session, false, false, true)
  }, [show, showStep.do, id, installing, addressed])

  /* Looked at again: this is the most recently shown, for when views are let go. */
  useEffect(() => {
    if (view) setViews((all) => all.map((one) => (one.n === view.n ? { ...one, shownAt: Date.now() } : one)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view?.n])

  const { codes } = parts
  const stood = (one: View, next: Standing) => {
    if (next.at === 'closed' && next.code === codes.moved) {
      reopen(one)
      return
    }
    if (next.at === 'closed' && next.code === codes.rested) {
      /* The server put a waiting process away behind this view. Nothing is
         drawn about it: the view is let go, and the place opens its session
         again — resumed — when it is next stood on. */
      drop(one.n)
      return
    }
    if (one.exact && next.at === 'closed' && next.code !== codes.moved && next.code !== codes.rested) {
      drop(one.n)
      return
    }
    if (next.at === 'closed' && next.code === codes.elsewhere) {
      /* Nothing was started. The view is let go, and the question stands in its place — set by
         what the server said just before it closed, or here if it said nothing. */
      const session = one.session
      if (session) setBlocked((was) => was ?? { place: placeId(one.at), session, there: null, left: false })
      drop(one.n)
      return
    }
    if (next.at === 'closed' && next.code === codes.missing) {
      /* What was known about this place said the program was there. It is
         asked again before anything is decided from it. */
      drop(one.n)
      setListing(null)
      setAgain((n) => n + 1)
      return
    }
    // Close reasons may be truncated by the socket. Recheck membership on close.
    if (next.at === 'closed' && placeId(one.at) === id) {
      setAgain(n => n + 1)
    }
    setStandings((all) => ({ ...all, [one.n]: next }))
  }

  const said = (one: View, heard: M['said']) => {
    if (heard.meter) {
      const { session, context, ready } = heard.meter
      setContexts((all) => ({ ...all, [session]: context as M['context'] | null }))
      setReadies((all) => ({ ...all, [one.n]: ready }))
    }
    parts.onSaid?.(heard)
    if (heard.commanded) setCommanded((all) => ({ ...all, [one.n]: { ...(heard.commanded as { which: M['command']; ok: boolean; why?: string }), at: Date.now() } }))
    if (heard.elsewhere) {
      if (one.exact) return
      const session = heard.session ?? one.session
      if (session) {
        const scope = projectOf(one.at)
        const answered = answers.read(scope, session)
        const still = stillAnswered(answered, heard.elsewhere)
        if (answered && !still) answers.keep(scope, session, null)
        setBlocked({ place: placeId(one.at), session, there: heard.elsewhere as Elsewhere, left: still && answered.answer === 'leave', ...(still && answered.answer === 'copy' ? { copy: true as const } : {}) })
      }
      return
    }
    if (heard.moved !== undefined) setMoves((all) => ({ ...all, [one.n]: heard.moved ?? null }))
    if (heard.folders) setRefolded((all) => ({ ...all, [one.n]: heard.folders === 'changed' }))
    else if (heard.opened) setRefolded((all) => ({ ...all, [one.n]: false }))
    if (heard.opened) setHows((all) => ({ ...all, [one.n]: { background: heard.background as Elsewhere | undefined, copyOf: heard.copyOf as Elsewhere | undefined, unchecked: heard.unchecked, leftOut: heard.leftOut } }))
    if (heard.typed || heard.exists) setViews((all) => all.map((each) => (each.n === one.n && !each.kept ? { ...each, kept: true } : each)))
    const session = heard.session
    if (session) {
      setViews((all) => all.map((each) => (each.n === one.n && each.session !== session ? { ...each, session } : each)))
      if (!one.exact) remembered.at(projectOf(one.at)).keep(one.at.key, session)
      if (heard.label) setLabels((all) => ({ ...all, [session]: heard.label! }))
      if (heard.state !== undefined) setStates((all) => ({ ...all, [session]: { state: (heard.state ?? null) as M['state'] | null, since: heard.since ?? Date.now() } }))
      /* A session that has come to exist since the list was read — a new one somebody has now spoken
         to — is not in it. Read again, so that the list and the header's menu have it without a press. */
      if (heard.exists && placeId(one.at) === id && read && !read.sessions.some((row) => row.id === session)) setAgain((n) => n + 1)
    }
  }

  /*
   * The feed: every running session's state as it changes, and — only for a
   * page a host is framing, which is the only kind that can pass one on —
   * the notices raised for a person who is not looking. The server hands a
   * notice to one page, so what arrives here is said once.
   */
  /* This page, by an id of its own: what it says it has on screen is filed under it, and dropped when its feed closes. */
  const pageId = useRef(`page-${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`).current
  const told = useRef({ hosted, canvasEpic })
  told.current = { hosted, canvasEpic }
  const framed = hosted !== null
  /* What this page has on screen, as last said (see below), and the saying of it: read by the feed
     as it (re)opens, so it is a ref the feed's effect does not depend on. */
  const showing = useRef<string | null>(null)
  const tellShowing = useRef(() => {})
  tellShowing.current = () => {
    if (!api.showing) return
    const said = showing.current ? (JSON.parse(showing.current) as Parameters<NonNullable<SessionsApi<M>['showing']>>[1]) : null
    void api.showing(pageId, said).catch(() => {})
  }
  useEffect(() => {
    if (!api.feed) return
    return api.feed(framed, {
      /* The feed (re)opened: the server keeps what this page shows only while it is open. */
      attached: () => tellShowing.current(),
      /* Only the conversations this page draws (`drawn`): news of the project's others changes nothing here. */
      state: (stated) => {
        if (drawn.current.has(stated.session)) setStates((all) => ({ ...all, [stated.session]: { state: stated.state, since: stated.since } }))
      },
      /* A running session's context changed: what its line in the View menu says. */
      context: (metered) => {
        if (drawn.current.has(metered.session)) setContexts((all) => ({ ...all, [metered.session]: metered.context }))
      },
      /* The server writes the whole list and says it again on every change and on arrival; this only
         passes it on. The client drops an identical one and sends nothing to a host without the method.
         An identical list is not drawn again here either. */
      activity: (items) => {
        setDoings((was) => (sameItems(was, items) ? was : (items as I[])))
        told.current.hosted?.activity?.(items)
      },
      /* The project's record changed: the list is read again. When it was a conversation connected from
         inside it to the place this page is on, that conversation is put on screen. */
      sessions: (event) => {
        setAgain((n) => n + 1)
        const on = standingOn.current
        /* By the place's key, which names the kehikko by its own key: the folder the server resolved may be spelled otherwise. */
        if (on && event?.key === on.key && event.session) setSwitchTo({ place: placeId(on), session: event.session })
      },
      notice: (notice) => {
        /* One report: a host that holds the activity list makes the notice from it. Sending this
           one too would give the person every notice twice. Only a host that did not say it
           answers `activity.set` (before 1.5.0, or silent) is sent the notice. */
        if (holdsActivity(told.current.hosted?.answers)) return
        const line = parts.noticeLine(notice as N, told.current.canvasEpic)
        if (!line) return console.info('A session changed while no epic was open, and a notice is filed under one. Nothing was sent.')
        void told.current.hosted
          ?.emit(parts.notices, { ...line, refs: [] })
          /* The host's word, and worth reading: it is where it says nothing on the canvas shows these. */
          .catch((error: unknown) => console.info('The host did not carry a notice.', error))
      },
    }, undefined, pageId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, framed, pageId])

  /*
   * What this page has on screen, said to the server: its place, and whether the open kehikko has
   * a container of this module (a host that says nothing about containers is taken at its framing). What
   * a conversation connected from inside it is assigned to. Said when it changes, and again each time
   * the feed (re)opens, since the server keeps it only while this page's feed is open. Never on a clock.
   */
  const onScreen = containers === '' || containers.split(',').includes(parts.id)
  const showingNow = framed && at
    ? JSON.stringify({ projectPath: at.projectPath, key: at.key, kehikkoName: at.kehikkoName, partNames: at.parts.map((part) => at.partNames[part] ?? ''), onScreen })
    : null
  useEffect(() => {
    showing.current = showingNow
    tellShowing.current()
  }, [api, pageId, showingNow])

  return {
    views, setViews, shownBy, standings, labels, states, listing, setListing,
    markDetached: () => setDetachedAt(id), awaitingChoice: detachedAt === id && !restore,
    recovery, refusal: refusal ?? (restore?.do === 'unavailable' ? restore.why : null), blocked, setBlocked, hows, moves, dismissed, setDismissed,
    notMoved, setNotMoved, log, setLog, installing, setInstalling, setAgain, contexts, readies, commanded, commands, typer, doings,
    refolded, setRefolded, trying, count, id, read, here, view, drop: (n: number) => {
      if (view?.n === n) setDetachedAt(id)
      drop(n)
    }, tryAgain, open, copyHere, stood, said, framed,
  }
}
