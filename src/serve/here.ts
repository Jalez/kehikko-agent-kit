import { placeTokenLine } from 'kehikot-module-protocol'

import { isKehikkoKey } from '../page/place.js'

/**
 * The module's "here" command (`/kehikot-here`, or however the program spells a command): a person types it
 * in a conversation, and that conversation is assigned to the kehikko they have on screen. The answer, and
 * what it writes, are the same in every agent module; what is the program's is passed in (`HerePort`):
 *
 * - its words: the program's name, a container of it, its command, and what is said when it cannot be
 *   shown that the conversation is real;
 * - `where`: where the conversation runs, as the program says, or the evidence the module has instead.
 *   Anything on this machine can reach the module's door, so the id is a claim: it is believed only as far
 *   as `where` finds it;
 * - the record: the place record's own reads and writes, at the module's paths.
 *
 * The target is never guessed: the place a framed page of the module has on screen in that project, with a
 * container of it on the open kehikko (`showingIn`). None, or more than one, is said with the kehikot to
 * choose from (`kehikko: <key>`), and nothing is written. What it can do is what "Assign here" in the
 * container does: file one conversation under one place of its own project, and make it that place's own
 * when it had none or `own` was said. `off` alone is the container's "Disconnect this conversation", for
 * a conversation on screen in none. It starts, ends and types nothing.
 */

/** What answers start with, so the command can tell the module's answer from anything else on the port. */
export const SAID = 'Kehikot:'

type Result<T> = { ok: true; value: T } | { ok: false; error: string }

/** A place of the record, as far as this reads it: its kehikko and the conversations it lists. */
export interface HereEntry {
  kehikko: { key?: string; id?: number; name?: string } | null
  sessions: readonly string[]
}

/** The place record, as far as this reads it. */
export interface HereRecord<E extends HereEntry = HereEntry> {
  places: Record<string, E>
  sessions: Record<string, { label?: string } | undefined>
}

/** What the module says in its program's words. */
export interface HereWords {
  /** The command as a person types it: `/kehikot-here`. */
  command: string
  /** A conversation of the program, with its article: “a <program> conversation”. */
  aConversation: string
  /** A container of the module, with its article: “a <program> container”. */
  aContainer: string
  /** Why nothing could be done when `where` found nothing, without the end: “… does not list this conversation as running”. */
  notFound: string
}

/** A place, as far as this reads it: its kehikko (by key when it has one) and what the kehikko is called. */
export interface HerePlace {
  kehikko: unknown
  kehikkoName?: string
}

export interface HerePort<P extends HerePlace, E extends HereEntry, R extends HereRecord<E>> {
  words: HereWords
  /** Whether `id` is spelled as one of the program's conversation ids. */
  isId(id: string): boolean
  /** Where the conversation runs: the folder, as the program says or as the module's evidence has it; null when neither. */
  where(id: string): Promise<{ folder: string } | null>
  /** The project a folder is in. */
  projectRoot(folder: string): Result<string>
  /** Whether the host holds a folder as a project; null when no host answered in time, which says nothing about the folder. */
  hostHas(folder: string): Promise<boolean | null>
  readPlaces(project: string): Result<R>
  /** The places pages have on screen in a project, latest first. */
  showingIn(project: string): readonly { place: P }[]
  /** A record entry as a place. */
  placeOf(entry: E): P
  placeKey(place: P): string
  /** A place's space in words: “space Thesis (sub-spaces Methods + Results)”. */
  placeSpace(place: P | E): string
  homeOf(places: R, id: string): string | null
  ownOf(places: R, key: string): string | null
  isDetached(places: R, id: string): boolean
  assign(project: string, place: P, id: string, options: { own: boolean }): Result<unknown>
  disconnect(project: string, id: string): Result<unknown>
  /** The record changed under this project: the lists are said again, and the page on `assigned`'s place puts it on screen. */
  told(project: string, assigned?: { key: string; session: string }): void
  /**
   * The conversation's place token, issued to the host (protocol 2.96.0), so a conversation Kehikot did not
   * start can prove which one it is on the kehikko door: the token, or null when it has no record or the
   * host did not take it.
   */
  issueKey(project: string, id: string, kehikko: string | null): Promise<string | null>
}

/** What a person can add after the command: `own`, `kehikko: <key>`, or `off` alone (disconnect it). */
export function readSay(say: string): { own: boolean; kehikko: string | null; off: boolean } | null {
  let rest = ` ${say.slice(0, 200)} `
  let kehikko: string | null = null
  const named = /\skehikko\s*[:=]\s*(\S+)\s/i.exec(rest)
  if (named) {
    kehikko = named[1]!.toLowerCase()
    if (!isKehikkoKey(kehikko)) return null
    rest = rest.replace(named[0], ' ')
  }
  const own = /\sown\s/i.test(rest)
  rest = rest.replace(/\sown(?=\s)/gi, ' ')
  const off = /\soff\s/i.test(rest)
  rest = rest.replace(/\soff(?=\s)/gi, ' ')
  if (rest.trim() || (off && (own || kehikko))) return null
  return { own, kehikko, off }
}

const keyOf = (kehikko: unknown): string | null =>
  typeof kehikko === 'object' && kehikko !== null && 'key' in kehikko && typeof kehikko.key === 'string' ? kehikko.key : null

const listed = (lines: readonly string[]): string => lines.map((line) => `\n  ${line}`).join('')

/**
 * Do what the command with `say` asks for the conversation `id`, and say what was done in one answer for the
 * person — always starting with `SAID`. Nothing is written unless it says "Assigned".
 */
export async function answerHere<P extends HerePlace, E extends HereEntry, R extends HereRecord<E>>(id: string, say: string, port: HerePort<P, E, R>): Promise<string> {
  const entries = (record: R | null): E[] => Object.values((record?.places ?? {}) as Record<string, E>)
  const { command, aConversation, aContainer, notFound } = port.words
  /** A place in words: "writing · space Thesis (sub-spaces Methods + Results)". */
  const placeWords = (place: P): string => `${place.kehikkoName || 'the kehikko'} · ${port.placeSpace(place)}`
  const titleOf = (places: R, one: string): string => {
    const label = Object.hasOwn(places.sessions, one) ? places.sessions[one]?.label : ''
    return label ? `“${label}”` : 'an untitled conversation'
  }
  /** The kehikot the record knows in a project, one line each, with what to type. */
  const choices = (places: R | null, showing: readonly { place: P }[]): string[] => {
    const lines = new Map<string, string>()
    for (const one of showing) {
      const key = keyOf(one.place.kehikko)
      if (key && !lines.has(key)) lines.set(key, `${command} kehikko: ${key}  (${placeWords(one.place)}, on screen)`)
    }
    for (const entry of entries(places)) {
      const key = keyOf(entry.kehikko)
      if (key && !lines.has(key)) lines.set(key, `${command} kehikko: ${key}  (${entry.kehikko?.name || 'a kehikko'})`)
    }
    return [...lines.values()].slice(0, 12)
  }
  /** The conversation's key in words, appended to every answer that leaves it placed; nothing when the host does not hold one. */
  const keyed = async (said: string, project: string, place: P): Promise<string> => {
    const token = await port.issueKey(project, id, keyOf(place.kehikko))
    return token ? `${said}\n${placeTokenLine(token)}` : said
  }

  if (!port.isId(id)) return `${SAID} That is not ${aConversation}’s id, so nothing was assigned.`
  const asked = readSay(say)
  if (!asked) return `${SAID} ${command} takes “own” and “kehikko: <key>”, or “off” on its own, and nothing else. Nothing was changed.`
  const nothing = asked.off ? 'nothing was disconnected' : 'nothing was assigned'

  const where = await port.where(id)
  if (!where) return `${SAID} ${notFound}, so ${nothing}.`
  const root = port.projectRoot(where.folder)
  const held = root.ok ? await port.hostHas(root.value) : false
  if (held === null) {
    return `${SAID} Kehikot did not answer in time (it may be busy or restarting), so it could not say whether ${root.ok ? root.value : where.folder} is a project, and ${nothing}. Type ${command} again in a moment.`
  }
  if (!root.ok || !held) {
    return `${SAID} This conversation runs in ${where.folder}, which is not a project in Kehikot, so ${nothing}. Open that folder as a project, or type ${command} in a conversation started in one. To message a project from here, use the kehikko door: set_my_place with project and a space, then send_message.`
  }
  const project = root.value
  /* Its folder's name, as `basename` says it. */
  const name = project.replace(/\/+$/, '').split('/').pop() ?? ''
  const read = port.readPlaces(project)
  const places = read.ok ? read.value : null
  const before = places ?? ({ version: 1, places: {}, sessions: {} } as unknown as R)

  if (asked.off) {
    const home = port.homeOf(before, id)
    const listedHere = entries(before).some((entry) => entry.sessions.includes(id))
    if (!home && !listedHere) {
      return port.isDetached(before, id)
        ? `${SAID} This conversation is already disconnected from every kehikko. Nothing changed; type ${command} in it to connect it to the kehikko on screen.`
        : `${SAID} This conversation is not connected to any kehikko. Nothing changed.`
    }
    const written = port.disconnect(project, id)
    if (!written.ok) return `${SAID} The record could not be written (${written.error}), so nothing was disconnected.`
    port.told(project)
    const from = home && Object.hasOwn(before.places, home) ? placeWords(port.placeOf((before.places as Record<string, E>)[home]!)) : 'its kehikko'
    return `${SAID} Disconnected from ${from}. It belongs to no kehikko now, and nothing connects it again on its own; type ${command} in it to connect it to the kehikko on screen.`
  }

  const showing = port.showingIn(project)
  let place: P | null = null
  if (asked.kehikko) {
    const key = asked.kehikko
    const shown = showing.filter((one) => keyOf(one.place.kehikko) === key)
    if (shown.length) place = shown[0]!.place
    else {
      const kept = entries(places).filter((entry) => keyOf(entry.kehikko) === key)
      if (kept.length === 1) place = { ...port.placeOf(kept[0]!) }
      else if (kept.length > 1) {
        return `${SAID} The kehikko ${kept[0]!.kehikko?.name || key} has ${kept.length} places in ${name} (${kept.map((entry) => port.placeSpace(entry)).join('; ')}), so nothing was assigned. Open it with the space you mean, and type ${command} again.`
      } else {
        const can = choices(places, showing)
        return `${SAID} No kehikko ${key} with ${aContainer} is known in ${name}, so nothing was assigned.${can.length ? ` Type one of:${listed(can)}` : ''}`
      }
    }
  } else if (showing.length === 1) {
    place = showing[0]!.place
  } else if (showing.length > 1) {
    return `${SAID} ${showing.length} kehikot with ${aContainer} are on screen in ${name}, so nothing was assigned. Say which:${listed(choices(places, showing))}`
  } else {
    const can = choices(places, [])
    return (
      `${SAID} No kehikko with ${aContainer} is on screen in ${name}, so nothing was assigned. Open the kehikko this conversation belongs to and type ${command} again`
      + (can.length ? `, or name one:${listed(can)}` : '.')
    )
  }

  const key = port.placeKey(place)
  const said = placeWords(place)
  const hadOwn = port.ownOf(before, key)
  if (port.homeOf(before, id) === key && (hadOwn === id || !asked.own)) {
    return keyed(
      hadOwn === id
        ? `${SAID} This conversation is already this kehikko’s own (${said}). Nothing changed.`
        : `${SAID} This conversation is already assigned to ${said}; ${titleOf(before, hadOwn!)} is this kehikko’s own. Type ${command} own to make this one its own instead.`,
      project,
      place,
    )
  }
  const written = port.assign(project, place, id, { own: asked.own })
  if (!written.ok) return `${SAID} The record could not be written (${written.error}), so nothing was assigned.`
  port.told(project, { key, session: id })

  const done = !hadOwn
    ? `${SAID} Assigned to ${said}. It’s now this kehikko’s own (it had none).`
    : hadOwn === id
      ? `${SAID} Assigned to ${said}. It is this kehikko’s own.`
      : asked.own
        ? `${SAID} Assigned to ${said}, as this kehikko’s own: it replaced ${titleOf(before, hadOwn)}.`
        : `${SAID} Assigned to ${said}. ${titleOf(before, hadOwn)} stays this kehikko’s own conversation; type ${command} own to make this one its own instead.`
  return keyed(done, project, place)
}
