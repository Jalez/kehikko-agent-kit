/**
 * A conversation's turns in its step's record (protocol 2.124.0, `record.add`): what the person said as a
 * `said` row, what the agent did as a `did` row, one line each, for a conversation started for a step.
 *
 * The same way in every agent module. What differs is passed in:
 *
 *  - when a turn ends: the module hears it by its own means (its program's `Stop`, its own event), and
 *    hands over the `TurnEnd` it already made for the Inbox (`turnEnd`). The `did` row is said from
 *    that alone: what the agent declared with `tell_finished` (its own few words), or how the turn ended.
 *    Never a transcript, never a tool's output.
 *  - the person's words: the latest prompt as the program's own record says it, when the module reads
 *    one; `null` when its program keeps none the module can read. Then there is no `said` row, and the
 *    record still has the agent's line for every turn.
 *  - the step: what the HOST's place answer says the conversation was started for (`placeOf`, from the
 *    host's own record of the start), never the module's record alone. No step, no row.
 *  - `record.add` itself (`add`): the module's server asks the host, with the conversation's place token,
 *    so the host stamps the conversation and adds the row only to that token's own step.
 *
 * Summaries, never transcripts: one line of at most `RECORD_LINE` characters, with nothing hidden in it;
 * `more` holds at most a few further lines. An address is left out (a row never carries one), and so is a
 * folder outside the project (one inside it is said relative to it), and anything that looks like a key,
 * a token or a password.
 *
 * Throttled: rows are added when a turn ends, one `said` and one `did` per turn. Turns that end within
 * `gapMs` of the last ones added are held and added together when the gap has passed: the latest end is
 * the line, the earlier ones go under it. So a burst — a turn sent back, background work waking the
 * conversation again and again — is one row, never a row per event.
 *
 * An older host, one that does not answer `record.add`: nothing is said and nothing fails; it is not
 * asked again for `OLDER_HOST_MS`. A step the host no longer knows, or a token it will not take for the
 * step, ends that conversation's rows. A host that does not answer drops that turn's rows: nothing is
 * retried.
 *
 * Pure apart from the clock and a timer, both of which may be passed in. No program in it.
 */
import { DECISION_EVENT, plainWords, REFUSED_EVENT, RESEARCH_COMPLETE_EVENT, STALLED_EVENT, type TurnEnd } from 'kehikot-module-protocol'
import type { askHost, hostPlace } from 'kehikot-module-protocol/serve'

/** The longest `text` of a row: the protocol's `LIMITS.RECORD_TEXT` (2.124.0), spelled here because this package's floor is older. */
export const RECORD_LINE = 200
/** How many further lines `more` holds at most. */
export const MORE_LINES = 3
/** Turns ending closer together than this are added as one (`TurnRecorder`). */
export const TURN_GAP_MS = 10_000
/** How long an older host is left unasked once it said it does not answer `record.add`. */
export const OLDER_HOST_MS = 60 * 60_000

/** A step as the protocol keys one (`taskStepSchema`). */
export interface RecordStep {
  module: string
  epic: string
  id: string
}

/** What a row says: the protocol's `recordEntrySchema`, as far as a turn fills it. */
export interface TurnEntry {
  kind: 'said' | 'did'
  text: string
  more?: string
  person?: true
}

/** What `record.add` came to, in the shape `askHost` answers it. */
export type RecordAsked =
  | { ok: true; data: { outcome: 'added' | 'unknown' | 'declined'; id?: string | null; why?: string } }
  | { ok: false; why: string; reason?: string; declined?: string }

/* ------------------------------------------------------------------ the words */

const URL_LIKE = /\b[a-z][a-z0-9+.-]*:\/\/[^\s<>"'`]+|\bwww\.[^\s<>"'`]+/gi
const SECRETS: readonly RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{16,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bglpat-[A-Za-z0-9_-]{16,}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z_-]{30,}/g,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/g,
]
/** `password=…`, `token: …`, `API_KEY=…`: the name stays, the value goes. */
const NAMED_SECRET = /\b((?:[A-Za-z0-9]+[_-])*(?:password|passwd|passphrase|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|credentials?|auth))(\s*[:=]\s*)("[^"]*"|'[^']*'|\S+)/gi
/** A long run of letters and digits together, with at least four digits: a key, a token, a hash of one. */
const LONG_RUN = /[A-Za-z0-9+_=]{32,}/g
/** A folder: `~/…`, or an absolute path of two parts or more. */
const FOLDER = /(?<![\w.:/~-])(?:~(?=\/)|\/(?=[\w.@+-]+\/))(?:\/?[\w.@+~-]+)+\/?/g
const WINDOWS_FOLDER = /\b[A-Za-z]:\\[^\s"'`<>|]*/g

/**
 * Text made fit to be told: no address, no folder outside `project` (one inside it is said relative to
 * it), nothing that looks like a secret. Line breaks are kept; `summaryLine` makes it one line.
 */
export function redact(text: string, project: string | null = null): string {
  let out = plainWords(text)
  for (const pattern of SECRETS) out = out.replace(pattern, '[secret]')
  out = out.replace(NAMED_SECRET, (_all, name: string, sep: string) => `${name}${sep}[secret]`)
  out = out.replace(URL_LIKE, '[link]')
  const root = project ? project.replace(/\/+$/, '') : ''
  if (root.startsWith('/') && root.length > 1) {
    const at = root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out = out.replace(new RegExp(`${at}/(?=[\\w.@+~-])`, 'g'), '').replace(new RegExp(`${at}(?![\\w.@+~/-])`, 'g'), '.')
  }
  out = out.replace(FOLDER, '…').replace(WINDOWS_FOLDER, '…')
  out = out.replace(LONG_RUN, (run) => ((run.match(/[0-9]/g)?.length ?? 0) >= 4 && /[A-Za-z]/.test(run) ? '[secret]' : run))
  return out
}

/** Cut to at most `most` characters, at a word where one is near, with `…`; never half a character. */
function clip(text: string, most: number): string {
  if (text.length <= most) return text
  let cut = text.slice(0, most - 1)
  const space = cut.lastIndexOf(' ')
  if (space > most * 0.6) cut = cut.slice(0, space)
  return `${plainWords(cut).trimEnd()}…`
}

/** One line as a row takes it: whitespace runs made one space, at most `most` characters. Empty for none. */
function oneLine(text: string, most: number): string {
  return clip(text.replace(/\s+/g, ' ').trim(), most)
}

/** The lines of a text that have words, each made fit. */
function linesOf(text: string, project: string | null): string[] {
  return redact(text, project)
    .split('\n')
    .map((line) => oneLine(line, RECORD_LINE))
    .filter(Boolean)
}

/** A summary line of what somebody said or did: its first line with words, made fit (`redact`), at most `RECORD_LINE`. Empty for none. */
export function summaryLine(text: string, project: string | null = null): string {
  return linesOf(text, project)[0] ?? ''
}

/** The person's words as a `said` row: the first line, and at most `MORE_LINES` more under it. Null when there are none. */
export function saidEntry(words: string | null | undefined, project: string | null = null): TurnEntry | null {
  if (typeof words !== 'string') return null
  const [first, ...rest] = linesOf(words, project)
  if (!first) return null
  const more = rest.slice(0, MORE_LINES)
  const cut = rest.length > MORE_LINES ? [...more, '…'] : more
  return { kind: 'said', text: first, ...(cut.length ? { more: cut.join('\n') } : {}), person: true }
}

/** What the agent's turn came to, in one line: what it declared it finished, the question it asked, or how it ended. */
export function didLine(end: Pick<TurnEnd, 'event' | 'label' | 'detail'>, project: string | null = null): string {
  const label = end.label ? summaryLine(end.label, project) : ''
  const said = (() => {
    if (end.event === DECISION_EVENT) return label ? `Asked you to decide: ${label}` : 'Asked you to decide'
    if (end.event === RESEARCH_COMPLETE_EVENT) return label ? `Research complete: ${label}` : 'Research complete'
    if (end.event === REFUSED_EVENT) return label ? `Action refused: ${label}` : 'An action was refused'
    if (end.event === STALLED_EVENT) return 'Stopped without finishing or asking'
    if (label) return `Finished: ${label}`
    const detail = summaryLine(end.detail || 'turn ended', project)
    return detail.charAt(0).toUpperCase() + detail.slice(1)
  })()
  return oneLine(said, RECORD_LINE)
}

/** The agent's turn as a `did` row. */
export function didEntry(end: Pick<TurnEnd, 'event' | 'label' | 'detail'>, project: string | null = null): TurnEntry {
  return { kind: 'did', text: didLine(end, project) }
}

/* ------------------------------------------------------------------ the recorder */

/** A place as the host answers it for a token, as far as the record needs: its project folder and its step. */
export interface TurnPlace {
  project: string
  step: RecordStep | null
}

export interface TurnRecorderOptions {
  /**
   * The place the HOST says the token's conversation is at (`hostPlace` of `/serve`): `step` is from its
   * own record of the start. Null when no host answered.
   */
  placeOf(token: string): Promise<TurnPlace | null>
  /** `record.add` with these params, about this project, as the module's server asks it (`askHost`). Never throws. */
  add(project: string, params: Record<string, unknown>): Promise<RecordAsked>
  now?: () => number
  gapMs?: number
  /** Timers, for a test. */
  later?: (run: () => void, ms: number) => unknown
  cancel?: (timer: unknown) => void
}

/** A turn that ended, as the module heard it. */
export interface TurnHeard {
  /** The conversation's place token: the authority the host adds the row by. */
  token: string
  /** How the turn ended, as `turnEnd` said it for the Inbox. */
  end: Pick<TurnEnd, 'event' | 'label' | 'detail'>
  /**
   * The person's latest words in the conversation, as the program's own record says them; null when the
   * module cannot read them. A function is read only when the rows are added, and only for a conversation
   * that has a step: a conversation started for none costs no read.
   */
  words?: string | null | (() => Promise<string | null>)
}

interface Held {
  token: string
  words: string[]
  /** The latest way to read the words, read when the rows are added. */
  read: (() => Promise<string | null>) | null
  ends: Array<Pick<TurnEnd, 'event' | 'label' | 'detail'>>
}

interface Conversation {
  token: string
  /** The words the last `said` row was made of: the same words at the next turn's end are not said again. */
  lastWords: string | null
  held: Held | null
  /** When rows were last added (or tried), ms. */
  lastAt: number
  timer: unknown
  /** The host will take no more rows for it: no step, a step it no longer knows, or a token it would not take. */
  done: boolean
  /** A flush under way: what ends meanwhile is held for the next. */
  busy: Promise<void> | null
}

/** The most conversations remembered at once; the oldest is forgotten first. */
const MOST_CONVERSATIONS = 512

/**
 * Adds each turn of a conversation started for a step to that step's record. One per module process;
 * `turn` when a turn ends, `forget` when the conversation's run ends. Never throws, never waits on the
 * caller.
 */
export class TurnRecorder {
  private readonly conversations = new Map<string, Conversation>()
  private readonly places = new Map<string, TurnPlace>()
  private olderUntil = 0
  private readonly now: () => number
  private readonly gap: number
  private readonly later: (run: () => void, ms: number) => unknown
  private readonly cancel: (timer: unknown) => void

  constructor(private readonly options: TurnRecorderOptions) {
    this.now = options.now ?? Date.now
    this.gap = options.gapMs ?? TURN_GAP_MS
    this.later =
      options.later ??
      ((run, ms) => {
        const timer = setTimeout(run, ms)
        ;(timer as { unref?: () => void }).unref?.()
        return timer
      })
    this.cancel = options.cancel ?? ((timer) => clearTimeout(timer as ReturnType<typeof setTimeout>))
  }

  /** A turn of `conversation` ended. Its rows are added now, or with the next ones after the gap. */
  turn(conversation: string, heard: TurnHeard): void {
    if (this.now() < this.olderUntil) return
    let one = this.conversations.get(conversation)
    if (one && one.token !== heard.token) {
      this.drop(conversation)
      one = undefined
    }
    if (!one) {
      one = { token: heard.token, lastWords: null, held: null, lastAt: Number.NEGATIVE_INFINITY, timer: null, done: false, busy: null }
      this.conversations.set(conversation, one)
      while (this.conversations.size > MOST_CONVERSATIONS) this.drop(this.conversations.keys().next().value!)
    }
    if (one.done) return
    const held = (one.held ??= { token: heard.token, words: [], read: null, ends: [] })
    if (typeof heard.words === 'function') held.read = heard.words
    else this.hear(one, held, heard.words)
    held.ends.push(heard.end)
    this.schedule(conversation, one)
  }

  /** The conversation's run ended: what is held is added now, and it is forgotten. */
  async forget(conversation: string): Promise<void> {
    const one = this.conversations.get(conversation)
    if (!one) return
    if (one.timer !== null) this.cancel(one.timer)
    one.timer = null
    if (this.conversations.get(conversation) === one) this.conversations.delete(conversation)
    await one.busy
    if (one.held && !one.done) await this.flush(conversation, one)
  }

  /** Everything held is added now (a test, or the process stopping). */
  async settle(): Promise<void> {
    for (const [conversation, one] of [...this.conversations]) {
      if (one.timer !== null) this.cancel(one.timer)
      one.timer = null
      await one.busy
      if (one.timer !== null) this.cancel(one.timer)
      one.timer = null
      if (one.held && !one.done) await this.flush(conversation, one)
    }
  }

  /** Words heard, unless they are the ones said last or already held. */
  private hear(one: Conversation, held: Held, words: string | null | undefined): void {
    const said = typeof words === 'string' ? words.trim() : ''
    if (said && said !== one.lastWords && !held.words.includes(said)) held.words.push(said)
  }

  private drop(conversation: string): void {
    const one = this.conversations.get(conversation)
    if (one?.timer != null) this.cancel(one.timer)
    this.conversations.delete(conversation)
  }

  private schedule(conversation: string, one: Conversation): void {
    if (one.timer !== null || one.busy) return
    const wait = one.lastAt + this.gap - this.now()
    if (wait <= 0) {
      void this.flush(conversation, one)
      return
    }
    one.timer = this.later(() => {
      one.timer = null
      if (this.conversations.get(conversation) === one) void this.flush(conversation, one)
    }, wait)
  }

  private flush(conversation: string, one: Conversation): Promise<void> {
    const held = one.held
    if (!held) return Promise.resolve()
    one.held = null
    one.lastAt = this.now()
    const run = this.add(one, held).catch(() => {
      /* Never thrown at the module: a turn's rows are not worth a failure. */
    })
    one.busy = run.finally(() => {
      one.busy = null
      /* What ended while these were being added waits its own gap. */
      if (one.held && !one.done && this.conversations.get(conversation) === one) this.schedule(conversation, one)
    })
    return one.busy
  }

  private async add(one: Conversation, held: Held): Promise<void> {
    const place = await this.placeOf(held.token)
    if (!place) return
    if (!place.step) {
      one.done = true
      return
    }
    if (held.read) this.hear(one, held, await held.read().catch(() => null))
    const entries: TurnEntry[] = []
    const firsts = held.words.map((words) => summaryLine(words, place.project)).filter(Boolean)
    /* One prompt: its first line, a few more under it. Several in one burst: each one's first line, the first on top. */
    const said =
      firsts.length > 1
        ? { kind: 'said' as const, text: firsts[0]!, more: [...firsts.slice(1, 1 + MORE_LINES), ...(firsts.length > 1 + MORE_LINES ? ['…'] : [])].join('\n'), person: true as const }
        : saidEntry(held.words[0], place.project)
    if (said) entries.push(said)
    if (held.words.length) one.lastWords = held.words[held.words.length - 1]!
    const last = held.ends[held.ends.length - 1]
    if (last) {
      const did = didEntry(last, place.project)
      const earlier = held.ends.slice(0, -1).map((end) => didLine(end, place.project))
      const under = earlier.slice(-MORE_LINES)
      entries.push(under.length ? { ...did, more: under.join('\n') } : did)
    }
    for (const entry of entries) {
      const asked = await this.options.add(place.project, { step: place.step, token: held.token, ...entry })
      if (asked.ok) {
        if (asked.data.outcome !== 'added') {
          one.done = true
          return
        }
        continue
      }
      if (asked.declined === 'host-too-old' || asked.reason === 'unknown-method') this.olderUntil = this.now() + OLDER_HOST_MS
      return
    }
  }

  /** The host's place for a token. A step is the start's, never added later, so one answer is kept. */
  private async placeOf(token: string): Promise<TurnPlace | null> {
    const kept = this.places.get(token)
    if (kept) return kept
    const place = await this.options.placeOf(token).catch(() => null)
    if (!place) return null
    this.places.set(token, place)
    while (this.places.size > MOST_CONVERSATIONS) this.places.delete(this.places.keys().next().value!)
    return place
  }
}

/* ------------------------------------------------------------------ a module's recorder */

/** What `stepRecorder` asks of the module: its id, and the protocol's two host calls, from the module's own import. */
export interface StepHost {
  module: string
  hostPlace: typeof hostPlace
  askHost: typeof askHost
}

/**
 * A conversation started for a step adds each of its turns to that step's record (protocol 2.124.0,
 * `record.add`), the same way in every agent module: the person's words as a `said` row where the module
 * can read them from its program's own record, and what the agent's turn came to as a `did` row, from the
 * turn's end the module already says in the Inbox. One summary line each, never a transcript or a tool's
 * output; throttled, so a burst is one row per turn.
 *
 * The step is what the HOST's place answer says for the conversation's token (`hostPlace`, from its own
 * record of the start); the row goes with that token, so the host adds it only to that step. An older
 * host that does not answer `record.add` is not told anything and nothing fails. `env` and `fetch` are
 * for a test; the host's address is otherwise the module's environment, read by the protocol.
 */
export function stepRecorder(host: StepHost, options: { env?: Record<string, string | undefined>; fetch?: typeof globalThis.fetch } & Partial<Pick<TurnRecorderOptions, 'now' | 'gapMs' | 'later' | 'cancel'>> = {}): TurnRecorder {
  const { env, fetch, ...rest } = options
  return new TurnRecorder({
    ...rest,
    placeOf: async (token) => {
      const place = await host.hostPlace(token, { ...(env ? { env } : {}), ...(fetch ? { fetch } : {}) })
      return place ? { project: place.project, step: place.step ?? null } : null
    },
    add: (project, params) => host.askHost('record.add', params, { module: host.module, project, ...(env ? { env } : {}), ...(fetch ? { fetch } : {}) }),
  })
}
