import { conversationNotes } from './context-place.js'
import type { BetweenTools } from '../serve/between-tools.js'
import { type WorkQueue, NOTICE_LIMITS, type BoardTold, type NotesTold, type SpaceNode, type PlacedGuard } from 'kehikot-module-protocol'
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { NamedPlace } from '../run/place.js'

export interface Started {
  projectPath: string
  projectId: string | null
  place: NamedPlace
  /** A task the host started with no place (Jalez/kehikko#827): filed as listed there, never as its home or own. */
  placeless?: true
}

export interface HistoryNeeds<Program, Request, Answer> {
  program: Program
  startedOf(token: string): Started | null
  host(asked: Request): Promise<Answer | null>
  doorsOf(token: string): string[] | null
  toldFile(token: string): string
  told(projectPath: string, assigned?: { key: string; session: string }): void
  log(line: string): void
  spacesTree?(projectPath: string): Promise<readonly SpaceNode[] | null>
  kitOf?(token: string): string | null
  later?(run: () => void, ms: number): void
  keepGuards?(token: string, guards: PlacedGuard[]): void
}

export interface PromptNeeds<Program, Request, Answer> extends HistoryNeeds<Program, Request, Answer> {
  current?(): boolean
  keptGuards?(token: string): { at: number; guards: PlacedGuard[] } | null
  workQueue?(): Promise<WorkQueue | null>
  boot?: string
  between?: BetweenTools
}

export type ContextEvent = 'SessionStart' | 'UserPromptSubmit' | 'SubagentStart' | 'PostToolUse'
export const EVENTS: readonly ContextEvent[] = ['SessionStart', 'UserPromptSubmit', 'SubagentStart', 'PostToolUse']

export interface HookAnswer {
  hookSpecificOutput: { hookEventName: ContextEvent; additionalContext: string }
}

export const FILE_TRIES = 10
export const FILE_EVERY = 500

export interface Told extends NotesTold {
  said?: Said
}

/** The words a conversation was told: the last full notes, and each change told at a prompt after them. */
export interface Said {
  start: { at: number; text: string }
  changes: { at: number; text: string }[]
}

/** How many changes after the last full notes are kept to show. */
export const SAID_CHANGES = 20

export function readTold(file: string): Told | null {
  return readHistory(() => readFileSync(file, 'utf8'))
}

/** A provider may keep the most recent text in memory until its pending write completes. */
export function readHistory(read: () => string): Told | null {
  try {
    const said = JSON.parse(read()) as { key?: unknown; version?: unknown; modules?: unknown; absent?: unknown; names?: unknown; said?: unknown; kehikkoSkills?: unknown; lines?: unknown; act?: unknown; versions?: unknown; host?: unknown; board?: unknown }
    const ids = (list: unknown): string[] | null => (Array.isArray(list) ? list.filter((one): one is string => typeof one === 'string') : null)
    const names = said.names && typeof said.names === 'object' && !Array.isArray(said.names) ? Object.fromEntries(Object.entries(said.names).filter((pair): pair is [string, string] => typeof pair[1] === 'string')) : undefined
    return {
      key: typeof said.key === 'string' ? said.key : null,
      /* A record kept before the notes had a version has none: the protocol reads that as the old wording, so the full new notes are said once. */
      ...(typeof said.version === 'number' && Number.isFinite(said.version) ? { version: said.version } : {}),
      modules: ids(said.modules),
      ...(said.absent !== undefined ? { absent: ids(said.absent) } : {}),
      ...(names ? { names } : {}),
      ...(marks(said.kehikkoSkills) ? { kehikkoSkills: marks(said.kehikkoSkills)! } : {}),
      /* What each module said to agents, and the versions told (protocol 2.50.0, 2.62.0): kept, or a reworded line or an update is never told. */
      ...(marks(said.lines) ? { lines: marks(said.lines)! } : {}),
      ...(typeof said.act === 'boolean' ? { act: said.act } : {}),
      ...(marks(said.versions) ? { versions: marks(said.versions)! } : {}),
      ...(typeof said.host === 'string' ? { host: said.host } : {}),
      /* What it was told of the notice board (protocol 2.114.0): kept, or the whole board is said again at every prompt. */
      ...(boardToldOf(said.board) ? { board: boardToldOf(said.board)! } : {}),
      ...(saidOf(said.said) ? { said: saidOf(said.said)! } : {}),
    }
  } catch {
    return null
  }
}

function marks(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  return Object.fromEntries(Object.entries(raw).filter((pair): pair is [string, string] => typeof pair[1] === 'string').slice(0, 64))
}

/** What a conversation was told of the notice board (the protocol's `BoardTold`): each notice's `rev` by id, the overlaps, the notices it was warned of. Null when none was kept. */
export function boardToldOf(raw: unknown): BoardTold | null {
  const it = raw as { notices?: unknown; overlaps?: unknown; warned?: unknown } | null
  if (!it || typeof it !== 'object' || !it.notices || typeof it.notices !== 'object' || Array.isArray(it.notices)) return null
  return {
    notices: Object.fromEntries(Object.entries(it.notices).filter((pair): pair is [string, number] => Number.isInteger(pair[1]))),
    overlaps: Array.isArray(it.overlaps) ? it.overlaps.filter((one): one is string => typeof one === 'string') : [],
    warned: Array.isArray(it.warned) ? it.warned.filter((one): one is number => Number.isInteger(one) && one >= 1).slice(-NOTICE_LIMITS.WARNED) : [],
  }
}

const text = (one: unknown): { at: number; text: string } | null => {
  const it = one as { at?: unknown; text?: unknown } | null
  return it && typeof it.at === 'number' && typeof it.text === 'string' ? { at: it.at, text: it.text } : null
}

function saidOf(raw: unknown): Said | null {
  const it = raw as { start?: unknown; changes?: unknown } | null
  const start = it ? text(it.start) : null
  if (!start) return null
  return { start, changes: Array.isArray(it!.changes) ? it!.changes.flatMap((one) => text(one) ?? []).slice(-SAID_CHANGES) : [] }
}

/** What the conversation behind a token was last told, in words, to show the person; null when nothing is kept. */
export function toldWords(file: string): Said | null {
  return readTold(file)?.said ?? null
}

export function writeTold(file: string, told: Told): void {
  try {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    chmodSync(dirname(file), 0o700)
    const temporary = `${file}.${process.pid}.tmp`
    writeFileSync(temporary, JSON.stringify(told), { mode: 0o600 })
    renameSync(temporary, file)
  } catch {
    /* Not kept: the next prompt says it again, which is the most that costs. */
  }
}

/** Only the conversation's own notes enter history. A restart warning is delivered once, separately. */
export function deliverContext(input: {
  event: ContextEvent
  notes: { kind: string | null; told: NotesTold }
  file: string
  told: Told | null
  text: string
  note: string | null
  catalog(): string | null
  current?(): boolean
}): HookAnswer | null {
  const { event, notes, file, told, note } = input
  let text = input.text
  if (notes.kind === 'start') {
    const catalog = input.catalog()
    if (catalog) text = `${text}\n\n${catalog}`
  }
  const at = Date.now()
  const said: Said = notes.kind === 'start' || !told?.said
    ? { start: { at, text }, changes: [] }
    : { start: told.said.start, changes: [...told.said.changes, { at, text }].slice(-SAID_CHANGES) }
  if (input.current?.() === false) return null
  writeTold(file, { ...notes.told, said })
  return { hookSpecificOutput: { hookEventName: event, additionalContext: note ? `${text}\n\n${note}` : text } }
}

/** Read the history and skill list for this token only, then mark the restart for this same session. */
export function promptNotes<L>(input: Omit<Parameters<typeof conversationNotes>[0], 'told' | 'held'> & {
  needs: { toldFile(token: string): string; kitOf?(token: string): string | null; boot?: string }
  kitSkills(dir: string): L[]
  held(listed: L[]): string[]
  restartedSince(file: string, boot: string): boolean
  boot: string
}) {
  const { needs, token } = input
  const file = needs.toldFile(token)
  const told = readTold(file)
  const kit = needs.kitOf?.(token) ?? null
  const listed = kit ? input.kitSkills(kit) : null
  const notes = conversationNotes({ ...input, told, held: () => listed ? input.held(listed) : null })
  const restarted = input.restartedSince(join(dirname(file), 'boot'), needs.boot ?? input.boot)
  return { file, told, listed, notes, restarted }
}
