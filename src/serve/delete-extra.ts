/**
 * Deleting one of a place's other conversations — one that is not the place's own — the same in every agent
 * module. The page's Delete beside each extra (`page/others-here`) asks this twice:
 *
 *  1. without `confirm`: nothing is changed, and the answer says what would be lost, in words, for the one
 *     confirmation the page asks (`outcome: 'ask'`);
 *  2. with `confirm: true`: it is taken off every place's list (the module's disconnect: it is never filed
 *     anywhere by itself again), and then the program's own record of it is deleted if the program's command line
 *     can (`forget`). What the program cannot delete is said, by where it is on disk.
 *
 * Refused, and nothing changed, while it is working or waiting on the person (a permission prompt, a question, a
 * decision it asked for): that is work going on, and deleting it would lose it. Also refused for the place's own
 * (Disconnect is for that one), and for a conversation the place does not list.
 *
 * Pure but for the module's port: what is running, the record and the program are the module's.
 */

/** What the program could do about its own record of a conversation. */
export interface Forgotten {
  /** What was deleted, in words ("its saved session"). Empty when nothing was. */
  removed: string[]
  /** What is left on disk, each by its path. Empty when nothing is. */
  left: string[]
}

export interface DeletePort {
  /** The place's list and its own, as the record holds them; null when the record cannot be read. */
  place(projectPath: string, key: string): { sessions: readonly string[]; own: string | null } | null
  /** What it is called, for the words. */
  title(projectPath: string, id: string): string | Promise<string>
  /** What it is doing now, as this module knows it: working, needs-you (a prompt or a question), or neither. */
  doing(projectPath: string, id: string): 'working' | 'needs-you' | null
  /** Whether a decision it asked for is still waiting on the person. */
  decisionWaiting(projectPath: string, id: string): boolean
  /** What the program would leave and delete, said before anything is done. */
  wouldForget(projectPath: string, id: string): Forgotten | Promise<Forgotten>
  /** Off every place's list for good (the module's disconnect). */
  disconnect(projectPath: string, id: string): { ok: true } | { ok: false; error: string }
  /** The program's own record of it deleted, as far as its command line can. */
  forget(projectPath: string, id: string): Promise<Forgotten>
  /** The program's name, as a person reads it. */
  program: string
}

export type DeleteAnswer =
  | { outcome: 'ask'; lost: string }
  | { outcome: 'deleted'; said: string }
  | { outcome: 'refused'; why: string }

const quoted = (title: string) => (title ? `“${title.length > 60 ? `${title.slice(0, 59).trimEnd()}…` : title}”` : 'this conversation')

/** What would be lost, in one paragraph: the conversation by name, its place in the list, and the program's record. */
export function lostWords(program: string, title: string, would: Forgotten): string {
  const kept = would.left.length
    ? ` ${program} cannot delete it from its command line, so its record stays on disk: ${would.left.join(', ')}.`
    : ''
  const gone = would.removed.length ? ` ${would.removed.join(' and ')} ${would.removed.length === 1 ? 'is' : 'are'} deleted.` : ''
  return `Delete ${quoted(title)}? It leaves this space and is not filed anywhere again.${gone}${kept}`
}

export async function deleteExtra(port: DeletePort, asked: { projectPath: string; key: string; session: string; confirm?: boolean }): Promise<DeleteAnswer> {
  const { projectPath, key, session } = asked
  const unlisted = { outcome: 'refused', why: 'This space does not list that conversation.' } as const
  if (!port.place(projectPath, key)?.sessions.includes(session)) return unlisted
  const title = await port.title(projectPath, session)
  // The conversation may have moved or become the space's own while resolving its title.
  const place = port.place(projectPath, key)
  if (!place?.sessions.includes(session)) return unlisted
  if (place.own === session) return { outcome: 'refused', why: `${quoted(title)} is this space’s own conversation: disconnect it instead.` }
  const doing = port.doing(projectPath, session)
  if (doing === 'working') return { outcome: 'refused', why: `${quoted(title)} is working. Delete it once it has finished.` }
  if (doing === 'needs-you' || port.decisionWaiting(projectPath, session)) {
    return { outcome: 'refused', why: `${quoted(title)} is waiting for you. Answer it, or let it finish, before deleting it.` }
  }
  if (!asked.confirm) return { outcome: 'ask', lost: lostWords(port.program, title, await port.wouldForget(projectPath, session)) }
  const off = port.disconnect(projectPath, session)
  if (!off.ok) return { outcome: 'refused', why: off.error }
  const done = await port.forget(projectPath, session).catch((error: unknown): Forgotten => ({ removed: [], left: [`(${error instanceof Error ? error.message : String(error)})`] }))
  const gone = done.removed.length ? ` ${done.removed.join(' and ')} deleted.` : ''
  const left = done.left.length ? ` Left on disk: ${done.left.join(', ')}.` : ''
  return { outcome: 'deleted', said: `Deleted ${quoted(title)} from this space.${gone}${left}` }
}
