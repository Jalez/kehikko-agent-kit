import { sessionDoors, foregroundSession, SessionLaunches } from './lifecycle.js';
import { TELL_ENV, TERM, ASLEEP_FOR, RESUME_SETTING, CUTOFF_TAIL } from '../serve/session-server.js';
import { announceSession } from './session.js';
import { canOpenExactAt, releaseStart } from '../record/attachment.js';
import { turnReminder, TURN_KINDS, DECISION_EVENT, RESEARCH_COMPLETE_EVENT, toldReply, TURN_REMINDER, } from 'kehikot-module-protocol';
import { kill } from './pty.js';
import { FOUND_MOST } from '../serve/research.js';
import { Guards, Tokens } from './tokens.js';
import { WorkQueueLookup } from '../serve/work-queue.js';
import { SessionOpener } from './open.js';
import { deliverySessions } from '../serve/delivery.js';
import { workFactsOf, startingHost, toolReporter, askHost, pasted } from 'kehikot-module-protocol/serve';
import { tailOfFile, projectIdAt } from '../record/live-files.js';
import { ForegroundRuns } from './live.js';
import { Restarts } from './restarts.js';
import {} from '../serve/host-place.js';
import { placeOf } from './place.js';
import { decisionReply } from '../serve/told.js';
import { chatDecision } from './decision-commands.js';
import { RunDecisions } from './run-decisions.js';
import { spaceOf } from '../page/place.js';
import { FactsPush } from '../serve/facts-push.js';
import { QuestionWakes } from '../serve/answer-wake.js';
import { heldNow } from './held.js';
import { ToolCalls } from './tool-calls.js';
import { CLOSED } from './opening.js';
/** The host-facing state of one foreground server. Its maps never span module instances. */
export class SessionRuns extends ForegroundRuns {
    tokens;
    restarts;
    switchedToken(_token) {
        return false;
    }
    /** Install the three record-backed services only after the viewer/watch port exists. */
    bindRecord(tokens, guards, restarts) {
        this.tokens = new Tokens(this.sessionTokens(tokens), { issued: this.issued, placed: this.services.placedKeys, unviewed: this.unviewed });
        const guard = new Guards(guards, this.guardsKept);
        this.restarts = new Restarts(restarts);
        return guard;
    }
    reporting(able, mint, projectPath, projectId) {
        return { ...this.secretFor(!!able.tells, mint), projectId: projectId ?? projectIdAt(projectPath) };
    }
    secretFor(tells, mint) {
        const port = this.port();
        const enabled = port !== null && tells;
        return { port, tells: enabled, secret: enabled ? mint() : null };
    }
    hookGuards(queue) {
        return {
            keepGuards: (one, guards) => this.keepGuards(one, guards),
            keptGuards: (one) => this.keptGuards(one),
            workQueue: () => queue.fresh(),
        };
    }
    listing(program, hostDoors, withOwnDoor, folders) {
        return this.sessionRestarts(program, (asked) => (this.options.doors ?? hostDoors)(asked), withOwnDoor, folders);
    }
    initialize(guards, listing, timers, queue) {
        this.guards = this.bindRecord(this.services.tokens, guards, listing);
        this.startTimers(timers);
        this.workQueue = this.queueFor(...queue);
    }
    guardRecord() {
        return {
            ...this.watchPort(),
            readGuards: this.services.readKeptGuards,
            writeGuards: this.services.writeKeptGuards,
        };
    }
    fileGuardOptions(program, host, posting) {
        return {
            ...this.guardOptions(program, host, posting),
            kitOf: (one) => this.kitOf(one),
            toldFile: (one) => this.toldFileOf(one),
        };
    }
    guardOptions(program, host, posting) {
        return { program, ...this.guardHistory(), host, ...(posting ? { posting } : {}) };
    }
    guardHistory() {
        return {
            startedOf: (one) => this.startedOf(one),
            keptGuards: (one) => this.keptGuards(one),
            keepGuards: (one, guards) => this.keepGuards(one, guards),
        };
    }
    /** Recheck a scoped resume at the spawn boundary after preparing the terminal. */
    exactLaunchRefusal(projectPath, asked) {
        if (!asked.exact)
            return null;
        const read = this.services.readPlaces(projectPath);
        const projectId = asked.projectId ? projectIdAt(projectPath) : null;
        if (!asked.session || asked.copy || (projectId && projectId !== asked.projectId) ||
            !read.ok || !canOpenExactAt(read.value, this.services.tokens.placeKey(asked.place), asked.session)) {
            return { code: CLOSED.refused, why: 'That conversation is unavailable at this space.' };
        }
        return null;
    }
    announce(run, place, port) {
        this.runs.set(run.id, run);
        announceSession(run, {
            ...port,
            readPlaces: this.services.readPlaces,
            watch: () => this.keepWatching(),
            log: (line) => this.log(`${this.policy.prefix}: ${line}`),
        });
        this.recount(run.projectPath);
        if (run.settled && !port.exact)
            this.remember(run, place);
        this.follow(run);
        return run;
    }
    /** An exact resume retains its recorded scope without claiming a new placement. */
    announceOpening(run, asked, port) {
        if (asked.exact)
            run.place = null;
        return this.announce(run, asked.place, { ...port, exact: asked.exact });
    }
    promptBegan(run) {
        run.told = null;
        run.reminder.prompt(this.now());
        if (run.turnEnd) {
            run.turnEnd = null;
            this.changed();
        }
    }
    finishRecord(run, label) {
        this.questions.fileQuestions(run);
        this.updateLabel(run, label);
    }
    watchSetup() {
        return this.watchFiles(this.services.files, (path, id, request) => this.start(path, id, request));
    }
    watchFiles(port, start) {
        return this.sessionWatch({ ...port, read: this.services.readPlaces, resumes: (project) => this.services.readSettings(project).resumeCutOff }, start);
    }
    sessionWatch(port, start) {
        return {
            setting: RESUME_SETTING,
            ...port,
            wake: (projectPath, id, at) => start(projectPath, id, {
                what: 'session',
                projectPath,
                projectId: projectIdAt(projectPath),
                place: placeOf(at),
                session: id,
                unwatched: true,
                cols: 120,
                rows: 40,
            }),
            tail: (file) => tailOfFile(file, CUTOFF_TAIL),
        };
    }
    sessionTokens(port) {
        return {
            ...this.watchPort(),
            ...port,
            isId: (id) => this.program.isId(id),
            isToken: (token) => this.services.token.test(token),
            stepOf: (run, conversation) => (run && (run.settled ?? run.id) === conversation ? run.step : undefined),
            standing: (run) => this.standing(run),
            work: (folder, project) => workFactsOf(folder, { project }),
            toldFile: (token) => this.toldFileOf(token),
        };
    }
    sessionRestarts(program, doors, own, folders) {
        return {
            ...this.watchPort(),
            folders,
            doorsAt: (run, kehikko) => doors({ projectPath: run.projectPath, projectId: run.projectId, token: run.token, kehikko }),
            withOwn: (list, token) => own(list, this.host(), token) ?? list,
            listing: { located: () => program.find().file, supports: (file) => program.supports(file), active: (file) => program.active(file) },
        };
    }
    hookHistory() {
        return {
            startedOf: (one) => this.startedOf(one),
            doorsOf: (one) => this.doorNamesOf(one),
            toldFile: (one) => this.toldFileOf(one),
            kitOf: (one) => this.kitOf(one),
            told: this.told.bind(this),
            log: this.log,
            later: (run, ms) => setTimeout(run, ms).unref?.(),
            spacesTree: (project) => askHost('spaces.tree', {}, { module: this.services.module, project }).then((asked) => (asked.ok ? asked.data.tree : null)),
        };
    }
    promptStanding(run) {
        if (run.what !== 'session' || run.ended)
            return { state: 'unknown', why: 'The session is not running.' };
        if (!run.settled)
            return { state: 'unknown', why: 'Nothing has been said in this conversation yet.' };
        if (run.prompt.chars > 0)
            return { state: 'typing', why: `Something is typed at ${this.policy.name}’s prompt and not sent. Send it or clear it first.` };
        const said = [];
        const busy = `${this.policy.name} is working. Compact and Clear wait until it is back at its prompt.`;
        const asking = `${this.policy.name} is waiting for an answer on screen.`;
        if (run.state !== null)
            said.push({
                at: run.stateSince,
                idle: run.state === 'finished',
                why: run.state === 'needs-you' ? asking : busy,
                taken: 0,
                state: run.state === 'needs-you' ? 'asks' : 'busy',
            });
        if (run.status !== null) {
            said.push({
                at: run.statusAt,
                idle: run.status === 'idle',
                why: run.status === 'waiting' ? asking : run.status === 'shell' ? 'A shell command is running in it.' : busy,
                taken: run.statusTaken,
                state: run.status === 'waiting' ? 'asks' : run.status === 'shell' ? 'unknown' : 'busy',
            });
        }
        const newest = said.sort((a, b) => b.at - a.at)[0];
        if (!newest)
            return { state: 'unknown', why: `It is not known yet whether ${this.policy.name} is waiting at its prompt.` };
        if (!newest.idle)
            return { state: newest.state, why: newest.why };
        if (newest.at <= run.prompt.sentAt + newest.taken && this.now() - run.prompt.sentAt < 5_000)
            return { state: 'busy', why: `${this.policy.name} has not been seen at its prompt since a line was sent to it.` };
        return { state: 'idle', why: '' };
    }
    toldOf(token) {
        return this.tokens.toldOf(token);
    }
    toldFor(projectPath, session) {
        return this.tokens.toldFor(projectPath, session);
    }
    async install(asked, viewer) {
        return this.lifecycle.install(asked, viewer);
    }
    guards;
    workQueue;
    keepGuards(token, guards, kit) {
        this.guards.keepGuards(token, guards, kit);
    }
    keptGuards(token, kit) {
        return this.guards.keptGuards(token, kit);
    }
    queueFor(find, kept, hook, write) {
        const queue = new WorkQueueLookup(find ?? (async () => []), find ? kept() : null, this.now);
        queue.onChange((value) => {
            const line = hook(value);
            for (const run of this.runs.values())
                if (run.plugin && !run.ended)
                    write(run.plugin, line);
        });
        return queue;
    }
    sessionTerminal(port) {
        return this.terminal({
            closed: CLOSED,
            home: port.home,
            environment: () => ({ ...port.environment(), TERM }),
            screen: (cols, rows) => this.options.screen(cols, rows),
            spawn: (...args) => this.options.spawn(...args),
            create: port.create,
            cleanup: (run) => {
                if (run.token)
                    this.facts.ended(run.token);
                port.remove(run);
            },
            release: port.release,
        });
    }
    recordedStart(run, written) {
        if (!written.ok)
            this.log(`${this.policy.prefix}: ${written.error}`);
        run.place = null;
        if (run.state)
            this.markWorking(run.projectPath, run.settled, run.state, !run.joined);
    }
    placed(run, listed, at) {
        if (listed && 'status' in listed && listed.status && 'statusTaken' in run && typeof run.statusTaken === 'number') {
            this.statusAt(run, listed.status, 5_000, at);
        }
    }
    statusAt(run, status, taken, at = this.now()) {
        const before = this.readiness(run);
        run.status = status;
        run.statusAt = at;
        run.statusTaken = taken;
        if (status === 'idle')
            run.idleAt = Math.max(run.idleAt, at);
        if (this.readiness(run) !== before)
            void this.meter(run);
    }
    async finishResearch(taskOf, isResearch, run, agent, agentType) {
        const started = run.agents.get(agent);
        run.agents.delete(agent);
        const told = run.told && run.told.event === RESEARCH_COMPLETE_EVENT && started !== undefined && run.told.at >= started ? run.told : null;
        if (told)
            run.told = null;
        let found = told ? { event: told.event, label: told.label } : null;
        if (!found) {
            const task = await taskOf(agent).catch(() => null);
            if (isResearch({ agentType, task }))
                found = { event: 'research-complete', label: task || (agentType ? `${agentType} subagent` : 'A subagent') };
        }
        if (!found || run.ended || run.looking.size > 0)
            return;
        run.found = [...run.found.filter((one) => one.agent !== agent), { agent, ...found, at: this.now() }].slice(-FOUND_MOST);
        this.changed();
    }
    resolve(project, session, edit) {
        const result = this.services.markSession(project, session, edit);
        if (!result.ok)
            return this.log(result.error);
        this.recount(project);
    }
    decisionProject(token) {
        if (!this.services.token.test(token) || this.switchedToken(token))
            return;
        const known = this.startedOf(token)?.projectPath ?? this.services.placedKeys.get(token);
        if (known)
            return known;
        for (const project of this.projects) {
            const read = this.services.readPlaces(project);
            if (read.ok && this.services.byToken(read.value, token))
                return project;
        }
    }
    received(token, messages) {
        this.questions.received(token, messages);
    }
    reports = {
        projects: this.projects,
        toldAdopted: this.toldAdopted,
        now: () => this.now(),
        know: this.know.bind(this),
        changed: () => this.changed(),
        keepDecision: this.keepDecision.bind(this),
        answerWay: this.answerWay.bind(this),
        activity: this.activity.bind(this),
        shownIn: this.shownIn.bind(this),
        switchedToken: this.switchedToken.bind(this),
    };
    tellAdopted(token, kind, label, choices) {
        return this.services.tellAdopted(this.reports, token, kind, label, choices);
    }
    tellVouched(token, kind, label, place, choices) {
        return this.services.tellVouched(this.reports, token, kind, label, place, choices);
    }
    tellFinished(token, kind, label, choices) {
        if (!this.services.token.test(token) || !TURN_KINDS.includes(kind))
            return null;
        const run = [...this.runs.values()].find((one) => one.what === 'session' && !one.ended && one.token === token);
        if (!run || run.switchedTo)
            return null;
        const words = label
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, kind === 'needs-decision' ? 1000 : 120);
        if (run.secret === null)
            return this.services.tellUnheard(this.reports, (session, end) => this.questions.askDecision(session, end), run, token, kind, words, choices);
        run.told = { event: kind, choices, label: words || (kind === RESEARCH_COMPLETE_EVENT ? run.label || 'Research' : ''), at: this.now() };
        if (kind === RESEARCH_COMPLETE_EVENT && this.services.subagents && run.agents.size)
            return 'Noted. The person is told “Research complete” when this turn ends, or when the subagent saying this finishes.';
        const way = this.answerWay(token, run.projectPath, run.settled ?? run.id);
        return kind === DECISION_EVENT && way !== 'typed'
            ? decisionReply(run.told.label, 'turn-end', way)
            : toldReply({ kind: kind, label: run.told.label }, true);
    }
    stopTask(asked) {
        const run = this.find(asked) ?? this.find(this.sessionOf(asked));
        if (this.services.rejectSwitchedStop && run?.switchedTo)
            return { outcome: 'gone', why: '' };
        const id = run ? run.id : asked;
        if (!this.taskIds.has(asked) && !this.taskIds.has(id) && !(run?.settled && this.taskIds.has(run.settled)))
            return { outcome: 'gone', why: '' };
        if (!run || run.what !== 'session' || run.ended)
            return { outcome: 'stopped', why: '' };
        this.end(run.id);
        this.log(`${this.policy.prefix}: stopped task ${run.settled ?? run.id}, as the host asked`);
        return { outcome: 'stopped', why: '' };
    }
    activity(project = null) {
        return this.services.currentActivity((row) => this.outlived(row), this.runs.values(), project, this.unviewed.values(), [...this.extras.values()].flat().concat([...this.toldAdopted.values()]));
    }
    decisions;
    get questions() {
        return (this.decisions ??= new RunDecisions({
            module: this.services.module,
            now: () => this.now(),
            changed: () => this.changed(),
            owner: (token) => {
                const project = this.decisionProject(token);
                if (!project)
                    return;
                const read = this.services.readPlaces(project);
                const hit = read.ok && this.services.byToken(read.value, token);
                if (hit)
                    return { project, session: hit.id };
            },
            resolve: (project, session, edit) => this.resolve(project, session, edit),
            keepDecision: (project, session, question) => this.keepDecision(project, session, question),
        }));
    }
    taskWatches = new Map();
    taskRun(session) {
        const run = this.find(session);
        if (!run || run.ended || run.switchedTo || run.copyOf)
            return null;
        if ((run.settled ?? run.id) === session)
            return run;
        return run.id === session && this.taskIds.has(session) ? run : null;
    }
    taskPlace(run) {
        const place = run.at ?? run.place;
        if (!place)
            return null;
        const kehikko = place.kehikko;
        const canvas = kehikko ? ('key' in kehikko ? kehikko.key : kehikko.id) : null;
        return JSON.stringify([this.services.tokens.placeKey(place), canvas]);
    }
    /** Permit a task view to attach to this exact terminal instance and scope. */
    taskWatch(session, projectPath) {
        const run = this.taskRun(session);
        if (!run)
            return null;
        if (projectPath) {
            const root = this.services.tokens.root(projectPath);
            if (!root.ok || root.value !== run.projectPath)
                return null;
        }
        const read = this.services.readPlaces(run.projectPath);
        if (!read.ok)
            return null;
        const handle = crypto.randomUUID();
        this.taskWatches.set(handle, {
            run: new WeakRef(run), session, settled: run.settled, projectPath: run.projectPath, projectId: run.projectId,
            key: run.key, viewedAt: this.taskPlace(run), home: this.services.tokens.homeOf(read.value, run.settled ?? session),
        });
        if (this.taskWatches.size > 512)
            this.taskWatches.delete(this.taskWatches.keys().next().value);
        return { watch: handle, watchSession: run.settled };
    }
    /** A stale watch cannot reopen a terminal or change placement. */
    watchOne(asked, viewer) {
        const watch = this.taskWatches.get(asked.handle);
        const run = watch?.run.deref();
        const refused = { code: CLOSED.refused, why: 'That conversation is not running here now.' };
        if (!watch || !run || this.taskRun(watch.session) !== run ||
            run.projectPath !== watch.projectPath || run.projectId !== watch.projectId ||
            run.key !== watch.key || this.taskPlace(run) !== watch.viewedAt ||
            (watch.settled && run.settled !== watch.settled))
            return refused;
        const read = this.services.readPlaces(run.projectPath);
        if (!read.ok)
            return refused;
        const home = this.services.tokens.homeOf(read.value, run.settled ?? watch.session);
        // An unsettled task can acquire its first durable ID and home in the same terminal.
        const firstHome = !watch.settled && !watch.home && run.settled && home === watch.key;
        if (home !== watch.home && !firstHome)
            return refused;
        watch.settled = run.settled;
        watch.home = home;
        this.attach(run, viewer, asked.cols, asked.rows, 'attached', !asked.unwatched);
        return run;
    }
    outlived(row) {
        if (row.event === DECISION_EVENT)
            return false;
        const session = row.id.startsWith('cut-off:') || row.id.startsWith('resumed:') ? row.id.slice(8) : row.state === 'attention' && !row.id.includes(':') ? row.id : null;
        return session !== null && this.engagedAfter(row.project, session, row.since, false);
    }
    /** Only a prompt bearing the record's current token may close its question. */
    addressPrompt(session, token, prompt) {
        if (!prompt || !token || !this.program.isId(session))
            return null;
        const project = this.decisionProject(token);
        if (!project)
            return null;
        let addressed = null;
        const result = this.services.markSession(project, session, (entry) => {
            addressed = entry.token === token ? chatDecision(entry, prompt, this.now()) : null;
            return addressed !== null;
        });
        if (!result.ok) {
            this.log(result.error);
            return null;
        }
        if (addressed)
            this.recount(project);
        return addressed;
    }
    updateLabel(run, label) {
        if (label && label !== run.label) {
            run.label = label;
            for (const viewer of run.viewers)
                viewer.say({ label, session: run.settled });
            this.changed();
        }
    }
    taskIds = new Set();
    readOnlyIds = new Set();
    guardsKept = new Map();
    delivery = null;
    answersOnly = new Set();
    wakes = new QuestionWakes();
    asleep = new Map();
    issued = new Map();
    host() {
        return this.options.host !== undefined ? this.options.host : startingHost();
    }
    toolCalls = null;
    get calls() {
        return (this.toolCalls ??= new ToolCalls(this.options.tools ?? (this.host() === null ? null : toolReporter({ module: this.services.module }))));
    }
    called(token, phase) {
        try {
            if (token && this.services.token.test(token) && this.startedOf(token))
                this.calls.note(token, phase);
        }
        catch (error) {
            this.log(`${this.policy.prefix}: a tool call could not be told to Kehikot — ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    runOf(key) {
        for (const run of this.runs.values())
            if (run.what === 'session' && !run.ended && (run.settled === key || run.id === key))
                return run;
        return null;
    }
    knownProjects() {
        return this.watched.knownProjects();
    }
    issue(token, started) {
        this.tokens.issue(token, started);
    }
    doorNamesOf(token) {
        return this.tokens.doorNamesOf(token);
    }
    kitOf(token) {
        return this.tokens.kitOf(token);
    }
    restartEnds() {
        return heldNow({ now: () => this.now(), runs: () => this.runs.values(), standing: (run) => this.standing(run), holds: (run) => Boolean(run.briefed) });
    }
    async doorsChanged(id) {
        return this.restarts.doorsChanged(id);
    }
    foldersChanged(run) {
        return this.restarts.foldersChanged(run);
    }
    settingsSaved(projectPath) {
        this.restarts.settingsSaved(projectPath);
    }
    restartIn(id, why = 'moved') {
        return this.restarts.restartIn(id, why);
    }
    async running(file) {
        return this.restarts.running(file);
    }
    others(running, session) {
        return this.restarts.others(running, session);
    }
    toldNothing(token, vouched) {
        this.log(`${this.policy.prefix}: tell_finished was refused — ${token ? 'a key came' : 'no key came'}; ${this.projects.size} project${this.projects.size === 1 ? '' : 's'} searched; no run or record held it; the host knew it: ${vouched}`);
    }
    shownIn(projectPath) {
        return [...this.followers].some((one) => one.notices && one.activity !== undefined && (one.project ?? projectPath) === projectPath);
    }
    answerWay(token, projectPath, id) {
        if (!this.placeOf(token, projectPath))
            return 'unreachable';
        const wake = this.services.readSettings(projectPath).wakeOnMessages;
        const run = this.runOf(id);
        const here = run !== null && run.token !== null && (run.joined === null || run.owned);
        if (!here)
            return wake ? 'elsewhere' : 'elsewhere-waits';
        if (!wake)
            return 'waits';
        return run?.copyOf ? 'copy' : 'typed';
    }
    recorded() {
        this.changed();
    }
    factsPush = null;
    get facts() {
        return (this.factsPush ??= new FactsPush({
            tell: (token) => this.host() === null
                ? Promise.resolve(false)
                : askHost('content.changed', { topic: 'facts', token }, { module: this.services.module }).then((asked) => asked.ok, () => false),
            digest: (token) => this.factsDigest(token),
            ...(this.host() === null ? {} : { host: { module: this.services.module, live: () => this.liveTokens() } }),
        }));
    }
    factsOffered = new Map();
    factsDigest(token) {
        const run = [...this.runs.values()].find((one) => one.what === 'session' && one.token === token && !one.ended);
        if (!run || (this.services.skipSwitchedDigest && run.switchedTo))
            return null;
        const state = this.standing(run).state;
        const working = state === 'busy' || state === 'asks' ? true : state === 'idle' || state === 'typing' ? false : null;
        return JSON.stringify([run.at ?? null, working, run.cwd ?? null]);
    }
    *liveTokens() {
        for (const run of this.runs.values())
            if (run.what === 'session' && run.token && !run.ended && !(this.services.skipSwitched && run.switchedTo))
                yield run.token;
        for (const one of this.unviewed.values()) {
            const read = this.services.readPlaces(one.projectPath);
            const token = read.ok && Object.hasOwn(read.value.sessions, one.session) ? read.value.sessions[one.session].token : undefined;
            if (token && !(this.services.skipSwitched && this.switchedToken(token)))
                yield token;
        }
    }
    offerMoves() {
        if (!this.services || !this.options)
            return;
        for (const run of this.runs.values())
            if (run.what === 'session' && run.token && !run.ended)
                this.facts.moved(run.token);
        for (const one of this.unviewed.values()) {
            const said = JSON.stringify([one.at, one.state, ...this.services.seen(one)]);
            if (this.factsOffered.get(one.session) === said)
                continue;
            this.factsOffered.delete(one.session);
            this.factsOffered.set(one.session, said);
            while (this.factsOffered.size > 512)
                this.factsOffered.delete(this.factsOffered.keys().next().value);
            const read = this.services.readPlaces(one.projectPath);
            const token = read.ok && Object.hasOwn(read.value.sessions, one.session) ? read.value.sessions[one.session].token : undefined;
            if (token)
                this.facts.moved(token, true);
        }
    }
    recorderSettled() {
        return this.recorder?.settle() ?? Promise.resolve();
    }
    actsOnMessages(token) {
        const started = this.startedOf(token);
        return started ? this.services.readSettings(started.projectPath).actOnMessages : false;
    }
    sessions() {
        return [...this.runs.values()].filter((run) => run.what === 'session').sort((a, b) => a.startedAt - b.startedAt);
    }
    type(run, data) {
        this.viewed.type(run, data);
    }
}
const RESUME_READY_MS = 60_000;
const ENTER_AFTER = 250;
/** Sessions resumed in a local terminal. Delivery rechecks both placement and ownership at send time. */
export class LocalRuns extends SessionRuns {
    find(id) {
        for (const run of this.runs.values()) {
            if (run.what === 'session' && (run.id === id || run.settled === id))
                return run;
        }
        return null;
    }
    sessionOf(asked) {
        const run = this.find(asked);
        return run?.switchedTo ? asked : (run?.settled ?? this.services.learnedSession(asked) ?? asked);
    }
    startedOf(token) {
        if (this.switchedToken(token))
            return null;
        return this.tokens.startedOf(token);
    }
    placeOf(token, projectPath) {
        if (this.switchedToken(token))
            return null;
        return this.tokens.placeOf(token, projectPath);
    }
    async recordedPlace(token, projectPath, facts = false) {
        if (this.switchedToken(token))
            return { ok: true, place: null };
        const result = await this.tokens.recordedPlace(token, projectPath, facts);
        if (result.place && this.placeOf(token, projectPath)?.conversation !== result.place.conversation)
            return { ok: true, place: null };
        return result;
    }
    end(id) {
        const run = this.find(id);
        if (!run)
            return false;
        this.markWorking(run.projectPath, run.settled, 'finished');
        kill(run.pty);
        return true;
    }
    recordTurn(run, end) {
        if (!this.recorder || !run.token)
            return;
        this.recorder.turn(run.settled ?? run.id, { token: run.token, end, words: null });
    }
    endAll() {
        this.toolCalls?.stop();
        for (const run of this.runs.values()) {
            kill(run.pty);
            this.services.removeKit(run.plugin);
        }
    }
    remindStalls() {
        let reminded = 0;
        for (const run of this.runs.values()) {
            if (run.what !== 'session' || run.ended || run.rested || run.switchedTo)
                continue;
            const settings = this.services.readSettings(run.projectPath);
            const state = this.deliveryState(run);
            const own = run.token !== null && (run.joined === null || run.owned);
            const decided = run.reminder.decide(this.now(), { on: settings.remindTurnEnd, wake: settings.wakeOnMessages, own, state });
            if (!decided.remind)
                continue;
            const now = this.now();
            run.prompt = { chars: 0, sentAt: now + ENTER_AFTER };
            run.stirredAt = now;
            run.reminder.reminded(now);
            this.typeAtPrompt(run, pasted(TURN_REMINDER));
            this.log(`${this.policy.prefix}: ${run.settled ?? run.id} stopped without saying how its turn ended; reminded once — ${decided.why}`);
            reminded += 1;
        }
        return reminded;
    }
    async resumeFor(key, text, messages = []) {
        const where = this.asleep.get(key);
        if (!where || this.runOf(key))
            return false;
        const run = await this.start(where.projectPath, key, {
            what: 'session',
            projectPath: where.projectPath,
            projectId: projectIdAt(where.projectPath),
            place: where.place,
            session: key,
            unwatched: true,
            cols: 120,
            rows: 40,
        });
        if ('code' in run) {
            this.log(`${this.policy.prefix}: a message came for ${key}, which could not be resumed — ${run.why}`);
            return false;
        }
        this.log(`${this.policy.prefix}: a message came for ${key}, asleep; resumed, and it is typed in at its prompt`);
        this.wakes.woke(key);
        const until = this.now() + RESUME_READY_MS;
        while (!run.ended && this.now() < until) {
            if (this.standing(run).state === 'idle')
                return this.deliver(run.settled ?? run.id, text, messages);
            await new Promise((done) => setTimeout(done, 500));
        }
        return false;
    }
    canDeliver(run) {
        if (run.switchedTo || !run.settled)
            return false;
        const read = this.services.readPlaces(run.projectPath);
        if (!read.ok)
            return false;
        const id = run.settled;
        return ((this.services.isPlaceless(read.value, id) || Boolean(this.services.placeEntryFor(read.value, id))) &&
            (!run.token || read.value.sessions[id]?.token === run.token));
    }
    async topOf(projectPath, id) {
        const top = await this.program.topOf(projectPath, id).catch(() => null);
        if (!top || 'orphan' in top) {
            if (top)
                this.log(`${this.policy.prefix}: ${id} is a sub-agent's conversation and the one that spawned it is not on this computer — nothing was started`);
            return top;
        }
        if (top.id === id)
            return top;
        const known = (await this.program.sessions(projectPath, [top.id])).find((one) => one.id === top.id);
        const moved = this.services.follow(projectPath, id, top.id, { label: known?.label, lastActive: known?.lastActive, provenAlias: true });
        if (!moved.ok)
            return { code: CLOSED.refused, why: moved.error };
        this.log(`${this.policy.prefix}: ${id} is a sub-agent's conversation — opened as the one that spawned it, ${top.id}, which the record now names in its place`);
        return top;
    }
    /** Detached sessions stay detached. Opening a placeless task at root never claims it. */
    remember(run, place) {
        run.at = place;
        this.changed();
        if (!run.settled)
            return;
        const read = this.services.readPlaces(run.projectPath);
        const detached = read.ok && this.services.isDetached(read.value, run.settled);
        const placeless = read.ok && this.services.isPlaceless(read.value, run.settled) && spaceOf(place).length === 0;
        const homeless = read.ok && !this.services.homeOf(read.value, run.settled) && !placeless;
        const written = detached
            ? read
            : homeless
                ? this.services.assign(run.projectPath, place, run.settled, { label: run.label, lastActive: this.now() })
                : this.services.attach(run.projectPath, place, run.settled, { label: run.label, lastActive: this.now() });
        if (!written.ok)
            this.log(`${this.policy.prefix}: ${written.error}`);
    }
    localSpawn(file, args, asked, cwd, projectPath, name, plugin, environment) {
        return this.lifecycle.spawnSession(file, args, asked, {
            cwd, projectPath, name, environment,
            beforeSpawn: () => this.exactLaunchRefusal(projectPath, asked),
            rollback: () => this.services.removeKit(plugin),
        });
    }
    async establish(run) {
        if (run.what !== 'session' || run.switchedTo)
            return false;
        if (!run.settled) {
            run.settled = await this.program.settled(run.projectPath, run.id, run.startedAt);
            if (!run.settled)
                return false;
            if (run.prepare)
                this.readOnlyIds.add(run.settled);
            for (const viewer of run.viewers)
                viewer.say({ exists: true, session: run.settled });
        }
        run.asked += 1;
        return true;
    }
    launchOptions(prepare) {
        return {
            closed: CLOSED,
            prepare,
            readOnlyIds: this.readOnlyIds,
            log: (line) => this.log(`${this.policy.prefix}: ${line}`),
        };
    }
    reserve(request, path, id, launch) {
        if (request.placeless)
            return launch();
        return this.launches.start(path, this.services.placeKey(request.place), id, request.session, Boolean(request.task), launch, {
            runs: this.runs,
            refused: CLOSED.refused,
            freshToken: this.services.freshToken,
            exact: request.exact,
            read: this.services.readPlaces,
            change: this.services.changeAttachment,
        });
    }
    releaseLaunch(run) {
        if (run.key)
            this.services.changeAttachment(run.projectPath, (record) => releaseStart(record, run.key, run.id), true);
    }
    launchDoors(configures, projectPath, projectId, settled, reservedToken, place, placeless, port) {
        return sessionDoors(configures, projectPath, projectId, settled, reservedToken, {
            ...port,
            issue: (token) => this.issue(token, { projectPath, projectId, place, ...(placeless && !settled ? { placeless: true } : {}) }),
            kehikko: () => (place.kehikko && 'key' in place.kehikko ? place.kehikko.key : null),
            host: () => this.host(),
            log: (line) => this.log(`${this.policy.prefix}: ${line}`),
        });
    }
    /** Secrets go only to this child, never into its arguments or a file. */
    sessionEnvironment(base, folder, secret, port, id) {
        return { ...base, ...folder, TERM, ...(secret ? { [TELL_ENV.port]: String(port), [TELL_ENV.secret]: secret, [TELL_ENV.session]: id } : {}) };
    }
    localTerminal(home, environment, create) {
        return this.sessionTerminal({ home, environment, create, remove: (run) => this.services.removeKit(run.plugin), release: (run) => this.releaseLaunch(run) });
    }
    launches = new SessionLaunches();
    localSession(terminal, details) {
        return {
            ...this.lifecycle.session(terminal.pty, terminal.screen),
            ...foregroundSession({ ...details, at: details.place, key: this.services.placeKey(details.place) }),
            reminder: turnReminder(),
        };
    }
    opener = new SessionOpener();
    async open(asked, viewer) {
        return this.opener.open(asked, viewer, {
            CLOSED,
            projectRoot: this.services.projectRoot,
            readPlaces: this.services.readPlaces,
            placeKey: this.services.placeKey,
            know: (path) => this.know(path),
            find: (id) => this.find(id),
            topOf: (path, id) => this.topOf(path, id),
            claim: (run, path, project) => this.claim(run, path, project),
            remember: (run, place) => this.remember(run, place),
            attach: (...args) => this.attach(...args),
            newId: () => this.program.newId(),
            start: (path, id, request) => this.start(path, id, request),
        });
    }
    deliverySessions() {
        const held = new Set();
        return deliverySessions({
            runs: this.runs.values(),
            held,
            eligible: (run) => this.canDeliver(run),
            reserve: (run, ids) => {
                if (this.services.reserveSwitched && run.switchedTo)
                    ids.add(run.switchedTo);
            },
            state: (run) => this.deliveryState(run),
            settings: this.services.readSettings,
            projects: this.projects,
            read: this.services.readPlaces,
            place: this.services.placeEntryFor,
            asleep: this.asleep,
            remember: (id, projectPath, at) => this.asleep.set(id, { projectPath, place: placeOf(at) }),
            answersOnly: this.answersOnly,
            wakes: this.wakes,
            unviewed: this.unviewed,
            since: () => this.now() - ASLEEP_FOR,
        });
    }
    async moveTo(run, said, _running) {
        if (run.ended || !this.program.isId(said))
            return;
        const before = run.settled;
        if (before) {
            if (said === before && !run.switchedTo)
                return;
            // Suspend delivery before resolving the id. Keep the original viewer and lookup keys.
            this.services.switching?.(run);
            run.switchedTo = said;
            const resolved = said === before ? before : await this.program.settled(run.projectPath, said, 0);
            if (run.ended || run.switchedTo !== said)
                return;
            if (resolved === before)
                delete run.switchedTo;
            else {
                run.told = null;
                run.turnEnd = null;
            }
            this.changed();
            return;
        }
        const now = await this.program.settled(run.projectPath, said, 0);
        if (!now || run.ended || run.settled)
            return;
        this.services.learnSession(run.id, now);
        await this.settle(run);
    }
}
export class TitledRuns extends LocalRuns {
    heldTitles;
    get titles() {
        return (this.heldTitles ??= new SessionTitles(this.titleLimit));
    }
    titled(session, known, kept) {
        return this.titles.titled(session, known, kept);
    }
    async start(path, id, asked) {
        return this.reserve(asked, path, id, (token) => this.launchSession(path, id, token, asked));
    }
}
export class SessionTitles extends Map {
    limit;
    constructor(limit) {
        super();
        this.limit = limit;
    }
    titled(session, known, kept) {
        const given = this.get(session) ?? kept?.title;
        return given && (!known?.label || known.label === known.firstPrompt) ? given : (known?.label ?? '');
    }
    entitle(session, title) {
        const said = title
            .replace(/[\u0000-\u001f\u007f]/g, ' ')
            .trim()
            .slice(0, this.limit);
        if (!said)
            return;
        this.set(session, said);
        while (this.size > 256)
            this.delete(this.keys().next().value);
    }
}
export function withAddress(notes, addressed) {
    if (!addressed)
        return notes;
    const additionalContext = [notes?.hookSpecificOutput.additionalContext, addressed].filter(Boolean).join('\n');
    return { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext } };
}
