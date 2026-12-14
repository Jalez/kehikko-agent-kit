/*
 * Telling the host that the place or facts of one of this module's agent sessions moved (protocol 2.179.0:
 * `content.changed` with `topic: 'facts'` and the session's token), so the host reads that session once
 * instead of asking every session on a clock. The same in every agent module.
 *
 * The module calls `moved(token)` wherever a session's place, branch, worktree, paths or refs may have moved:
 * at its start, `set_my_place` and `move_session`, a worktree made for it, a branch switch its watch sees, a
 * turn's start and end (what a turn changes is the paths), and its end. Calling it too often costs nothing:
 *
 *  - **At most one push a second per session** (`everyMs`). The first move is told at once; moves inside the
 *    second after it are gathered into one push at its end, so the last move is never lost.
 *  - **Only a change is told**, when the module gives a `digest`: what the host would be answered, cheaply
 *    (place, running, working, folder, branch — not a look at git). A push whose digest is the last told one
 *    is skipped. A failed push forgets its digest, so the next move tells again.
 *  - **`all(tokens)`** tells every live session once, whatever its digest: at the module's start, and when it
 *    learns the host restarted. The host also reads each session once on its own start, and every ten minutes
 *    (its safety net), so a push that is lost is late, never missing.
 *
 * `tell` is the module's: `(token) => askHost('content.changed', { topic: 'facts', token }, { module: ID })`.
 * A host before 2.179.0 drops both fields and records an ordinary change; it asks on its clock as before.
 * Never throws.
 */

/** How often one session is told, at most. */
export const FACTS_PUSH_EVERY_MS = 1000

export interface FactsPushOptions {
  /** Tell the host the session moved. Resolves true when the host took it; false or a throw is a push lost. */
  tell(token: string): Promise<boolean>
  /** What the host would be answered about the session now, as one string; null when it is not known. Optional. */
  digest?(token: string): string | null
  everyMs?: number
  /** Injected by the tests. */
  now?: () => number
  setTimer?: (run: () => void, ms: number) => unknown
  clearTimer?: (timer: unknown) => void
  log?: (line: string) => void
}

/** What a pusher did, for a module's diagnostics and the tests. */
export interface FactsPushState {
  /** Pushes the host took. */
  told: number
  /** Pushes that failed or the host did not take. */
  lost: number
  /** Moves skipped: nothing the host would be answered had changed. */
  same: number
  /** Sessions with a push waiting for its second. */
  waiting: number
}

export class FactsPush {
  readonly #last = new Map<string, number>()
  readonly #digests = new Map<string, string>()
  readonly #timers = new Map<string, unknown>()
  readonly #forced = new Set<string>()
  readonly #state = { told: 0, lost: 0, same: 0 }
  #stopped = false

  constructor(private readonly options: FactsPushOptions) {}

  get #every(): number {
    return this.options.everyMs ?? FACTS_PUSH_EVERY_MS
  }

  #now(): number {
    return (this.options.now ?? Date.now)()
  }

  /** The place or facts of this session may have moved: tell the host, at most once a second. */
  moved(token: string | null | undefined, force = false): void {
    if (!token || this.#stopped) return
    if (force) this.#forced.add(token)
    if (this.#timers.has(token)) return
    const wait = (this.#last.get(token) ?? -Infinity) + this.#every - this.#now()
    if (wait <= 0) return void this.#push(token)
    const set = this.options.setTimer ?? ((run, ms) => setTimeout(run, ms))
    const timer = set(() => {
      this.#timers.delete(token)
      void this.#push(token)
    }, wait)
    ;(timer as { unref?: () => void } | null)?.unref?.()
    this.#timers.set(token, timer)
  }

  /** Tell every one of these sessions once, whatever was told before: at the module's start, or the host's. */
  all(tokens: Iterable<string>): void {
    for (const token of tokens) this.moved(token, true)
  }

  /** The session ended for good: its last move is told, and nothing is kept of it afterwards. */
  ended(token: string | null | undefined): void {
    if (!token) return
    this.moved(token, true)
    this.#digests.delete(token)
  }

  async #push(token: string): Promise<void> {
    if (this.#stopped) return
    const forced = this.#forced.delete(token)
    let digest: string | null = null
    try {
      digest = this.options.digest?.(token) ?? null
    } catch {
      digest = null
    }
    if (!forced && digest !== null && this.#digests.get(token) === digest) {
      this.#state.same += 1
      return
    }
    this.#last.set(token, this.#now())
    if (digest !== null) this.#digests.set(token, digest)
    else this.#digests.delete(token)
    let took = false
    try {
      took = (await this.options.tell(token)) === true
    } catch {
      took = false
    }
    if (took) this.#state.told += 1
    else {
      this.#state.lost += 1
      /* Told nobody: the next move tells again, whatever its digest. */
      this.#digests.delete(token)
      this.options.log?.(`facts: the host did not take the move of a session; it reads it on its own clock`)
    }
  }

  state(): FactsPushState {
    return { ...this.#state, waiting: this.#timers.size }
  }

  stop(): void {
    this.#stopped = true
    const clear = this.options.clearTimer ?? ((timer) => clearTimeout(timer as ReturnType<typeof setTimeout>))
    for (const timer of this.#timers.values()) clear(timer)
    this.#timers.clear()
  }
}
