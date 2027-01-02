/** Restore the recorded attachment. A remembered id is evidence of a prior
 * conversation, never permission to claim one from another place. */
export type OpenStep =
  | { do: 'unavailable'; why: string }
  | { do: 'choose' }
  /** The program is missing, or too old: one sentence and one press. */
  | { do: 'install'; update: boolean }
  /** Open this session; null is a new one. */
  | { do: 'open'; session: string | null }

/** What the rule needs of a module's listing. */
export interface OpenListing {
  program: { found: unknown; lacks: unknown }
  sessions: readonly { id: string; missing?: boolean; lastActive: number | null; task?: boolean; attention?: true; state?: string }[]
  /** The place's own conversation, null for none; undefined from a server that does not say. */
  attached?: readonly string[]
  own?: string | null
}

export function openStep(listing: OpenListing, showing: string | null = null): OpenStep {
  if (!listing.program.found) return { do: 'install', update: false }
  if (listing.program.lacks) return { do: 'install', update: true }
  const unavailable = (id: string): OpenStep => ({
    do: 'unavailable',
    why: `Cannot restore conversation ${id} here. Retry or choose a conversation explicitly.`,
  })
  const owner = listing.attached?.[0] ?? listing.own
  // Ordinary entry keeps its personal conversation. With only a waiting task,
  // leave the View menu available without opening a fresh terminal.
  if (!listing.sessions.some(row => !row.task) &&
      listing.sessions.some(row => row.task && (row.attention || row.state === 'needs-you')) &&
      (!owner || listing.sessions.some(row => row.id === owner && row.task))) return { do: 'choose' }
  // The conflict chooser handles multiple personal attachments.
  if (listing.attached && listing.attached.length > 1) return unavailable(listing.attached.join(', '))
  const here = listing.sessions.filter((one) => !one.missing)
  const has = (id: string | null | undefined): id is string => Boolean(id) && here.some((one) => one.id === id)
  if (owner) {
    if (!has(owner) || here.some(row => row.id === owner && row.task) || listing.attached?.length === 0) return unavailable(owner)
    return { do: 'open', session: owner }
  }
  if (showing && !listing.sessions.some(one => one.id === showing && one.task) && !has(showing)) return unavailable(showing)
  const prior = listing.sessions.find(one => !one.task)
  if (listing.attached) return prior ? unavailable(prior.id) : { do: 'open', session: null }
  const missing = listing.sessions.find(one => !one.task && one.missing)
  if (missing && !has(showing)) return unavailable(missing.id)
  const persons = here.filter((one) => !one.task)
  if (has(showing) && persons.some((one) => one.id === showing)) return { do: 'open', session: showing }
  if (persons.length === 0) return { do: 'open', session: null }
  if (persons.length > 1) return unavailable(persons.map(row => row.id).join(', '))
  return { do: 'open', session: persons[0]!.id }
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
