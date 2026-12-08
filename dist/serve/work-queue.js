import { WORK_KINDS, WORK_QUEUE, providerOf, serviceDescriptor, workRunLine } from 'kehikot-module-protocol';
/** How long a work queue found is used before the host is asked again. */
export const WORK_QUEUE_FRESH_MS = 5 * 60_000;
export class WorkQueueLookup {
    find;
    kept;
    now;
    queue;
    at = 0;
    asking = null;
    listeners = new Set();
    constructor(find, kept = null, now = Date.now) {
        this.find = find;
        this.kept = kept;
        this.now = now;
        this.queue = kept ? kept.read() : null;
    }
    /** The work queue as last found, without waiting; asked again in the background when that is old. */
    current() {
        if (this.stale())
            void this.ask();
        return this.queue;
    }
    /** The work queue, asked again first when what was found is old. Never throws. */
    async fresh() {
        return this.stale() ? this.ask() : this.queue;
    }
    /** Called when the work queue found changes. */
    onChange(listener) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }
    stale() {
        return this.at === 0 || this.now() - this.at >= WORK_QUEUE_FRESH_MS;
    }
    ask() {
        this.asking ??= this.find()
            .catch(() => null)
            .then((providers) => {
            this.asking = null;
            /* No answer: what was found before stands, and it is asked again next time. */
            if (providers === null)
                return this.queue;
            this.at = this.now();
            const next = providerOf(WORK_QUEUE, providers)?.descriptor ?? null;
            if (JSON.stringify(next) !== JSON.stringify(this.queue)) {
                this.queue = next;
                this.kept?.write(next);
                for (const listener of this.listeners)
                    listener(next);
            }
            return this.queue;
        });
        return this.asking;
    }
}
/** A kept work queue as read back (JSON already parsed), or null for anything that is not one. */
export function readWorkQueue(raw) {
    return serviceDescriptor(WORK_QUEUE, raw);
}
/** Where a command goes in what an agent is told. */
export const SOME_COMMAND = '<command>';
/** The queue's line for heavy work, a placeholder where the command goes: its test line, else the first kind it takes. */
export function heavyRunLine(queue) {
    for (const kind of ['test', ...WORK_KINDS]) {
        const line = workRunLine(queue, kind, SOME_COMMAND);
        if (line)
            return line;
    }
    /* The schema refuses a queue that takes no kind of work. */
    return SOME_COMMAND;
}
/** How to run heavy work through the queue from the shell, in one sentence from its descriptor. */
export function shellQueueSaid(queue) {
    return `run tests, typechecks, builds and big installs through ${queue.name} from the shell instead: \`${heavyRunLine(queue)}\` as a background command, from the folder the command belongs in.`;
}
/**
 * The one note a session is told at its first prompt after a restart: the tools may be gone, the
 * shell path for heavy work when a work queue is provided, and `reconnect` — how the person brings
 * the tools back in this agent's CLI, or null where it has no way.
 */
export function restartNote(queue, reconnect) {
    return [
        'Kehikot restarted since your last turn, so the MCP tools of Kehikot and its modules may have disconnected from this session.',
        queue
            ? `If any you had are missing or fail${queue.tool ? ` (${queue.tool} and the others)` : ''}, do not skip what they were for and do not run heavy commands directly: ${shellQueueSaid(queue)}`
            : 'If any you had are missing or fail, do not skip what they were for.',
        ...(reconnect ? [reconnect] : []),
    ].join(' ');
}
/** What an agent is told when Kehikot did not answer its guard hook and the call ran unguarded. */
export function unguardedSaid(queue, what = 'this command') {
    const ran = `Kehikot did not answer (it may be restarting), so ${what} ran without the guards of the modules on your kehikko.`;
    return queue ? `${ran} Until it is back, run heavy work (tests, typechecks, builds, big installs) through ${queue.name} yourself: \`${heavyRunLine(queue)}\` in the background, from the folder the command belongs in.` : ran;
}
