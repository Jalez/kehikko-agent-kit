import { useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react'
import type { Covered, FindCount, PressAnswer } from 'kehikot-module-protocol/client'

import type { Holder } from './answers.js'
import { SAID_MS, footerItems, type FooterContext, type FooterItemInput, type FooterState, type FooterWords, type SessionState } from './footer.js'
import type { Landed } from './land-on.js'
import type { NoConversationWords } from './no-conversation.js'
import type { RowButtonProps, Wanted } from './sessions-rows.js'
import { useSessionsCore, type CoreHosted, type CorePlace, type SessionsApi, type SessionsParts, type SessionsTypes, type Shown } from './sessions-core.js'
import { footerPress, headerPress, type HeaderIds, type HeaderToggle } from './sessions-press.js'
import type { TerminalViewProps } from './terminal-view.js'
import type { Told } from './told.js'


/**
 * The state of an agent module's Sessions page beyond its core, and what it declares: the core
 * (`page/sessions-core`) with what the page keeps itself — the doors and folders lines, the project's
 * switches, the farewell, what a press of Compact or Copy came to, the panel of what it was told — and the
 * header and the footer declared from it, each press answered (`page/sessions-press`). `page/sessions-page`
 * draws it. The same in every agent module; what is the module's is handed in
 * (`SessionsPageParts`): its types, its rules for a place, its words, its components (its `Button`, the
 * protocol's `Cover` and `AgentTile`, its terminal view and its context line), and its server.
 */

/** A press on the module's header items — or, with `place: 'footer'`, its footer's — as the page takes it. */
export type Press = (press: { item: string; value?: string | boolean; place?: 'header' | 'footer'; carried?: string }) => PressAnswer

/** What the page asks of a host beyond the core's: the header, the footer, the presses, and showing it large. */
export interface PageHosted extends CoreHosted {
  header(items: readonly unknown[]): void
  /** Whether the host draws this module's declared footer (protocol 2.38.0). */
  drawsFooter?: boolean | null
  /** The acts the host carries out inside the person's click (protocol 2.40.0): `copy` makes Copy a footer run. */
  carries?: readonly string[] | null
  footer?: (items: FooterItemInput[]) => void
  presses: MutableRefObject<Press | null>
  /** Show this container large over the canvas (protocol 2.58.0), where the host answers it. */
  expand?: () => Promise<unknown>
}

/** Go to it (protocol 2.120.0): what the page that hears an opened item reads of the view that lands. */
export interface GoTo<I = unknown> {
  lander: MutableRefObject<((question: string | null, live: boolean) => Landed | null) | null>
  view: MutableRefObject<string | null>
  doings: MutableRefObject<readonly I[]>
}

/** A place as the page draws it: the core's, with its space for the view's target. */
export interface PagePlace extends CorePlace {
  epic: string | null
  space?: { id: string; name?: string }[]
}

/** One of the place's conversations, as far as the page reads it. */
export interface PageRow {
  id: string
  label: string
  context?: unknown
}

/** The module's types, as the page reads them. */
export interface PageTypes extends SessionsTypes {
  place: PagePlace
  listing: { sessions: readonly PageRow[]; others?: readonly PageRow[]; own?: string | null; program: Wanted & { found: string | null } }
  context: FooterContext
  said: SessionsTypes['said'] & { typed?: boolean }
}

/** The module's server, as far as the page asks it beyond the core. */
export interface PageApi<M extends PageTypes> extends SessionsApi<M> {
  detach(projectPath: string, key: string, session: string): Promise<unknown>
  assign?(projectPath: string, key: string, session: string, own: boolean, kehikkoName?: string): Promise<unknown>
  doors?(session: string): Promise<{ added: string[]; removed: string[]; moved?: string[] } | null>
  restart?(session: string, why?: 'doors' | 'folders'): Promise<unknown>
  told?(projectPath: string, session: string): Promise<Told | null>
  /** The project's switches, by their key. */
  settings?(projectPath: string): Promise<Record<string, boolean | undefined>>
  setSetting?(projectPath: string, change: Record<string, boolean>): Promise<Record<string, boolean | undefined>>
}

/** A project switch in the header: its press (`HeaderToggle`), its key in the settings, and its item. */
export interface PageToggle extends HeaderToggle {
  key: string
  items(checked: boolean | null): readonly unknown[]
}

/** What a module adds to the page for itself (a subscription allowance): read from what a view said, drawn in the line. */
export interface PageExtra<M extends PageTypes> {
  onSaid?(heard: M['said']): void
  /** Its footer items, after the model. */
  footer?: FooterItemInput[]
  /** More props for its context line. */
  line?: Record<string, unknown>
}

/** What a standing word says of the view on screen: a background one, a copy, unchecked, left out. */
export interface HowWords {
  word: string
  means: string
}

/**
 * A component of the module's, drawn with these props. Its props are read the way React reads a component's
 * (a method's parameter): a module's component whose props are narrower than these (its own `Said`, its own
 * cover states) is taken, as it is by React.
 */
export type Drawn<P> = { draw(props: P): ReactNode }['draw']

/** Everything the page takes from the module. */
export interface SessionsPageParts<M extends PageTypes, I = unknown, N = never> extends SessionsParts<M, N> {
  /** What the shared sentences call the module, and its tile's mark. */
  name: string
  icon: string
  /** Its server's close codes beyond the core's: found after an install; and, where it has one, a conversation that cannot be resumed. */
  closed: { installed: number; orphaned?: number }
  words: {
    footer: FooterWords<M['context']>
    bar: NoConversationWords
    /** What a Compact sent says: the program is compacting the conversation. */
    compactSent: string
    /** Said while it is not known whether the program waits at its prompt. */
    notReady: string
    /** What the program is called in the program's absence from the list. */
    program: string
    leave: HowWords
    copy: HowWords
    /** After "Leave it": a copy here, and a new conversation. */
    copyHere: string
    newHere: string
    /** The word a view left out of its kehikko's doors is called by (no line in the header about it). */
    leftOut: string
    disconnected(title: string): string
    standing(how: unknown, program: string, now: number): HowWords | null
    elsewhere(program: string, label: string, there: Holder | null, now: number): string
    left(program: string, label: string, there: Holder | null): string
    brief(label: string, most?: number): string
  }
  header: {
    ids: HeaderIds
    toggles: readonly PageToggle[]
    items(at: { rows: readonly PageRow[]; own: string | null | undefined; viewing: string | null; viewingLabel: string; viewingElsewhere: boolean; now: number }): readonly unknown[]
  }
  /** Which session an activity item is about. */
  itemSession(id: string): string | null
  /** The tile's item from the activity of the session on screen (the protocol's `tileItemOf`). */
  tileItem(items: readonly I[]): unknown
  components: {
    Button: Drawn<RowButtonProps>
    Cover: Drawn<{ state: string; name: string; detail?: string | null; strip?: boolean; onRetry?: () => void; children?: ReactNode }>
    AgentTile: Drawn<{ name: string; icon: string; title: string; item: unknown; size: unknown; onExpand(): void; expandWord?: string; onAnswer(text: string): boolean; onCompact?(): void; onClear?(): void }>
    TerminalView: Drawn<TerminalViewProps<M['said'], M['command']> & { key?: number }>
    ContextLine: Drawn<{ context: M['context'] | null; ready: string | null; answer: unknown; onCommand(which: M['command']): boolean; key?: string } & Record<string, unknown>>
    useTileSize(given: unknown): { tile: boolean }
  }
  /** Ask again whether the module's own server is there (the protocol's `probeServer`). */
  knock(): void
  /** What a refused list says while Try again asks again. */
  trying: string
  /** The module's own addition to the page, a hook called once per draw. */
  useExtra?(drawsFooter: boolean): PageExtra<M>
}

/** What the page is given by the module's `App`, as each agent module's `Sessions` was. */
export interface SessionsPageProps<M extends PageTypes, I = unknown> {
  parts: SessionsPageParts<M, I, never>
  theme: 'light' | 'dark'
  at: M['place'] | null
  cover?: string | null
  api: PageApi<M>
  settleMs: number
  hosted?: PageHosted | null
  canvasEpic?: string | null
  containers?: string
  show?: Shown | null
  covered?: Covered
  visible?: boolean
  tileSize?: unknown
  finder?: TerminalViewProps['finder']
  onFound?: (count: FindCount) => void
  onDrawn?: () => void
  goTo?: GoTo<I>
}

/** The page's state, and what it declares, for the props the module's `App` hands its page. */
export function useSessionsPage<M extends PageTypes, I = unknown>(props: SessionsPageProps<M, I>) {
  const { parts, at, cover = null, api, settleMs, hosted = null, canvasEpic = null, containers = '', show = null, tileSize = null, onDrawn, goTo } = props
  const { words, components: c, closed } = parts
  const drawsFooter = hosted?.drawsFooter === true
  const extra = parts.useExtra?.(drawsFooter) ?? {}
  /** The project's switches, by project; absent until read. */
  const [settings, setSettings] = useState<{ project: string; values: Record<string, boolean | undefined> } | null>(null)
  const size = c.useTileSize(tileSize)
  /** "Show here", on a host that cannot show the container large: the conversation in the small box, until it grows. */
  const [inPlace, setInPlace] = useState(false)
  useEffect(() => {
    if (!size.tile) setInPlace(false)
  }, [size.tile])
  const {
    views, standings, labels, states, setListing, refusal, blocked, setBlocked, hows, moves, dismissed, setDismissed, notMoved,
    setNotMoved, log, setLog, installing, setInstalling, setAgain, contexts, readies, commanded, commands, typer, doings,
    refolded, setRefolded, trying, count, id, here, view, drop, tryAgain, open, copyHere, stood, said,
  } = useSessionsCore<M, I, never>({ at, api, settleMs, hosted, canvasEpic, containers, show, goTo }, extra.onSaid ? { ...parts, onSaid: extra.onSaid } : parts)

  const step = here && !view ? parts.decide(here, null) : null
  const standingNow = view ? standings[view.n] : undefined
  const ended = standingNow?.at === 'closed' ? standingNow : null
  const program = here?.program.name ?? words.program

  /* The question about a session that is open elsewhere, for this place, until it is answered. */
  const stuck = blocked && blocked.place === id && !view ? blocked : null
  const questioning = Boolean(at && here && !installing && stuck && !stuck.left && !stuck.copy)
  /* Answered "Leave it": nothing is on screen, and one sentence says so. */
  const leftAlone = Boolean(at && here && !installing && stuck?.left)
  const stuckLabel = stuck ? labels[stuck.session] || [...(here?.sessions ?? []), ...(here?.others ?? [])].find((one) => one.id === stuck.session)?.label || '' : ''
  const wanting = Boolean(at && here && !installing && !view && step?.do === 'install')

  /* Drawn without a terminal (protocol 2.70.0): what is on screen is words, not a session to wait for. */
  const wordsOnly = Boolean((cover && cover !== 'waiting' && !(view || installing)) || (!cover && at && refusal && !view) || wanting || questioning || leftAlone)
  useEffect(() => {
    if (wordsOnly) onDrawn?.()
  }, [wordsOnly, onDrawn])

  const terminal = Boolean(at && view && !installing)
  const label = view ? words.brief((view.session && (labels[view.session] || here?.sessions.find((one) => one.id === view.session)?.label)) || '') : ''
  /* What the session on screen is besides this module's own: a view of a background one, a copy, or unchecked. */
  const how = view ? words.standing(hows[view.n], program, Date.now()) : null
  const doing = ((view?.session && Object.hasOwn(states, view.session) ? states[view.session] : undefined) ?? null) as { state: SessionState | null } | null
  /* The session on screen runs in a folder its project has left: the line saying so, until dismissed. */
  const movedTo = view && at && moves[view.n] && dismissed[view.n] !== moves[view.n] ? at.projectPath : null
  const working = doing?.state === 'working'
  /* Drawn as the tile: too small, a session view on screen, and not shown in place by the person's press. */
  const tiled = Boolean(size.tile && terminal && view && !inPlace)
  /* The kehikko gained or lost a module since the session on screen was started (or its doors moved): its doors
     are not the kehikko's any more. Asked when the containers change, and said in one line with a restart. */
  const [doorsNow, setDoorsNow] = useState<{ session: string; added: string[]; removed: string[]; moved: string[] } | null>(null)
  const viewed = view?.session ?? null
  const seenContainers = useRef('')
  useEffect(() => {
    /* Asked as well when a session comes on screen: its doors may have changed while another was. */
    const key = `${containers}|${viewed ?? ''}`
    if (seenContainers.current === key) return
    seenContainers.current = key
    if (!viewed || !api.doors) return
    let live = true
    void api
      .doors(viewed)
      .then((changed) => {
        if (live) setDoorsNow(changed && (changed.added.length || changed.removed.length || changed.moved?.length) ? { session: viewed, added: changed.added, removed: changed.removed, moved: changed.moved ?? [] } : null)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [containers, viewed, api])
  const doorsLine = doorsNow && doorsNow.session === viewed ? doorsNow : null
  const restartForDoors = () => {
    if (!viewed || !api.restart || working) return
    setDoorsNow(null)
    void api.restart(viewed, 'doors').catch(() => {})
  }
  /* The project's other folders changed since the session on screen started: they apply when it restarts. */
  const foldersLine = Boolean(view && refolded[view.n])
  const restartForFolders = () => {
    if (!viewed || !view || !api.restart || working) return
    setRefolded((all) => ({ ...all, [view.n]: false }))
    void api.restart(viewed, 'folders').catch(() => {})
  }
  const restartHere = () => {
    const session = view?.session
    if (!session || !api.restart || working) return
    setNotMoved(null)
    void api.restart(session).catch((error: unknown) => setNotMoved(error instanceof Error ? error.message : String(error)))
  }

  /* This kehikko's conversations, as the program can open them here: what the bar and the View menu are about.
     Nothing while the program is missing or being installed. */
  const usable = Boolean(at && here && here.program.found && !here.program.lacks && !installing)
  const rows = (usable ? parts.connected(here) : []) as readonly PageRow[]
  /* What each row says, with what has been said since the list was read. */
  const worded = rows.map((one) => (labels[one.id] ? { ...one, label: labels[one.id]! } : one))
  /* Said after a disconnect, in full, until dismissed or another conversation is connected. */
  const [farewell, setFarewell] = useState<{ place: string; title: string } | null>(null)
  /* The project's settings, read when the project changes. */
  const settingsOf = at?.projectPath ?? null
  useEffect(() => {
    if (!settingsOf || !api.settings) return
    let live = true
    void api
      .settings(settingsOf)
      .then((values) => live && setSettings({ project: settingsOf, values }))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [settingsOf])
  const held = settings && settings.project === settingsOf ? settings.values : null
  const switches = parts.header.toggles.map((one) => (held && typeof held[one.key] === 'boolean' ? held[one.key]! : null))
  const items = useMemo(
    () =>
      usable
        ? [
            ...parts.header.items({ rows: worded, own: here ? here.own : undefined, viewing: view?.session ?? null, viewingLabel: label, viewingElsewhere: Boolean(how) && how?.word !== 'unchecked' && how?.word !== words.leftOut, now: Date.now() }),
            ...parts.header.toggles.flatMap((one, n) => one.items(switches[n]!)),
          ]
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [usable, JSON.stringify(worded.map((one) => [one.id, one.label, (one as { state?: string }).state ?? '', (one as { lastActive?: unknown }).lastActive, (one as { running?: boolean }).running, (one as { elsewhere?: unknown }).elsewhere ?? null, (one as { as?: unknown }).as ?? null])), here?.own, view?.session, label, how?.word, switches.join()],
  )
  useEffect(() => {
    hosted?.header(items)
  }, [hosted, items])

  /*
   * The footer, when the host draws it (protocol 2.38.0): what the rows below say, declared from the same state,
   * and the rows themselves left undrawn. With any other host nothing is declared and the rows are drawn.
   */
  const lineShown = Boolean(terminal && view && view.session && !ended && !cover && standingNow?.at === 'live')
  /* What the last Compact or Clear came to, for the view it was pressed in, for a while. */
  const [footSaid, setFootSaid] = useState<{ n: number; text: string } | null>(null)
  useEffect(() => {
    if (!footSaid) return
    const off = setTimeout(() => setFootSaid(null), SAID_MS)
    return () => clearTimeout(off)
  }, [footSaid])
  const answered = view ? commanded[view.n] : undefined
  useEffect(() => {
    if (view && answered && !answered.ok && answered.why) setFootSaid({ n: view.n, text: answered.why })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answered?.at])
  const footReady = view && Object.hasOwn(readies, view.n) ? (readies[view.n] ?? null) : words.notReady
  /* How the last Copy of the command went, for a while. The host wrote the clipboard (protocol 2.40.0). */
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null)
  useEffect(() => {
    if (!copied) return
    const off = setTimeout(() => setCopied(null), SAID_MS)
    return () => clearTimeout(off)
  }, [copied])
  /* Copy is a footer run only where the host writes the clipboard itself: a relayed press has no click to write it with. */
  const hostCopies = Boolean(hosted?.carries?.includes('copy'))
  const farewellHere = Boolean(!cover && usable && farewell && farewell.place === id)
  const unconnected = Boolean(!cover && usable && rows.length === 0 && !farewellHere)
  /* What is on screen is the new conversation this module started for this place: it is filed under the place by
     itself, as its own, once its person speaks to it, so the bar says that rather than that nothing is connected. */
  const startedHere = Boolean(unconnected && terminal && view?.started)
  const contextOf = (session: string) => (Object.hasOwn(contexts, session) ? (contexts[session] ?? null) : ((here?.sessions.find((one) => one.id === session)?.context as M['context'] | undefined) ?? null))
  const fresh = closed.orphaned !== undefined && ended?.code === closed.orphaned
  const footState: FooterState<M['context']> = {
    session: terminal && view && !cover ? { state: doing?.state ?? null, label, how: how ? { word: how.word, means: how.means } : null } : null,
    unconnected: unconnected ? { copy: hostCopies, copied, ...(startedHere ? { started: true } : {}) } : null,
    disconnected: farewellHere && farewell ? words.disconnected(farewell.title) : null,
    line: lineShown && view?.session ? { context: contextOf(view.session), ready: footReady, said: footSaid && footSaid.n === view.n ? footSaid.text : null, ...(extra.footer ? { extra: extra.footer } : {}) } : null,
    moved: terminal && view && movedTo && !ended && !cover ? { to: movedTo, notMoved, working, canRestart: Boolean(view.session && api.restart) } : null,
    doors: terminal && view && doorsLine && !ended && !cover ? { added: doorsLine.added, removed: doorsLine.removed, moved: doorsLine.moved, working } : null,
    folders: terminal && view && foldersLine && !ended && !cover ? { working } : null,
    ended: terminal && ended && !cover && view ? { why: ended.why, ...(fresh ? { fresh: true } : {}) } : null,
    installFailed: installing?.failed && !cover && here ? { failed: installing.failed, log } : null,
  }
  const footer = drawsFooter ? footerItems(footState, words.footer) : null
  const footerSaid = footer ? JSON.stringify(footer) : null
  useEffect(() => {
    if (footer) hosted?.footer?.(footer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hosted, footerSaid])
  const startNew = () => open(null, false, true)
  const again = () => {
    setInstalling(null)
    setLog(false)
    setAgain((n) => n + 1)
  }
  const dismissMoved = () => {
    const was = view ? moves[view.n] : null
    if (!view || !was) return false
    setDismissed((all) => ({ ...all, [view.n]: was }))
    return true
  }
  const pressFooter = (item: string, value?: string | boolean, carried?: string): PressAnswer =>
    footerPress(item, value, carried, {
      state: footState,
      view: Boolean(view),
      ready: footReady,
      working,
      canRestart: Boolean(view?.session && api.restart),
      copied: setCopied,
      dismissDisconnected: () => setFarewell(null),
      command: (which) => commands.current?.(which as M['command']) ?? false,
      said: (text) => view && setFootSaid({ n: view.n, text }),
      compactSent: words.compactSent,
      restartMoved: restartHere,
      dismissMoved,
      restartFolders: restartForFolders,
      restartDoors: restartForDoors,
      resume: () => view && open(view.session),
      startNew,
      tryAgain: again,
      showLog: setLog,
    })
  /* "What this conversation was told": the panel over the terminal, for the session it was asked about. */
  const [toldOpen, setToldOpen] = useState<{ session: string; told: Told | null | undefined; error: string | null } | null>(null)
  const showTold = (session: string) => {
    if (!at || !api.told) return
    setToldOpen({ session, told: undefined, error: null })
    void api
      .told(at.projectPath, session)
      .then((told) => setToldOpen((was) => (was?.session === session ? { session, told, error: null } : was)))
      .catch((error: unknown) => setToldOpen((was) => (was?.session === session ? { session, told: null, error: error instanceof Error ? error.message : String(error) } : was)))
  }
  if (hosted) {
    hosted.presses.current = ({ item, value, place, carried }) => {
      if (place === 'footer') return pressFooter(item, value, carried)
      const session = view?.session ?? null
      return headerPress(item, value, {
        ids: parts.header.ids,
        session,
        rows,
        placed: Boolean(at && view && id !== null),
        at: Boolean(at),
        toggles: parts.header.toggles,
        canSet: Boolean(api.setSetting),
        canTell: Boolean(api.told),
        canAssign: Boolean(api.assign),
        open: (one) => open(one),
        openNew: startNew,
        disconnect: () => {
          if (!session || !at || !view || id === null) return
          const gone = view.n
          const place = id
          const title = worded.find((one) => one.id === session)?.label || label
          if (parts.remembered.at(parts.projectOf(at)).read(at.key) === session) parts.remembered.at(parts.projectOf(at)).keep(at.key, null)
          /* Taken off the record, then off the screen: the place opens what it opens now — another of its
             conversations, or a new one with the bar — from the list read after the record changed. The
             conversation itself is not ended; typing the command in it connects it again. */
          void api.detach(at.projectPath, at.key, session).finally(() => {
            setListing(null)
            drop(gone)
            setFarewell({ place, title })
            setAgain((n) => n + 1)
          })
        },
        set: (key, on) => {
          if (!at || !api.setSetting) return
          const project = at.projectPath
          const toggle = parts.header.toggles.find((one) => one.id === key)!
          void api
            .setSetting(project, { [toggle.key]: on })
            .then((values) => setSettings({ project, values }))
            .catch(() => {})
        },
        tell: showTold,
        makeOwn: (one) => at && api.assign && void api.assign(at.projectPath, at.key, one, true, at.kehikkoName).finally(() => setAgain((n) => n + 1)),
      })
    }
  }

  return {
    drawsFooter, extra, size, inPlace, setInPlace, views, standings, labels, refusal, setBlocked, log, setLog, installing, setInstalling,
    setAgain, readies, commanded, commands, typer, doings, trying, count, id, here, view, tryAgain, open, copyHere, stood, said, ended,
    standingNow, stuck, questioning, leftAlone, stuckLabel, wanting, terminal, label, working, movedTo, tiled, doorsLine, restartForDoors,
    foldersLine, restartForFolders, restartHere, notMoved, farewell, setFarewell, farewellHere, unconnected, hostCopies, startedHere,
    contextOf, fresh, footState, startNew, again, dismissMoved, pressFooter, toldOpen, setToldOpen,
  }
}
