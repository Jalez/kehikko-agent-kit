import { pendingDecisions } from '../run/decisions.js'
import type { DeletePort } from './delete-extra.js'
import type { Places, Result, SessionEntry } from '../record/model.js'

/** Read afresh on each check, including the final check before disconnect. */
export function sessionDeletion<P extends Pick<Places, 'sessions'>>(options: {
  program: string
  readPlaces(path: string): Result<P>
  sessionsAt(places: P, key: string): readonly string[]
  ownOf(places: P, key: string): string | null
  find(id: string): { label?: string | null; state?: string | null } | null | undefined
  sessions(path: string, ids: string[]): Promise<readonly { id: string; label?: string | null }[]>
  savedTitle?(entry: SessionEntry): string | null | undefined
  disconnect(path: string, id: string): ReturnType<DeletePort['disconnect']>
  forget: DeletePort['forget']
  wouldForget: DeletePort['wouldForget']
  doing?: DeletePort['doing']
  decisionWaiting?(path: string, id: string, entry: SessionEntry | undefined): boolean
}): DeletePort {
  const entryOf = (path: string, id: string) => {
    const read = options.readPlaces(path)
    return read.ok && Object.hasOwn(read.value.sessions, id) ? read.value.sessions[id] : undefined
  }
  return {
    program: options.program,
    place(path, key) {
      const read = options.readPlaces(path)
      if (!read.ok) return null
      return { sessions: options.sessionsAt(read.value, key), own: options.ownOf(read.value, key) }
    },
    async title(path, id) {
      const one = entryOf(path, id)
      const kept = one?.customName || options.find(id)?.label || (one && options.savedTitle ? options.savedTitle(one) : one?.title || one?.label)
      if (kept) return kept
      return (await options.sessions(path, [id])).find(said => said.id === id)?.label ?? ''
    },
    doing: options.doing ?? ((path, id) => {
      const run = options.find(id)
      const state = run?.state ?? null
      const one = entryOf(path, id)
      if (state === 'working' || (state === null && (one?.working || run && one?.stated?.state === 'working'))) return 'working'
      if (state === 'needs-you' || (state === null && run && one?.stated?.state === 'needs-you')) return 'needs-you'
      return null
    }),
    decisionWaiting(path, id) {
      const one = entryOf(path, id)
      return options.decisionWaiting ? options.decisionWaiting(path, id, one) : Boolean(one && pendingDecisions(one).length)
    },
    disconnect(path, id) {
      const written = options.disconnect(path, id)
      return written.ok ? { ok: true } : written
    },
    wouldForget: options.wouldForget,
    forget: options.forget,
  }
}

/** A program with no deletion command reports the same retained files at both steps. */
export function retainedRecord(files: (path: string, id: string) => string[] | Promise<string[]>) {
  const report: DeletePort['forget'] = async (path, id) => ({ removed: [], left: await files(path, id) })
  return { wouldForget: report, forget: report }
}
