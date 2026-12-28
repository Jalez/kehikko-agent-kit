/**
 * The background watch of the Runs core, and what it recovers after a restart: the same in every agent module,
 * moved here from each module's `live.ts` (its `Runs`). Asking the program, on a clock, what every conversation of
 * the watched projects' places is doing; keeping the record's `working` mark with it; and, once per project after
 * this process started, finding what a restart cut off and the background work that did not finish.
 *
 * Driven through the module's port (`WatchPort`): what is running, the program's answers, the record, the
 * transcript, and the clock. The kit holds no timer and reads no file: `schedule`, the record and the transcript
 * are the module's. The collections the module's
 * `Runs` reads elsewhere (`projects`, `unviewed`, `extras`) are handed in and shared, so every other use of them in
 * the module stays as it was.
 */

import { RESUME_WINDOW_MS, cutOffByRestart, keepsCutOffMark } from 'kehikot-module-protocol'

import type { LiveState } from '../serve/live.js'
import type { CorePort } from './core.js'
import { placeOf, type NamedPlace } from './place.js'
import type { ActiveKind, Refusal } from './project.js'
import type { ActivityRow } from './rows.js'

/** What a conversation is doing, as far as its program says. */
export type State = LiveState

/** One session's state, as a feed says it. */
export interface Stated {
  session: string
  state: State | null
  since: number
}

/**
 * A background session that belongs to one of a project's places and that no run here is a view of. Its process is
 * not this module's and runs none of its hooks, so what it is doing is what the program says (the program's list of
 * processes, the port's `running`), asked on the same clock as the views (`watch`).
 *
 * Built afresh on every asking from two things and nothing else: what the program says is running, and the
 * project's `places.json` — each place's sessions followed to where the conversation is now (the port's `heads`).
 * Never written anywhere.
 */
export interface Unviewed {
  /** The session the background process holds. */
  session: string
  /** The project (resolved) whose place holds it. */
  projectPath: string
  /** The place it belongs to: the one whose `current` it is, else the first that lists it. */
  at: NamedPlace
  label: string
  state: State | null
  since: number
  /** Whether it has had a turn (`needsYou`). */
  turned: boolean
  /** A person had it on screen while it was waiting: not news. */
  seen?: boolean
}

/** One process the program says is running, as much of it as the watch reads. */
export interface WatchActive {
  session: string
  kind: ActiveKind
  /** What `attach` would take, for a program that has one. */
  handle: string | null
  pid: number | null
  name: string
  state?: State | null
}

/** What the program says is running, or why it could not be asked. */
export type Running<A extends WatchActive = WatchActive> = { known: true; active: A[] } | { known: false; why: 'too-old' | 'failed' }

/** A run of the module's `Runs`, as much of it as the watch reads. */
export interface WatchedRun {
  what: string
  /** The id it was opened under. */
  id: string
  settled: string | null
  projectPath: string
  ended: boolean
  /** The background session it is a view of, when it is one. */
  joined: WatchActive | null
  typedAt: number
  state: State | null
  stateSince: number
  looking: { readonly size: number }
  pty: { readonly pid: number }
}

/** What the program's list says of a run's process. */
export type ActiveOf<R extends WatchedRun> = NonNullable<R['joined']>

/** A cut-off task as the record keeps it (the module's transcript reader finds them). */
export interface CutOff {
  /** When it was found, in milliseconds. */
  at: number
  kind: string
  /** One line, for the person. */
  summary: string
  tasks: number
}

/** A place's entry in the record, as much of it as the watch reads. */
export interface WatchPlace {
  epic: string | null
  parts: readonly string[]
  kehikko: { key?: string; id?: number; name?: string } | null
  sessions: string[]
  current?: string
}

/** A conversation's entry in the record, as much of it as the watch reads and writes. */
export interface WatchSession {
  label: string
  ignored?: unknown
  background?: true
  working?: string
  looked?: string
  stated?: { state: State; since: number }
  resumed?: { at: string; told?: boolean }
  cutOff?: { through: number; open: CutOff[] }
  decision?: { at: number }
  turned?: true
  /** A restart cut it off mid-turn and the person's setting says to carry on (the kit's restart state). */
  resumeLine?: true
}

/** The record (`places.json`) as the watch reads it. */
export interface WatchRecord {
  places: Record<string, WatchPlace>
  sessions: Record<string, WatchSession>
}

export type Read<T> = { ok: true; value: T } | { ok: false; error: string }
export type Written = { ok: true } | { ok: false; error: string }
export type Edit = (entry: WatchSession) => boolean

/**
 * What the watch needs of the module: its `Runs`, its program, its record and its clock. The clock, the log, the
 * runs, a run's state and the record are every Runs class's (`CorePort`, `run/core`); the rest is the watch's.
 */
export interface WatchPort<R extends WatchedRun, P extends WatchRecord> extends CorePort<R, P> {
  /** How often the program is asked, while there is anything to ask about; null: never on a clock. */
  every: number | null
  /** The words of the person's setting that turns resuming off, for the log. */
  setting: string

  /* The module's runs (beyond `CorePort`'s), and what it says to the pages following along. */
  /** How many pages follow along. */
  followed(): number
  /** Say a session's state to every page following: one the module has no run for. */
  say(stated: Stated): void
  /** A background session nobody has a view of came to need the person, or finished its turn. */
  noticeOf(one: Unviewed): void
  /** Where a run's process is, as the program's list said it when it was asked at `at`. */
  placed(run: R, listed: ActiveOf<R> | null, at: number): void
  /** Since when a conversation has been in this state (kept: the same state is never news). */
  entered(projectPath: string, id: string, state: State): number
  /** The state a conversation was last seen in, and since when, as the module holds it. */
  statedOf(id: string): { state: State; since: number } | undefined
  /** Record that the run's process is on another conversation now. */
  moveTo(run: R, session: string, running?: Running<ActiveOf<R>>): Promise<void>
  /** Open a conversation a restart cut off, with nobody watching, so it is told and carries on. */
  wake(projectPath: string, id: string, at: WatchPlace): Promise<Refusal | R>

  /* The program. */
  /** Where the program is, or null when it is not found. */
  located(): string | null
  /** What the program says is running (the program found where `located` says, when `file` is not given). */
  running(file?: string | null): Promise<Running<ActiveOf<R>>>
  /** The conversation's id in the program's records, or null when the program no longer has it. */
  settled(projectPath: string, id: string): Promise<string | null>
  /** Where each of these sessions is now, by the id it was once under. */
  heads(projectPath: string, ids: string[], live: ReadonlySet<string>): Promise<Map<string, string>>

  /* The record, at the paths the module's record code keeps (beyond `CorePort`'s `read`, `mark`, `markAll`). */
  /** Whether the person's setting says to resume a conversation a restart cut off. */
  resumes(projectPath: string): boolean
  /** The place a conversation is listed at, or null. */
  entryOf(record: P, id: string): WatchPlace | null
  /** Every conversation the record names. */
  idsOf(record: P): string[]
  /** The Inbox lines the record holds besides the sessions' states. */
  rows(record: P, projectPath: string, now: number): ActivityRow[]

  /* The program's transcript of a conversation: the kit reads no file, the module does. */
  transcript(projectPath: string, id: string): Promise<string | null>
  /** A transcript's size and when it last changed (ms); throws when it cannot be read. */
  stat(file: string): Promise<{ size: number; mtimeMs: number }>
  /** The end of a transcript, as text: empty for one that cannot be read. */
  tail(file: string): Promise<string>
  /** The background tasks a transcript's end says were cut off or failed. */
  cutOffs(tail: string): CutOff[]
  /** When the person last typed a prompt, as the transcript's end says (not finite: never). */
  lastPrompt(tail: string): number
  /** Whether the transcript's last turn has not ended. */
  midTurn(tail: string): boolean
}

/** What the module's `Runs` shares with the watch: read elsewhere in it, written here. */
export interface WatchShared {
  /**
   * The projects (resolved) whose places' background sessions are watched: every project a page or an open has
   * named since this server started.
   */
  projects: Set<string>
  /** The background sessions of those projects' places that no run here is a view of, by session (see `Unviewed`). */
  unviewed: Map<string, Unviewed>
  /** The Inbox lines the projects' records hold besides the sessions' states (`rows`), by project. */
  extras: Map<string, ActivityRow[]>
}

/** The longest wait between two askings after the asking has failed: it doubles up to this. */
export const WATCH_MOST = 60_000
/**
 * How recently a conversation recorded before this module kept a "working" mark must have last
 * grown to be judged by its transcript instead (`midTurn`): the update that brought this release
 * ended the sessions the old one held, and only their records say where they were.
 */
export const LEGACY_WINDOW = RESUME_WINDOW_MS
/** How far back a conversation's cut-off tasks are told the first time its transcript is read. */
export const FIRST_LOOK = 24 * 60 * 60_000
/** How often the transcripts of the watched projects' conversations are read for cut-off work, at most. */
export const CUTOFF_EVERY = 20_000
/**
 * How long after an Inbox line's `since` a conversation's going to work is still the program's own
 * answer to what the line is about, and not the person. Working that begins later than this is the
 * person's.
 */
export const ENGAGED_GRACE = 30_000

export class Watch<R extends WatchedRun, P extends WatchRecord> {
  private readonly projects: Set<string>
  private readonly unviewed: Map<string, Unviewed>
  private readonly extras: Map<string, ActivityRow[]>
  /** The next asking about background sessions, while one is due (see `watch`): cancels it. */
  private watchTimer: (() => void) | null = null
  /** An asking in flight: never two at once. */
  private watchBusy = false
  /** How many askings in a row have failed: the wait doubles with each, and only the first is logged. */
  private watchFailed = 0
  /** Where each project's places' sessions were followed to, kept while the record and what is running are unchanged. */
  private readonly heads = new Map<string, { stamp: string; heads: Map<string, string> }>()
  /** Each watched project's look at what was cut off while this module was not running (`recover`), once per project. */
  private readonly recovering = new Map<string, Promise<void>>()
  /** What each transcript was when it was last read for cut-off work: its size and time, by project and session. */
  private readonly cutRead = new Map<string, string>()
  /** When the transcripts were last read for cut-off work (`CUTOFF_EVERY`). */
  private cutAt = Number.NEGATIVE_INFINITY
  /** When the person last typed a prompt in each conversation, as its record says (`heardPrompt`), by session. */
  private readonly prompted = new Map<string, number>()

  constructor(
    private readonly port: WatchPort<R, P>,
    shared: WatchShared,
  ) {
    this.projects = shared.projects
    this.unviewed = shared.unviewed
    this.extras = shared.extras
  }

  /** Whether an asking about background sessions is due or under way. */
  get watching(): boolean {
    return this.watchTimer !== null || this.watchBusy
  }

  /** The runs that are views of a background session, still open. */
  private views(): R[] {
    return [...this.port.runs()].filter((run) => run.what === 'session' && !run.ended && run.joined !== null)
  }

  /**
   * Whether there is anything to ask about: a view of a background session, or a project whose
   * places' background sessions are listed — the latter only while a page follows along, since
   * nothing else reads that list.
   */
  private due(): boolean {
    return this.views().length > 0 || (this.projects.size > 0 && this.port.followed() > 0)
  }

  /**
   * Watch the background sessions of this project's places from now on (see `Unviewed`): what
   * every epic and part of it has running in the background is listed, whether or not anybody has
   * a view of it here. Asked at once when it is new, and then on the clock.
   */
  know(projectPath: string): void {
    if (this.projects.has(projectPath)) return
    this.projects.add(projectPath)
    if (!this.recovering.has(projectPath)) {
      this.recovering.set(
        projectPath,
        this.recover(projectPath).catch((error: unknown) => this.port.log(`looking for what a restart cut off in ${projectPath} failed — ${error instanceof Error ? error.message : String(error)}`)),
      )
    }
    this.kick()
  }

  /** The look at what a restart cut off in this project, when one was begun (for a test, and for `start`). */
  recovered(projectPath: string): Promise<void> {
    return this.recovering.get(projectPath) ?? Promise.resolve()
  }

  /**
   * What happened in this project's conversations while this module was not running — asked once,
   * when a page or an open first names the project after this process started.
   *
   * ## A conversation a restart cut off mid-turn
   *
   * A conversation whose process this module holds is ended by a restart of the module or of
   * Kehikot. Each conversation's record carries `working` while this module sees it working; one
   * still marked and no longer held by any process was cut off. A record from before that mark is
   * judged by its transcript instead: grown in the last half hour, and its last turn not ended
   * (`midTurn`).
   *
   * Each such conversation, at most once per interruption (the mark is cleared first), and never
   * one a person ended here (ending it clears the mark): one Inbox line says its turn was cut off,
   * and — unless the person turned off "Resume conversations cut off by a restart" in this project
   * — it is resumed with one sentence of the module's (the port's `wake`).
   *
   * ## Background work that did not finish
   *
   * Then every conversation's transcript is read for background tasks that were cut off or failed
   * (`readCutOffs`), so what happened while this module was down is told too.
   */
  /** The conversations this process has begun to wake after a restart: each once. */
  private readonly wakingNow = new Set<string>()

  async recover(projectPath: string): Promise<void> {
    const read = this.port.read(projectPath)
    if (!read.ok) return
    /* The ones that may have been cut off first, from the record and their transcripts; the program
       is asked what is running only when there is one. */
    const candidates: [string, WatchPlace][] = []
    for (const [id, entry] of Object.entries(read.value.sessions)) {
      if (entry.ignored || this.port.find(id)) continue
      /* Run in the background, its process is not this module's: a restart of this module ended only
         a view of it, never the conversation. Never cut off; a mark kept for one is let go. */
      if (entry.background) {
        if (entry.working) this.port.mark(projectPath, id, (one) => (one.working ? (delete one.working, true) : false))
        continue
      }
      const at = this.port.entryOf(read.value, id)
      /* Whether it is still running is asked of the program below, once, for every candidate (protocol 2.110.0). */
      if (at && cutOffByRestart({ running: false, background: entry.background, marked: Boolean(entry.working), legacy: entry.working ? null : await this.legacyOf(projectPath, id, entry) })) candidates.push([id, at])
    }
    const file = candidates.length ? this.port.located() : null
    const running = file ? await this.port.running(file) : ({ known: false, why: 'failed' } as const)
    if (file && running.known) {
      const resumes = this.port.resumes(projectPath)
      const live = new Set(running.active.map((one) => one.session))
      for (const [id, at] of candidates) {
        if (live.has(id) || this.port.find(id) || this.wakingNow.has(id)) continue
        /* Two checks of one start can overlap (the project known, and asked again): one wake each. */
        this.wakingNow.add(id)
        /* Once per interruption: the mark goes before anything else is tried. */
        this.port.mark(projectPath, id, (one) => {
          if (!one.working) return false
          delete one.working
          return true
        })
        if (!resumes) {
          this.port.log(`${id} was working when it was cut off by a restart; not resumed — "${this.port.setting}" is off in ${projectPath}`)
          this.port.mark(projectPath, id, (one) => {
            one.cutOff = { through: one.cutOff?.through ?? this.port.now(), open: [...(one.cutOff?.open ?? []), { at: this.port.now(), kind: 'turn' as const, summary: 'Its turn was cut off when Kehikot restarted', tasks: 1 }].slice(-8) }
            return true
          })
          continue
        }
        /* Woken now, in this module's own terminal with nobody watching (protocol 2.110.0): opening it
           with the flag set sends the sentence, so nobody has to open its place and say "continue". If
           it cannot be opened now, the flag stays and it is told when its place is next opened; until
           then one Inbox line says it was cut off. */
        this.port.mark(projectPath, id, (one) => {
          one.cutOff = { through: one.cutOff?.through ?? this.port.now(), open: [...(one.cutOff?.open ?? []), { at: this.port.now(), kind: 'turn' as const, summary: 'Its turn was cut off when Kehikot restarted', tasks: 1 }].slice(-8) }
          one.resumeLine = true
          return true
        })
        /* Not waited on: one slow program to boot must not hold up the rest of this start. */
        void this.port
          .wake(projectPath, id, at)
          .then((woke) => {
            if (refused(woke)) this.port.log(`${id} was working when it was cut off by a restart, and could not be woken now — ${woke.why}; it is told so when its place is next opened`)
            else this.port.log(`${id} was working when it was cut off by a restart — woken in the background and told so`)
          })
          .catch(() => {})
      }
    }
    await this.readCutOffs(projectPath, true)
  }

  /**
   * Whether a conversation recorded before this module kept a `working` mark was cut off mid-turn:
   * never read by this release (no `cutOff`), never run in the background, its transcript grown in
   * the last half hour, and its last turn not ended.
   */
  private async legacyOf(projectPath: string, id: string, entry: WatchSession): Promise<{ grewAgoMs: number; midTurn: boolean } | null> {
    if (entry.cutOff || entry.background || entry.resumed) return null
    const file = await this.port.transcript(projectPath, id)
    if (!file) return null
    let grewAgoMs: number
    try {
      grewAgoMs = this.port.now() - (await this.port.stat(file)).mtimeMs
    } catch {
      return null
    }
    /* Not read at all when it is older than the window: the rule would say no anyway. */
    if (grewAgoMs > LEGACY_WINDOW) return null
    return { grewAgoMs, midTurn: this.port.midTurn(await this.port.tail(file)) }
  }

  /**
   * Read the transcripts of this project's conversations for background tasks that were cut off or
   * failed, and keep what is found in the record (`cutOff`): each task once, read up to the last one
   * told; told until the person moves the conversation on. A transcript is read again only when it
   * has grown, and only what is newer than the last one told — the first time, the last day of it.
   * Not more often than `CUTOFF_EVERY` unless `now`.
   */
  async readCutOffs(projectPath: string, now = false): Promise<void> {
    if (!now && this.port.now() - this.cutAt < CUTOFF_EVERY) return
    if (!now) this.cutAt = this.port.now()
    const read = this.port.read(projectPath)
    if (!read.ok) return
    const edits = new Map<string, Edit>()
    for (const [id, entry] of Object.entries(read.value.sessions)) {
      /* A conversation the program no longer has is asking nobody anything. */
      if (entry.decision && !(await this.port.settled(projectPath, id))) this.gone.add(`${projectPath}\0${id}`)
      else this.gone.delete(`${projectPath}\0${id}`)
      if (entry.ignored || !this.port.entryOf(read.value, id)) continue
      const since = entry.cutOff?.through ?? this.port.now() - FIRST_LOOK
      const owed = entry.cutOff?.open ?? []
      /* A "resumed after a restart" line still up: it goes once the person is in the conversation. */
      const resumedAt = entry.resumed && !entry.resumed.told ? Date.parse(entry.resumed.at) : Number.NaN
      const pending = owed.length > 0 || Number.isFinite(resumedAt)
      let fresh: CutOff[] = []
      const file = await this.port.transcript(projectPath, id)
      if (file) {
        let stamp = ''
        let grown = 0
        try {
          const said = await this.port.stat(file)
          stamp = `${said.size}@${said.mtimeMs}`
          grown = said.mtimeMs
        } catch {
          if (!pending) continue
        }
        const key = `${projectPath}\0${id}`
        if (stamp && this.cutRead.get(key) !== stamp) {
          this.cutRead.set(key, stamp)
          if (!(entry.cutOff && grown <= since && !pending)) {
            const tail = await this.port.tail(file)
            fresh = this.port.cutOffs(tail).filter((one) => one.at > since)
            this.heardPrompt(id, this.port.lastPrompt(tail))
          }
        } else if (!pending) continue
      } else if (!pending) continue
      const open: CutOff[] = [...owed, ...fresh].slice(-8)
      const latest = open.reduce((most, one) => Math.max(most, one.at), 0)
      const dealt = open.length > 0 && this.engagedAfter(projectPath, id, latest, true)
      const told = Number.isFinite(resumedAt) && this.engagedAfter(projectPath, id, resumedAt, false)
      const next = { through: fresh.reduce((most, one) => Math.max(most, one.at), since), open: dealt ? [] : open }
      const same = JSON.stringify(next) === JSON.stringify(entry.cutOff ?? null)
      if (same && !told) continue
      if (fresh.length) this.port.log(`${id} — ${fresh.map((one) => one.summary).join('; ')}`)
      if (dealt) this.port.log(`${id} was taken up by the person since it was cut off; its Inbox line goes`)
      if (told) this.port.log(`${id} was taken up by the person since it was resumed; its Inbox line goes`)
      edits.set(id, (one) => {
        let edited = false
        if (!same) {
          one.cutOff = next
          edited = true
        }
        if (told && one.resumed && !one.resumed.told) {
          one.resumed.told = true
          edited = true
        }
        return edited
      })
    }
    const written = this.port.markAll(projectPath, edits)
    if (!written.ok) this.port.log(written.error)
    this.recount(projectPath)
  }

  /** The newest prompt the person typed in a conversation, as its record says (`lastPrompt`): kept, the newest few thousand. */
  heardPrompt(id: string, at: number): void {
    if (!Number.isFinite(at) || at <= (this.prompted.get(id) ?? Number.NEGATIVE_INFINITY)) return
    this.prompted.delete(id)
    this.prompted.set(id, at)
    if (this.prompted.size > 4096) this.prompted.delete(this.prompted.keys().next().value!)
  }

  /**
   * Whether the person has been in a conversation since `since`: a prompt in its record after it
   * (`prompted`, where the program's record is read), whichever process the conversation runs in;
   * typing into a terminal of this module that holds it; and, when `working` counts, it going to
   * work later than `ENGAGED_GRACE` after — as a run here, the sweep of what runs elsewhere or the
   * record says. What ends an Inbox line about the conversation that it was there to ask the person
   * to look at. `sent`: only what
   * they sent counts, as the program's record says; what they send in a terminal here is heard by `type`.
   */
  engagedAfter(projectPath: string, id: string, since: number, working: boolean, sent = false): boolean {
    if ((this.prompted.get(id) ?? Number.NEGATIVE_INFINITY) > since) return true
    if (sent) return false
    for (const run of this.port.runs()) {
      if (run.what !== 'session') continue
      if (run.settled !== id && run.id !== id && run.joined?.session !== id) continue
      if (run.typedAt > since) return true
      if (working && run.state === 'working' && run.stateSince > since + ENGAGED_GRACE) return true
    }
    if (!working) return false
    const unviewed = this.unviewed.get(id)
    if (unviewed?.state === 'working' && unviewed.since > since + ENGAGED_GRACE) return true
    const stated = this.port.statedOf(id) ?? (() => {
      const read = this.port.read(projectPath)
      return read.ok ? read.value.sessions[id]?.stated : undefined
    })()
    return stated?.state === 'working' && stated.since > since + ENGAGED_GRACE
  }

  /** The conversations with a kept question that the program no longer has (`readCutOffs`). */
  private readonly gone = new Set<string>()

  /** The Inbox lines of a project's record, read again; said where they changed. */
  recount(projectPath: string): void {
    const read = this.port.read(projectPath)
    const rows = read.ok ? this.port.rows(read.value, projectPath, this.port.now()) : []
    this.extras.set(projectPath, rows.filter(row => {
      const session = /^([^:]+):decision(?::[^:]+)?$/.exec(row.id)?.[1]
      return !session || !this.gone.has(`${projectPath}\0${session}`)
    }))
    this.port.changed()
  }

  /**
   * Keep the record's `working` mark with what a conversation is doing: set when it starts working,
   * gone when its turn ends or it stops for the person. Nothing is said of "no state": that is also
   * what a conversation cut off looks like, and the mark is what tells that apart (`recover`).
   */
  markWorking(projectPath: string, id: string | null, state: State | null, held = true, waking = 0): void {
    if (!id || state === null) return
    /* Only a conversation whose process this module holds can be cut off by this module stopping:
       one running elsewhere runs on in its own process. */
    /* Working, or its turn ended waiting on its own background work in that same process (protocol 2.110.0). */
    const working = keepsCutOffMark({ held, working: state === 'working', waking: state === 'finished' ? waking : 0 })
    /* A question seen is not news until it is asked again: moving on clears the mark (`saw`). */
    const moved = state !== 'needs-you'
    const written = this.port.mark(projectPath, id, (entry) => {
      let looked = moved && entry.looked !== undefined
      if (looked) delete entry.looked
      /* Working or finishing is a turn: kept (the kit's restart state), so that after a restart a conversation
         that is waiting is known to have had one (`hadTurn`), and an empty one is not "needs you". */
      if (moved && !entry.turned) {
        entry.turned = true
        looked = true
      }
      if (working) {
        if (entry.working) return looked
        entry.working = new Date(this.port.now()).toISOString()
        return true
      }
      if (!entry.working) return looked
      delete entry.working
      return true
    })
    if (!written.ok) this.port.log(written.error)
  }

  /** The person has the conversation on screen: its "resumed after a restart" line has been seen, and goes. */
  toldResumed(run: R): void {
    const id = run.settled
    if (!id || run.looking.size === 0) return
    if (!(this.extras.get(run.projectPath) ?? []).some((row) => row.id === `resumed:${id}`)) return
    this.port.mark(run.projectPath, id, (entry) => {
      if (!entry.resumed || entry.resumed.told) return false
      entry.resumed.told = true
      return true
    })
    this.recount(run.projectPath)
  }

  /** Ask now, if something is to be asked about and the clock runs, and then keep the clock. */
  kick(): void {
    if (this.port.every === null || this.watchBusy || !this.due()) return
    if (this.watchTimer) this.watchTimer()
    this.watchTimer = null
    void this.watch().finally(() => this.keepWatching())
  }

  /** Have the next asking due, if there is a view to ask about and none is due or under way. */
  keepWatching(): void {
    const every = this.port.every
    if (every === null || this.watchTimer || this.watchBusy || !this.due()) return
    const wait = this.watchFailed === 0 ? every : Math.min(WATCH_MOST, every * 2 ** Math.min(this.watchFailed, 10))
    this.watchTimer = this.port.schedule(() => {
      this.watchTimer = null
      void this.watch().finally(() => this.keepWatching())
    }, wait)
  }

  /**
   * Ask the program what each background session this module has a view of is doing (the program's
   * list of processes, the port's `running`), and make that the run's state — so that it is said,
   * listed and noticed exactly as a session that reports is.
   *
   * Its state is asked, on a clock, for as long as there is a view open, and the clock stops with the
   * last one. One asking at a time. A failed asking changes nothing, waits longer before the next, and
   * is logged once until one works. A session the program no longer lists has no state that still
   * holds.
   */
  async watch(): Promise<void> {
    if (this.watchBusy || (this.views().length === 0 && this.projects.size === 0)) return
    this.watchBusy = true
    try {
      /* When it was asked, not when it answered: a line sent while the asking was under way is not taken by what it says. */
      const asked = this.port.now()
      const running = await this.port.running()
      if (!running.known) {
        if (this.watchFailed === 0) this.port.log(`could not ask what the background sessions are doing (${running.why === 'too-old' ? 'this copy cannot be asked which process holds a conversation' : 'the asking failed'}) — asking less often until it works`)
        this.watchFailed += 1
        return
      }
      if (this.watchFailed > 0) this.port.log('asking what the background sessions are doing works again')
      this.watchFailed = 0
      for (const run of this.views()) {
        /* By its handle as well: a background session can be the same job on a new conversation. */
        const handle = run.joined!.handle
        const listed = running.active.find((one) => one.kind === 'background' && (one.session === run.joined!.session || (handle !== null && one.handle === handle)))
        if (listed && listed.session !== run.joined!.session) await this.movedOn(run, listed, running)
        this.port.placed(run, listed ?? null, asked)
        this.port.become(run, listed?.state ?? null)
      }
      /* Where each session this module runs in a terminal of its own is: by its process. */
      for (const run of this.port.runs()) {
        if (run.what !== 'session' || run.ended || run.joined) continue
        const listed = running.active.find((one) => one.pid !== null && one.pid === run.pty.pid)
        if (listed) this.port.placed(run, listed, asked)
      }
      await this.see(running)
      /* Every watched project on the same clock: each one asked on its own would be held back by the one before it. */
      if (this.projects.size > 0 && this.port.now() - this.cutAt >= CUTOFF_EVERY) {
        this.cutAt = this.port.now()
        for (const projectPath of this.projects) await this.readCutOffs(projectPath, true).catch(() => {})
      }
    } finally {
      this.watchBusy = false
    }
  }

  /**
   * The background sessions of every watched project's places that no run here is a view of, from
   * what the program says is running and each project's `places.json` — and nothing else. A place's
   * session is followed to where its conversation is now (the port's `heads`), since a program may
   * carry a conversation on under a new id. A session listed under several places is said once, under
   * the place whose `current` it is, else the first place that lists it. A change of state is said to
   * every follower, and a turn that ended or stopped for the person is noticed as a view's is; one
   * first seen in a state is listed and not noticed, since when it got there is not known.
   */
  private async see(running: Extract<Running<ActiveOf<R>>, { known: true }>): Promise<void> {
    const background = new Map(running.active.filter((one) => one.kind === 'background').map((one) => [one.session, one]))
    const mine = new Set<string>()
    for (const run of this.port.runs()) {
      if (run.what !== 'session' || run.ended) continue
      mine.add(run.id)
      if (run.settled) mine.add(run.settled)
      if (run.joined) mine.add(run.joined.session)
    }
    const next = new Map<string, Unviewed>()
    if (background.size > 0) {
      for (const projectPath of this.projects) {
        const read = this.port.read(projectPath)
        if (!read.ok) continue
        const places = read.value
        const entries = Object.entries(places.places).sort(([a], [b]) => a.localeCompare(b))
        if (entries.length === 0) continue
        const heads = await this.headsOf(projectPath, places, running)
        /* The place whose current session it is first, then every other place that lists it. */
        const claims: [WatchPlace, string][] = [
          ...entries.flatMap(([, entry]) => (entry.current ? [[entry, entry.current] as [WatchPlace, string]] : [])),
          ...entries.flatMap(([, entry]) => entry.sessions.map((id) => [entry, id] as [WatchPlace, string])),
        ]
        for (const [entry, id] of claims) {
          const head = heads.get(id) ?? id
          const listed = background.get(head)
          if (!listed || mine.has(head) || next.has(head)) continue
          const was = this.unviewed.get(head)
          /* One that waits with no process behind it holds no question any more. */
          const state = listed.state === 'needs-you' && listed.pid === null ? null : (listed.state ?? null)
          next.set(head, {
            session: head,
            projectPath,
            at: placeOf(entry),
            label: listed.name || places.sessions[head]?.label || places.sessions[id]?.label || '',
            state,
            since: state === null ? (was && was.state === null ? was.since : this.port.now()) : this.port.entered(projectPath, head, state),
            /* Had a turn as the record keeps it (the kit's restart state), or is called something: something was said in it. */
            turned: Boolean(places.sessions[head]?.turned || places.sessions[head]?.label || places.sessions[id]?.label),
            ...(state === 'needs-you' && places.sessions[head]?.looked ? { seen: true } : {}),
          })
        }
      }
    }
    const before = new Map(this.unviewed)
    const gone = [...before.values()].filter((one) => !next.has(one.session))
    const moved = [...next.values()].filter((one) => (before.has(one.session) ? before.get(one.session)!.state !== one.state : one.state !== null))
    this.unviewed.clear()
    for (const [id, one] of next) this.unviewed.set(id, one)
    for (const one of gone) if (!mine.has(one.session)) this.announce({ session: one.session, state: null, since: this.port.now() })
    for (const one of moved) {
      this.markWorking(one.projectPath, one.session, one.state, false)
      this.announce({ session: one.session, state: one.state, since: one.since })
      if (before.has(one.session)) this.port.noticeOf(one)
    }
    /* Said only where the list differs from what a follower was last handed (`changed`). */
    this.port.changed()
  }

  /**
   * Where each session `places` names is now (the port's `heads`): asked of the program's records
   * once, and kept until the record or what is running changes — a conversation is carried on only
   * by a process starting on it, which changes what is running.
   */
  private async headsOf(projectPath: string, places: P, running: Extract<Running<ActiveOf<R>>, { known: true }>): Promise<Map<string, string>> {
    const ids = this.port.idsOf(places)
    const live = new Set<string>(running.active.map((one) => one.session))
    for (const run of this.port.runs()) if (run.settled) live.add(run.settled)
    const stamp = JSON.stringify([ids, [...live].sort()])
    const kept = this.heads.get(projectPath)
    if (kept?.stamp === stamp) return kept.heads
    const heads = await this.port.heads(projectPath, ids, live)
    this.heads.set(projectPath, { stamp, heads })
    return heads
  }

  /** Say a session's state to every page following: one this module has no run for. */
  private announce(stated: Stated): void {
    this.port.say(stated)
  }

  /**
   * A background session this run is a view of is on another conversation now: the program started
   * a new one in the same job (the handle stays; the session id is new). Recorded as the place's
   * session, as for a session in a terminal here; the conversation it left stays listed, and can be
   * opened again.
   */
  private async movedOn(run: R, listed: ActiveOf<R>, running?: Running<ActiveOf<R>>): Promise<void> {
    if (!(await this.port.settled(run.projectPath, listed.session))) return
    if (run.joined) run.joined = { ...listed, handle: listed.handle ?? run.joined.handle }
    await this.port.moveTo(run, listed.session, running)
  }

  /** The projects this server has been told of (by a page, an open or a report), resolved. */
  knownProjects(): string[] {
    return [...this.projects]
  }
}

/** A start that was refused, not a run. */
const refused = (woke: object): woke is Refusal => 'code' in woke

/** Standard background watch for modules that follow recorded session heads. */
export function sessionWatch<R extends WatchedRun, P extends WatchRecord, S extends { id: string }>(
  port: Omit<WatchPort<R, P>, 'schedule' | 'followed' | 'say' | 'heads' | 'located' | 'settled' | 'rows' | 'runs' | 'statedOf'> & {
    runs: ReadonlyMap<string, R>
    followers: ReadonlySet<{ state(stated: Stated): void }>
    toldAdopted: { delete(session: string): void }
    stated: ReadonlyMap<string, { state: State; since: number }>
    program: {
      find(): { file: string | null }
      settled(project: string, id: string, wait: number): Promise<string | null>
      sessions(project: string, ids: string[]): Promise<S[]>
    }
    headOf(id: string, records: ReadonlyMap<string, S>, live: ReadonlySet<string>): string
    learnTitles(record: P, project: string): void
    titles: ReadonlyMap<string, string>
    recordRows(record: P, project: string, now: number, titles: ReadonlyMap<string, string>): ActivityRow[]
  },
): WatchPort<R, P> {
  const { runs, followers, toldAdopted, stated, program, headOf, learnTitles, titles, recordRows, ...rest } = port
  return {
    ...rest,
    schedule: (run, ms) => {
      const timer = setTimeout(run, ms)
      timer.unref?.()
      return () => clearTimeout(timer)
    },
    runs: () => runs.values(),
    followed: () => followers.size,
    say: (one) => {
      if (one.state === 'working') toldAdopted.delete(one.session)
      for (const follower of followers) follower.state(one)
    },
    statedOf: id => stated.get(id),
    located: () => program.find().file,
    settled: (project, id) => program.settled(project, id, 0),
    heads: async (project, ids, live) => {
      const held = new Map((await program.sessions(project, ids)).map(one => [one.id, one]))
      return new Map(ids.map(id => [id, headOf(id, held, live)]))
    },
    rows: (record, project, now) => {
      learnTitles(record, project)
      return recordRows(record, project, now, titles)
    },
  }
}
