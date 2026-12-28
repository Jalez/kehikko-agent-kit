import { hadTurn } from '../record/restart.js';
import { liveState } from '../serve/live.js';
import { RunLifecycle } from './lifecycle.js';
import { endOf } from './rows.js';
import { Viewers } from './viewers.js';
import { Watch, sessionWatch } from './watch.js';
export const COMMANDS = { compact: '/compact', clear: '/clear' };
export const TYPING_QUIET_MS = 4_000;
const ENTER_AFTER = 250;
const HELD_AFTER = 100;
const NOTICES_AT_ONCE = 4;
const NOTICE_EVERY = 15_000;
/** One instance per server. No identity, permissions or viewer state is shared between servers. */
export class LiveRuns {
    policy;
    runs = new Map();
    followers = new Set();
    held = [];
    activityIs = new Map();
    projects = new Set();
    unviewed = new Map();
    stated = new Map();
    showing = new Map();
    feeding = new Map();
    extras = new Map();
    toldAdopted = new Map();
    noticed = 0;
    grace;
    quiet;
    stale;
    heldWait;
    now;
    log;
    recorder;
    watchEvery;
    port;
    constructor(options, policy) {
        this.policy = policy;
        this.grace = options.grace ?? 20_000;
        this.quiet = options.quiet ?? policy.quiet;
        this.stale = options.stale ?? 2 * 60_000;
        this.heldWait = options.heldWait ?? 3_000;
        this.port = options.port ?? (() => null);
        this.now = options.now ?? Date.now;
        this.log = options.log ?? (() => { });
        this.recorder = options.recorder ?? null;
        this.watchEvery = options.watchEvery === undefined ? 7_000 : options.watchEvery;
    }
    startTimers(options) {
        const every = options.every === undefined ? Math.min(60_000, this.quiet) : options.every;
        if (every !== null)
            setInterval(() => this.rest(), every).unref?.();
        const meterEvery = options.meterEvery === undefined ? 2_500 : options.meterEvery;
        if (meterEvery !== null)
            setInterval(() => this.meters(), meterEvery).unref?.();
    }
    viewers(port) {
        const { followers, activityIs, held, stated, showing, feeding, projects, unviewed } = this;
        return new Viewers(port, { followers, activityIs, held, stated, showing, feeding, projects, unviewed });
    }
    terminal(port) {
        return new RunLifecycle({
            ...port,
            now: () => this.now(),
            log: line => this.log(`${this.policy.prefix}: ${line}`),
            runs: this.runs,
            program: () => this.program,
            attach: (...args) => this.attach(...args),
            settle: run => this.settle(run),
            track: run => this.track(run),
            forget: id => { void this.recorder?.forget(id); },
            tell: run => this.tell(run),
        }, NOTICES_AT_ONCE);
    }
    /** Prefer the terminal's own process. A recorded head is only safe if nobody else holds it. */
    async track(run) {
        if (run.what !== 'session' || run.ended || run.joined || !run.settled)
            return;
        run.trackedAt = this.now();
        const running = await this.running();
        let now = null;
        if (running.known) {
            const mine = running.active.find((one) => one.pid !== null && one.pid === run.pty.pid);
            if (mine && this.program.isId(mine.session))
                now = mine.session;
        }
        if (!now) {
            const head = await this.head(run.projectPath, run.settled, running);
            const { background, open } = this.others(running, head);
            if (head !== run.settled && !background && !open)
                now = head;
        }
        if (!now || now === (run.switchedTo ?? run.settled) || run.ended)
            return;
        await this.moveTo(run, now, running);
    }
    claim(run, root, id = null) {
        return this.viewed.claim(run, root, id);
    }
    sighted(projectPath, id, via, label = '') {
        return this.viewed.sighted(projectPath, id, via, label);
    }
    show(page, showing) {
        return this.viewed.show(page, showing);
    }
    feeds(page) {
        return this.viewed.feeds(page);
    }
    unshow(page) {
        this.viewed.unshow(page);
    }
    showingIn(projectPath) {
        return this.viewed.showingIn(projectPath);
    }
    told(projectPath, assigned) {
        this.viewed.told(projectPath, assigned);
    }
    look(run, viewer, looking) {
        this.viewed.look(run, viewer, looking);
    }
    keepLooked(run) {
        this.viewed.keepLooked(run);
    }
    lookedAt(projectPath, id) {
        return this.viewed.lookedAt(projectPath, id);
    }
    entered(projectPath, id, state) {
        return this.viewed.entered(projectPath, id, state);
    }
    subscribe(follower) {
        return this.viewed.subscribe(follower);
    }
    rest() {
        return this.viewed.rest();
    }
    detach(run, viewer) {
        this.viewed.detach(run, viewer);
    }
    resize(run, cols, rows) {
        this.viewed.resize(run, cols, rows);
    }
    keepDecision(projectPath, id, decision) {
        this.viewed.keepDecision(projectPath, id, decision);
    }
    meters() {
        return Promise.all([...this.runs.values()].filter((run) => run.what === 'session' && !run.ended && run.viewers.size > 0).map((run) => this.meter(run)));
    }
    changed() {
        this.offerMoves();
        for (const follower of this.followers) {
            const rows = this.activity(follower.project ?? null);
            const text = JSON.stringify(rows);
            if (text === this.activityIs.get(follower))
                continue;
            this.activityIs.set(follower, text);
            follower.activity?.(rows);
        }
    }
    raise(notice) {
        const taker = [...this.followers].reverse().find((one) => one.notices);
        if (taker)
            return taker.notice(notice);
        this.held.push(notice);
        if (this.held.length > 32)
            this.held.shift();
    }
    commandSent(_run, _which, _now) { }
    command(run, which) {
        if (!Object.hasOwn(COMMANDS, which))
            return 'That is not something here.';
        const why = this.readiness(run);
        if (why)
            return why;
        const text = COMMANDS[which];
        const now = this.now();
        /* Pressed by the person themself, and sent: it does not hold Kehikot's typing back as their keys would (`typedLately`). */
        run.prompt = { chars: 0, sentAt: now + ENTER_AFTER, sent: true };
        run.touched = true;
        run.stirredAt = now;
        run.attendedAt = now;
        run.typedAt = now;
        this.commandSent(run, which, now);
        this.typeAtPrompt(run, text);
        this.log(`${this.policy.prefix}: ${text} typed into ${run.settled}, on a person's press in the page`);
        void this.meter(run);
        return true;
    }
    typedLately(run) {
        return !run.prompt.sent && run.typedAt > 0 && this.now() - run.typedAt < TYPING_QUIET_MS;
    }
    deliveryState(run) {
        const state = this.standing(run).state;
        return (state === 'idle' || state === 'busy') && this.typedLately(run) ? 'typing' : state;
    }
    readiness(run) {
        const stands = this.standing(run);
        return stands.state === 'idle' ? null : stands.why;
    }
    release(run) {
        const held = run.holding ?? [];
        run.holding = null;
        if (run.ended)
            return;
        for (const data of held)
            this.type(run, data);
    }
    typeAtPrompt(run, text) {
        run.holding = [];
        run.pty.write(text);
        setTimeout(() => {
            if (run.ended) {
                run.holding = null;
                return;
            }
            run.pty.write('\r');
            setTimeout(() => this.release(run), HELD_AFTER).unref?.();
        }, ENTER_AFTER).unref?.();
    }
    afterState(_run) { }
    become(run, state) {
        if (run.state === state || run.switchedTo)
            return;
        /* The kit's one live state (`liveState`): a conversation with no turn yet is at an empty prompt and has asked
           nothing; working or finishing is a turn; seen is on screen now, or a question looked at before. Null is a run
           that stopped. */
        const live = state === null ? null : liveState(run.state, { said: state, turned: hadTurn(run), looking: run.looking.size > 0, looked: state === 'needs-you' && this.lookedAt(run.projectPath, run.settled) });
        if (state !== null && !live) {
            if (!run.joined || !this.policy.quietJoined)
                this.log(`${this.policy.prefix}: ${run.settled ?? run.id} said it is waiting before its first turn — not taken as needing anyone`);
            return;
        }
        /* Its turns are not heard: one that goes back to work has left what it was told before (`tellUnheard`). */
        if (state === 'working' && run.secret === null)
            run.turnEnd = null;
        run.state = state;
        run.stateSince = this.entered(run.projectPath, run.settled ?? run.id, state);
        if (live)
            run.turned = live.turned;
        run.seen = live ? live.seen : run.looking.size > 0;
        if (state !== 'needs-you')
            this.policy.leavingQuestion?.(run);
        if (state === 'finished' && run.secret !== null)
            run.idleAt = Math.max(run.idleAt, run.stateSince);
        this.markWorking(run.projectPath, run.settled, state, !run.joined, (run.background || 0) + (run.crons || 0));
        /* Seen because somebody has it on screen as it comes to wait: written, so that it stays seen. */
        if (run.looking.size > 0)
            this.keepLooked(run);
        this.tell(run);
        void this.meter(run);
        this.afterState(run);
        if (state !== 'needs-you' && state !== 'finished')
            return;
        /* A turn that ended needing the person (protocol 2.55.0: a decision, a stall) is told in the words
           of how it ended, and drawn as needing them (`noticeLine`). */
        const end = state === 'finished' ? endOf(run) : null;
        this.notice(run, state, end?.state === 'attention' ? this.policy.noticeAsks(end) : undefined);
    }
    noticeLabel(run) {
        return this.policy.saidName({ label: run.label, projectPath: run.projectPath, id: run.settled ?? run.id, started: run.startedAt });
    }
    notice(run, state, asks) {
        if (run.looking.size > 0)
            return;
        const ration = run.notices;
        ration.left = Math.min(NOTICES_AT_ONCE, ration.left + (this.now() - ration.at) / NOTICE_EVERY);
        ration.at = this.now();
        if (ration.left < 1)
            return;
        ration.left -= 1;
        const at = run.at;
        this.noticed += 1;
        this.raise({
            seq: this.noticed,
            session: run.settled ?? run.id,
            state,
            label: this.noticeLabel(run),
            projectPath: run.projectPath,
            epic: at?.epic ?? null,
            parts: (at?.parts ?? []).map((id, index) => at?.partNames?.[index] || id),
            kehikko: at?.kehikkoName ?? '',
            partIds: [...(at?.parts ?? [])],
            ...(at?.space ? { space: at.space } : {}),
            kehikkoKey: at?.kehikko && 'key' in at.kehikko ? at.kehikko.key : null,
            ...(asks ? { asks } : {}),
            at: this.now(),
        });
    }
    tell(run) {
        const stated = { session: run.settled ?? run.id, state: run.state, since: run.stateSince };
        for (const viewer of run.viewers)
            viewer.say({ ...stated });
        for (const follower of this.followers)
            follower.state(stated);
        this.changed();
    }
}
/** Sessions whose program follows recorded heads and accepts single-key answers. */
export class ForegroundRuns extends LiveRuns {
    metered = new WeakMap();
    titlesAsked = new Map();
    titling = new Map();
    programTitles = new Map();
    watched;
    attach(run, viewer, cols, rows, how, watched = true) {
        this.viewed.attach(run, viewer, cols, rows, how, watched);
    }
    noticeOf(one) {
        if (one.state !== 'needs-you' && one.state !== 'finished')
            return;
        /* Not news: no turn yet, or a question seen before (`needsYou`). */
        if (one.state === 'needs-you' && (!one.turned || one.seen))
            return;
        const at = one.at;
        this.noticed += 1;
        this.raise({
            seq: this.noticed,
            session: one.session,
            state: one.state,
            label: this.policy.saidName({ label: one.label, projectPath: one.projectPath, id: one.session }),
            projectPath: one.projectPath,
            epic: at.epic,
            parts: at.parts.map((id, index) => at.partNames?.[index] || id),
            kehikko: at.kehikkoName ?? '',
            partIds: [...at.parts],
            ...(at.space ? { space: at.space } : {}),
            kehikkoKey: at.kehikko && 'key' in at.kehikko ? at.kehikko.key : null,
            at: this.now(),
        });
    }
    learnTitles(places, projectPath) {
        const now = Date.now();
        const ids = Object.values(places.places)
            .filter((entry) => entry.sessions.length > 1)
            .flatMap((entry) => entry.sessions)
            .filter((id) => !places.sessions[id]?.label && !this.programTitles.has(id) && now - (this.titlesAsked.get(id) ?? 0) > 60_000);
        if (ids.length === 0)
            return;
        for (const id of ids)
            this.titlesAsked.set(id, now);
        const asking = this.program.sessions(projectPath, ids).then((listed) => {
            let learned = false;
            for (const one of listed) {
                if (!one.label || this.programTitles.get(one.id) === one.label)
                    continue;
                this.programTitles.delete(one.id);
                this.programTitles.set(one.id, one.label);
                learned = true;
            }
            while (this.programTitles.size > 4096)
                this.programTitles.delete(this.programTitles.keys().next().value);
            while (this.titlesAsked.size > 4096)
                this.titlesAsked.delete(this.titlesAsked.keys().next().value);
            if (learned)
                this.recount(projectPath);
        }, (error) => this.log(`${this.policy.prefix}: what ${this.policy.name} calls the other conversations of a space could not be read — ${error instanceof Error ? error.message : String(error)}`));
        this.titling.set(projectPath, asking);
    }
    async inboxOf(projectPath) {
        this.recount(projectPath);
        await this.titling.get(projectPath);
        return this.activity(projectPath);
    }
    async meter(run, viewer) {
        if (run.what !== 'session' || run.ended)
            return;
        const session = run.settled;
        const context = session ? await this.contextOf(run.projectPath, session).catch(() => null) : null;
        if (run.ended || run.settled !== session)
            return;
        const said = { session: session ?? run.id, context, ready: this.readiness(run) };
        const text = JSON.stringify(said);
        if (viewer)
            viewer.say({ meter: said });
        const was = this.metered.get(run);
        if (was === text)
            return;
        this.metered.set(run, text);
        for (const one of run.viewers)
            if (one !== viewer)
                one.say({ meter: said });
        const before = was ? JSON.parse(was) : null;
        if (!before || before.session !== said.session || JSON.stringify(before.context) !== JSON.stringify(context)) {
            for (const follower of this.followers)
                follower.context?.({ session: said.session, context });
        }
    }
    async head(projectPath, id, running) {
        const held = new Map((await this.program.sessions(projectPath, [id])).map((one) => [one.id, one]));
        const live = new Set(running?.known ? running.active.map((one) => one.session) : []);
        for (const run of this.runs.values())
            if (run.settled)
                live.add(run.settled);
        return this.watchSetup().headOf(id, held, live);
    }
    watchPort() {
        return sessionWatch({
            ...this.watchSetup(),
            every: this.watchEvery,
            now: () => this.now(),
            log: line => this.log(`${this.policy.prefix}: ${line}`),
            runs: this.runs,
            followers: this.followers,
            toldAdopted: this.toldAdopted,
            stated: this.stated,
            program: this.program,
            titles: this.programTitles,
            learnTitles: this.learnTitles.bind(this),
            find: this.find.bind(this),
            changed: this.changed.bind(this),
            noticeOf: this.noticeOf.bind(this),
            placed: this.placed.bind(this),
            become: this.become.bind(this),
            entered: this.entered.bind(this),
            moveTo: this.moveTo.bind(this),
            running: this.running.bind(this),
        });
    }
    followSessions({ sameProject, root, sight, took }) {
        const { projects, unviewed, extras } = this;
        const port = this.watchPort();
        this.watched = new Watch(port, { projects, unviewed, extras });
        return this.viewers({
            ...port,
            grace: this.grace,
            quiet: this.quiet,
            stale: this.stale,
            heldWait: this.heldWait,
            escapedEnter: () => this.program.escapedEnter,
            answersWithoutEnter: true,
            isId: (id) => this.program.isId(id),
            sessions: () => this.sessions(),
            activity: (project) => this.activity(project),
            meter: (run, viewer) => this.meter(run, viewer),
            readiness: (run) => this.readiness(run),
            settle: (run) => this.settle(run),
            foldersChanged: (run) => this.foldersChanged(run),
            /* A task's brief: held whether or not it has been recorded, and asking the person something first until it is taken. */
            holds: (run) => Boolean(run.briefed),
            keeps: (run) => Boolean(run.briefed) && !took(run),
            typed: (run, at) => run.reminder.person(at),
            know: (projectPath) => this.watched.know(projectPath),
            kick: () => this.watched.kick(),
            keepWatching: () => this.watched.keepWatching(),
            recount: (projectPath) => this.watched.recount(projectPath),
            toldResumed: (run) => this.watched.toldResumed(run),
            sameProject, root, sight,
        });
    }
    get watching() {
        return this.watched.watching;
    }
    know(projectPath) {
        this.watched.know(projectPath);
    }
    recovered(projectPath) {
        return this.watched.recovered(projectPath);
    }
    readCutOffs(projectPath, now = false) {
        return this.watched.readCutOffs(projectPath, now);
    }
    heardPrompt(id, at) {
        this.watched.heardPrompt(id, at);
    }
    engagedAfter(projectPath, id, since, working, sent = false) {
        return this.watched.engagedAfter(projectPath, id, since, working, sent);
    }
    recount(projectPath) {
        this.watched.recount(projectPath);
    }
    markWorking(projectPath, id, state, held = true, waking = 0) {
        this.watched.markWorking(projectPath, id, state, held, waking);
    }
    keepWatching() {
        this.watched.keepWatching();
    }
    watch() {
        return this.watched.watch();
    }
}
