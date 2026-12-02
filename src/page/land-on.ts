/**
 * Landing on a question, after Kehikot's Inbox took the person to its conversation (protocol 2.119.0,
 * Go to it). The Inbox notifies; the person answers in the conversation, so the conversation's own view
 * brings the question into sight where its terminal allows, and says in words where it could not.
 *
 * Every agent module draws its conversation in the same terminal emulator with a search over its
 * scrollback. So the one way, the same for every program:
 *
 *  - A question its program is showing now (a permission dialog, a question drawn at the foot): the
 *    bottom of the screen is the question. `question`.
 *  - A question the agent asked in its reply and then stopped (a decision, a refused action): its last
 *    line is searched for, from the bottom upwards, and the screen is left on it. Found: `question`.
 *  - Not found (the program redrew the screen, wrapped or restyled the words, or keeps no scrollback):
 *    the bottom, and `conversation` with the module's own sentence for why (`cannot`).
 *
 * Nothing is ever typed. And the key that pressed Go must never reach the terminal: a held Enter repeats
 * into whatever has the keyboard next, where it could accept a dialog. `releaseGate` drops repeated key
 * presses from the moment of landing until a key is let go here.
 *
 * Page code, no program in it: what differs between programs is passed in.
 */

/** As much of a terminal as landing moves. */
export interface Landable {
  scrollToBottom(): void
}

/** As much of a scrollback search as landing asks (an xterm `SearchAddon` is one). */
export interface Searchable {
  findPrevious(term: string, options?: { caseSensitive?: boolean; incremental?: boolean }): boolean
}

/** Where a landing left the person: the protocol's `LANDINGS`, less `none`, which is the module's own to say before it gets here. */
export type Landed = { landed: 'question' } | { landed: 'conversation'; why: string }

/** What is searched for of a question: its last line that has words, at most this long, so a wrapped line is still found by its start. */
export const SEARCH_MOST = 60

/** The default sentence when the question could not be brought into view. */
export const FURTHER_UP = 'Opened the conversation; the question is further up.'

/** The words of a question that are looked for in the scrollback: its last line with words in it, trimmed, its start. Empty for none. */
export function searchedFor(question: string | null | undefined): string {
  const lines = (question ?? '').split(/\r?\n/).map((one) => one.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const last = lines.at(-1) ?? ''
  return last.length <= SEARCH_MOST ? last : last.slice(0, SEARCH_MOST)
}

/**
 * Land on a question in a conversation already on screen. `live`: its program is showing the question
 * now, at the foot. `question`: the words the agent asked it with (the item's question), searched for
 * otherwise. `cannot`: what to say when it is not found — the program's own reason when it has one.
 */
export function landOn(
  terminal: Landable,
  search: Searchable | null,
  question: string | null,
  options: { live?: boolean; cannot?: string } = {},
): Landed {
  terminal.scrollToBottom()
  if (options.live) return { landed: 'question' }
  const term = searchedFor(question)
  let found = false
  if (search && term) {
    try {
      found = search.findPrevious(term, { caseSensitive: true, incremental: false })
    } catch {
      found = false
    }
  }
  if (found) return { landed: 'question' }
  return { landed: 'conversation', why: options.cannot ?? FURTHER_UP }
}

/** As much of a key event as the gate reads. */
export interface KeyLike {
  type: string
  repeat?: boolean
}

/**
 * The gate a terminal's key handler asks first: `arm()` at the moment of landing, and from then on a
 * repeated key press is dropped (`pass` answers false) until any key is let go — the key that pressed Go,
 * held, is not typed into the conversation. A fresh press after that goes through as ever.
 */
export function releaseGate(): { arm(): void; pass(event: KeyLike): boolean; armed(): boolean } {
  let armed = false
  return {
    arm: () => {
      armed = true
    },
    pass: (event) => {
      if (!armed) return true
      if (event.type === 'keyup') {
        armed = false
        return true
      }
      return event.repeat !== true
    },
    armed: () => armed,
  }
}
