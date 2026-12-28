/**
 * Which conversations met their agent's usage limit, and until when: the Inbox item the host reads to hand a space's
 * work to another agent meanwhile. Its event, its row and how long it stands are the same in every agent module.
 *
 * What counts as a limit is the module's: it calls `met` only on its program's own, named evidence of one, never on a
 * generic error, since a wrong word here gives the agent's work away. Which windows or accounts it merges first is its
 * own too; one that works out the span itself hands it to `set`.
 */
import { ACTIVITY_DETAIL, ACTIVITY_ITEMS, ACTIVITY_LABEL, clip } from './rows.js';
/** The event a module declares in its manifest's `events`, beside its turn events. The host knows it by this id. */
export const OUT_OF_USAGE = 'out-of-usage';
export const OUT_OF_USAGE_EVENT = { id: OUT_OF_USAGE, says: 'Out of usage', state: 'attention' };
/** How long a limit with no known reset stands: then the agent may be tried again, and says so anew if it is still out. */
export const UNKNOWN_RESET_MS = 15 * 60_000;
/** The longest a timer can wait; a later reset is looked at again then. */
const LONGEST = 2 ** 31 - 1;
export class UsageLimits {
    port;
    held = new Map();
    timer = null;
    constructor(port) {
        this.port = port;
    }
    /**
     * The program said this conversation is out of usage. `at` is when it happened, not when it was read; `until` is when
     * it resets, null when that was not said. A limit already standing keeps its start, and its reset when none is named now.
     */
    met(project, session, at, until) {
        const had = this.held.get(keyOf(project, session));
        if (had && had.at > at)
            return;
        const old = had?.limit && had.limit.until > at ? had.limit : null;
        const named = until !== null && Number.isFinite(until) && until > 0;
        if (!named && old)
            return this.put({ project, session, at, limit: old });
        const limit = { since: old?.since ?? at, ...(named ? { until } : { until: at + UNKNOWN_RESET_MS, guessed: true }) };
        this.put({ project, session, at, limit });
    }
    /** The program showed at `at` that this conversation has usage again. */
    clear(project, session, at) {
        const had = this.held.get(keyOf(project, session));
        if (had && had.at > at)
            return;
        this.put({ project, session, at, limit: null });
    }
    /** The span as the module worked it out itself, or read it back from its record: replaces what stood. */
    set(project, session, limit) {
        this.put({ project, session, at: limit?.since ?? this.port.now(), limit });
    }
    /** The conversation's limit, while it stands. */
    of(project, session) {
        const limit = this.held.get(keyOf(project, session))?.limit;
        return limit && limit.until > this.port.now() ? limit : null;
    }
    /** The Inbox rows of the limits that stand, of one project or all. */
    rows(project) {
        return [...this.held.values()].flatMap((one) => {
            const limit = this.of(one.project, one.session);
            if (!limit || (project !== undefined && one.project !== project))
                return [];
            const says = this.port.says(limit.guessed ? null : limit.until);
            const place = this.port.place(one.project, one.session);
            return [{
                    id: `usage:${one.session}`,
                    state: 'attention',
                    event: OUT_OF_USAGE,
                    label: clip(says.label, ACTIVITY_LABEL),
                    detail: clip(says.detail, ACTIVITY_DETAIL),
                    since: limit.since,
                    session: one.session,
                    project: one.project,
                    ...(place ? { place } : {}),
                }];
        });
    }
    /**
     * The module's whole list as the host is told it: the limits that stand first, so a full list never cuts one (the host
     * closes what is left out, and would take the limit for over), then `rows`, without a limited conversation's own row
     * (its id is the session's). Its questions stay. Pass `rows` uncut: this is where the list is cut.
     */
    list(rows, project) {
        const limits = this.rows(project);
        const out = new Set(limits.map((one) => one.session));
        return [...limits, ...rows.filter((row) => !out.has(row.id))].slice(0, ACTIVITY_ITEMS);
    }
    /** The module stops: nothing is said, and what was kept stays kept. */
    end() {
        if (this.timer)
            clearTimeout(this.timer);
        this.timer = null;
        this.held.clear();
    }
    put(next) {
        const key = keyOf(next.project, next.session);
        const old = this.held.get(key)?.limit ?? null;
        /* Over before it was heard of: read back late, it is no news. */
        const limit = next.limit && next.limit.until > this.port.now() ? next.limit : null;
        this.held.set(key, { ...next, limit });
        if (old?.since === limit?.since && old?.until === limit?.until && old?.guessed === limit?.guessed)
            return;
        this.arm();
        this.port.keep?.(next.project, next.session, limit);
        this.port.changed(next.project);
    }
    /** One timer, for the first reset to come; none while nothing stands. */
    arm() {
        if (this.timer)
            clearTimeout(this.timer);
        this.timer = null;
        const first = Math.min(...[...this.held.values()].flatMap((one) => (one.limit ? [one.limit.until] : [])));
        if (!Number.isFinite(first))
            return;
        this.timer = setTimeout(() => this.over(), Math.min(LONGEST, Math.max(0, first - this.port.now()))) // kehikot-polling: allow set for the first known reset, none while no limit stands
        ;
        this.timer.unref?.();
    }
    over() {
        const now = this.port.now();
        const projects = new Set();
        for (const one of this.held.values()) {
            if (!one.limit || one.limit.until > now)
                continue;
            one.limit = null;
            this.port.keep?.(one.project, one.session, null);
            projects.add(one.project);
        }
        this.arm();
        for (const project of projects)
            this.port.changed(project);
    }
}
const keyOf = (project, session) => `${project}\n${session}`;
