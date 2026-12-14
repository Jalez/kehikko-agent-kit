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
 * **A host that started again** knows of no push: it reads each session once, then asks on its clock until the module
 * pushes. With `host`, the pusher follows the host's news feed (`followNews`, protocol 2.179.0, the global `registry`
 * topic, which any module may follow) and on a new boot — or a gap the host could not replay — tells every live session
 * (`host.live()`) at once, so the host is back on pushes without waiting for a move. A host before 2.179.0 has no feed;
 * nothing is followed and nothing is lost.
 *
 * `tell` is the module's: `(token) => askHost('content.changed', { topic: 'facts', token }, { module: ID })`.
 * A host before 2.179.0 drops both fields and records an ordinary change; it asks on its clock as before.
 * Never throws.
 */
import { followNews } from 'kehikot-module-protocol/serve';
/** The global topic followed only to learn that the host started again (`NEWS_REGISTRY`). */
const BOOT_TOPIC = 'registry';
/** How often one session is told, at most. */
export const FACTS_PUSH_EVERY_MS = 1000;
export class FactsPush {
    options;
    #last = new Map();
    #digests = new Map();
    #timers = new Map();
    #forced = new Set();
    #state = { told: 0, lost: 0, same: 0, reboots: 0 };
    #stopped = false;
    #news;
    constructor(options) {
        this.options = options;
        const host = options.host;
        this.#news = host
            ? (host.follow ?? followNews)({
                module: host.module,
                topics: [BOOT_TOPIC],
                /* `reconnect` comes on a new boot, or a gap the host could not replay; never on the first hello. */
                onMoved: (_topic, about) => {
                    if (about.why !== 'reconnect' || this.#stopped)
                        return;
                    this.#state.reboots += 1;
                    this.all(host.live());
                },
                /* Only a boot is wanted of this feed: its revisions are nobody's business here. */
                safetyMs: 0,
                ...(options.log ? { log: options.log } : {}),
            })
            : null;
    }
    get #every() {
        return this.options.everyMs ?? FACTS_PUSH_EVERY_MS;
    }
    #now() {
        return (this.options.now ?? Date.now)();
    }
    /** The place or facts of this session may have moved: tell the host, at most once a second. */
    moved(token, force = false) {
        if (!token || this.#stopped)
            return;
        if (force)
            this.#forced.add(token);
        if (this.#timers.has(token))
            return;
        const wait = (this.#last.get(token) ?? -Infinity) + this.#every - this.#now();
        if (wait <= 0)
            return void this.#push(token);
        const set = this.options.setTimer ?? ((run, ms) => setTimeout(run, ms));
        const timer = set(() => {
            this.#timers.delete(token);
            void this.#push(token);
        }, wait);
        timer?.unref?.();
        this.#timers.set(token, timer);
    }
    /** Tell every one of these sessions once, whatever was told before: at the module's start, or the host's. */
    all(tokens) {
        for (const token of tokens)
            this.moved(token, true);
    }
    /** The session ended for good: its last move is told, and nothing is kept of it afterwards. */
    ended(token) {
        if (!token)
            return;
        this.moved(token, true);
        this.#digests.delete(token);
    }
    async #push(token) {
        if (this.#stopped)
            return;
        const forced = this.#forced.delete(token);
        let digest = null;
        try {
            digest = this.options.digest?.(token) ?? null;
        }
        catch {
            digest = null;
        }
        if (!forced && digest !== null && this.#digests.get(token) === digest) {
            this.#state.same += 1;
            return;
        }
        this.#last.set(token, this.#now());
        if (digest !== null)
            this.#digests.set(token, digest);
        else
            this.#digests.delete(token);
        let took = false;
        try {
            took = (await this.options.tell(token)) === true;
        }
        catch {
            took = false;
        }
        if (took)
            this.#state.told += 1;
        else {
            this.#state.lost += 1;
            /* Told nobody: the next move tells again, whatever its digest. */
            this.#digests.delete(token);
            this.options.log?.(`facts: the host did not take the move of a session; it reads it on its own clock`);
        }
    }
    state() {
        return { ...this.#state, waiting: this.#timers.size };
    }
    stop() {
        this.#stopped = true;
        this.#news?.stop();
        const clear = this.options.clearTimer ?? ((timer) => clearTimeout(timer));
        for (const timer of this.#timers.values())
            clear(timer);
        this.#timers.clear();
    }
}
