/**
 * What a place opens: its ONE conversation, and never another. The same in every agent module, moved here from each
 * module's `src/view/places.ts` (`decide`), where the copies were the same to the byte.
 *
 * ## The rule
 *
 *  - the program is missing, or too old → one sentence and one press (`install`);
 *  - the place has its own conversation, and this computer has it → that one, whatever else the place lists and
 *    whatever was on screen before;
 *  - it has none (never had one, or the person disconnected or deleted it) → the most recently active conversation
 *    a person put here — never a run Kehikot started for the space (`task`), which is filed at the space, is never its
 *    own, and leaves it by itself once it ends done and idle (`record/runs`);
 *  - nothing of the kind → a new conversation, which becomes the place's own once spoken to.
 *
 * Before this, the one last open at the place (`current`) came before its own, so a run started for the space, or an
 * extra opened once from the Inbox, became what the place opened from then on. `current` is no longer read here.
 *
 * Choosing another conversation in the chooser, or Go to it from the Inbox, still shows that one: that is the person
 * (or the host on their press) asking for it, not the place opening. `showing` — what this page had on screen for the
 * place — is honoured only when it is the place's own, so a reload never turns an extra into what the place opens.
 *
 * Only sessions that are HERE count — the ones the program has on this computer. One the record lists and this
 * computer does not have (`missing`) cannot be opened.
 */

export type OpenStep =
  /** The program is missing, or too old: one sentence and one press. */
  | { do: 'install'; update: boolean }
  /** Open this session; null is a new one. */
  | { do: 'open'; session: string | null }

/** What the rule needs of a module's listing. */
export interface OpenListing {
  program: { found: unknown; lacks: unknown }
  sessions: readonly { id: string; missing?: boolean; lastActive: number | null; task?: boolean }[]
  /** The place's own conversation, null for none; undefined from a server that does not say. */
  attached?: readonly string[]
  own?: string | null
}

export function openStep(listing: OpenListing, showing: string | null = null): OpenStep {
  if (!listing.program.found) return { do: 'install', update: false }
  if (listing.program.lacks) return { do: 'install', update: true }
  // An ambiguous listing goes to the server's conflict response. Never pick by activity.
  if (listing.attached) return { do: 'open', session: listing.attached.length === 1 ? listing.attached[0]! : null }
  const here = listing.sessions.filter((one) => !one.missing)
  const has = (id: string | null | undefined): id is string => Boolean(id) && here.some((one) => one.id === id)
  if (has(listing.own)) return { do: 'open', session: listing.own }
  const persons = here.filter((one) => !one.task)
  if (has(showing) && persons.some((one) => one.id === showing)) return { do: 'open', session: showing }
  if (persons.length === 0) return { do: 'open', session: null }
  const latest = [...persons].sort((a, b) => (b.lastActive ?? 0) - (a.lastActive ?? 0))[0]!
  return { do: 'open', session: latest.id }
}

/**
 * The conversations of a place other than its own, the most recently active first: what the chooser lists under
 * "Other conversations here", what the page's strip offers to delete, and what the Inbox item names.
 */
export function extrasOf<S extends { id: string; missing?: boolean; lastActive: number | null }>(listing: { sessions: readonly S[]; own?: string | null }): S[] {
  return listing.sessions.filter((one) => one.id !== listing.own).sort((a, b) => (b.lastActive ?? 0) - (a.lastActive ?? 0))
}

export function confirmReplacement(attached: readonly string[], id: string): boolean {
  const others = attached.filter((one) => one !== id)
  return !others.length || window.confirm(`Attach ${id} and disconnect ${others.join(', ')}? All conversation histories will be kept.`)
}
