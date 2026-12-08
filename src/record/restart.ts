/**
 * What a module keeps about a conversation so that a restart of the module changes nothing a person
 * sees: the same two marks in every agent module's record, read the same way.
 *
 * - `turned`: it has been seen working or finishing at least once, so a question from it is a real
 *   one. Kept in the record, not only in memory: after a restart an empty conversation that is
 *   waiting is not "needs you" again.
 * - `resumeLine`: a restart cut it off mid-turn and the person's setting says to carry on. A program
 *   that can wake a conversation in the background is resumed at once with the protocol's line; one
 *   that cannot gets the line the next time its place is opened, once (the mark is then cleared).
 *   Either way the conversation carries on with the same sentence.
 */

export interface RestartState {
  turned?: true
  resumeLine?: true
}

/** The two marks as read back from a record entry: each `true` or absent. */
export function restartOf(raw: { turned?: unknown; resumeLine?: unknown } | null | undefined): RestartState {
  return { ...(raw?.turned === true ? { turned: true as const } : {}), ...(raw?.resumeLine === true ? { resumeLine: true as const } : {}) }
}

/**
 * Whether a conversation has had a turn: seen working or finishing (`turned`, in memory or kept), or
 * settled into a record that holds something said in it (`unsaid` false or unknown). A program whose
 * record cannot say whether anything was said leaves `unsaid` undefined.
 */
export function hadTurn(run: { turned: boolean; settled: string | null; unsaid?: boolean | undefined }, kept?: RestartState | null): boolean {
  return run.turned || Boolean(kept?.turned) || (run.settled !== null && !run.unsaid)
}

/**
 * What a restart that cut a conversation off does with it: `now` (resume it at once with the line, a
 * program that wakes in the background), `later` (keep `resumeLine` and type it when its place is next
 * opened), or `nothing` (the person turned resuming off).
 */
export function resumeWhen(resume: boolean, wakesInBackground: boolean): 'now' | 'later' | 'nothing' {
  if (!resume) return 'nothing'
  return wakesInBackground ? 'now' : 'later'
}
