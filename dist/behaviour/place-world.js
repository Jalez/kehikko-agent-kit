import { Scenario } from './scenario.js';
import { defineSteps } from './gherkin.js';
const KEHIKKO = { key: 'k1a2b3c4' };
/** Scenario titles identify real sessions. Read through the module door and use the same opener as its page. */
export class PlaceWorld extends Scenario {
    adapter;
    answer = null;
    opened;
    undo = [];
    ids = new Map();
    constructor(adapter) {
        super(adapter.folders);
        this.adapter = adapter;
    }
    /** Some programs must be copied away from the checkout to exercise executable discovery. */
    installStandIn(source, env, delimiter, copy) {
        const { join } = this.adapter.folders;
        const bin = copy ? this.dir('bin') : source;
        if (copy) {
            if (copy.runtime)
                copy.copyFileSync(copy.runtime, join(bin, 'runtime.js'));
            for (const name of copy.names)
                copy.copyFileSync(join(source, name), join(bin, name));
            for (const name of copy.executable)
                copy.chmodSync(join(bin, name), 0o755);
        }
        const path = env.PATH;
        env.PATH = bin + delimiter + (path ?? '');
        this.undo.push(() => { env.PATH = path; });
    }
    place(space) {
        const id = space.toLowerCase();
        return { epic: id, parts: [], kehikko: KEHIKKO, kehikkoName: 'Development' };
    }
    key(space) {
        return this.adapter.placeKey(this.place(space));
    }
    id(title) {
        const id = this.ids.get(title);
        if (!id)
            throw new Error(`no conversation is called ${JSON.stringify(title)} here`);
        return id;
    }
    title(id) {
        if (id === null)
            return 'a new conversation';
        for (const [title, one] of this.ids)
            if (one === id)
                return title;
        return id;
    }
    must(written) {
        if (!written.ok)
            throw new Error(written.error);
    }
    async personStarts(space, title) {
        this.must(this.adapter.born(this.project, this.place(space), this.conversation(title), null, { label: title }));
    }
    async turnEnds(title, how) {
        this.must(this.adapter.markSession(this.project, this.id(title), (entry) => {
            entry.stated = { state: how === 'done' ? 'finished' : 'needs-you', since: Date.now() };
            delete entry.working;
            entry.turned = true;
            return true;
        }));
    }
    async works(title) {
        this.must(this.adapter.markSession(this.project, this.id(title), (entry) => {
            entry.stated = { state: 'working', since: Date.now() };
            entry.working = new Date().toISOString();
            return true;
        }));
    }
    async recordWritten() {
        /* Any write: the module looks at a conversation and finds nothing new to say. */
        const [first] = this.ids.values();
        this.must(this.adapter.markSession(this.project, first, () => false));
    }
    async listing(space) {
        const query = new URLSearchParams({ projectPath: this.project, key: this.key(space) });
        const said = await this.adapter.answer('GET', '/api/place', query, null, this.adapter.ticket);
        if (!said)
            throw new Error('the module does not answer /api/place');
        const body = said.body;
        if (!body.ok)
            throw new Error(body.error ?? 'the listing failed');
        return body;
    }
    async opens(space) {
        const listing = await this.listing(space);
        const step = this.adapter.decide(listing);
        if (listing.attached && listing.attached.length > 1)
            return 'Choose a conversation';
        if (step.do !== 'open')
            throw new Error(`the place would ${step.do} the program, not open a conversation`);
        return this.title(step.session);
    }
    async listed(space) {
        const listing = await this.listing(space);
        const ids = listing.sessions.map((one) => one.id);
        const own = listing.own && ids.includes(listing.own) ? [listing.own] : [];
        return [...own, ...ids.filter((id) => id !== listing.own)].map((id) => this.title(id));
    }
    async deletes(space, title, confirm) {
        const said = await this.adapter.answer('POST', '/api/delete-other', new URLSearchParams(), { projectPath: this.project, key: this.key(space), session: this.id(title), confirm }, this.adapter.ticket);
        if (!said)
            throw new Error('the module does not answer /api/delete-other');
        const body = said.body;
        if (!body.outcome)
            throw new Error(body.error ?? 'Delete answered nothing');
        return { outcome: body.outcome, words: body.lost ?? body.said ?? body.why ?? '' };
    }
}
/** Exercise historical memberships, competing windows and explicit replacement on the real record. */
export class AttachmentWorld extends PlaceWorld {
    attachment;
    constructor(adapter, attachment) {
        super(adapter);
        this.attachment = attachment;
    }
    async rootStartsRun(space, title) {
        const id = this.conversation(title);
        if (this.adapter.born(this.project, this.place(space), id, null, { label: title, title, task: true }).ok)
            throw new Error('Second attachment accepted');
        this.legacy(space, title, true);
    }
    async connectExternal(space, title, running, runs, connect) {
        const id = this.conversation(title);
        running.push({ session: id, kind: 'interactive', called: 'interactive', handle: null, pid: 4000 + this.n, cwd: this.project, startedAt: 1, name: title });
        const page = `page-${this.n}-behaviour`;
        runs.feeds(page);
        runs.show(page, { projectPath: this.project, key: this.key(space), place: this.place(space), onScreen: true });
        const said = await connect(id, {
            showingIn: (path) => runs.showingIn(path),
            knownProjects: () => [this.project],
            hostHas: async (folder) => folder === this.project,
            told: (path, assigned) => runs.told(path, assigned),
        });
        if (this.listedNow(space).includes(id) || !said.includes('attached conversation'))
            throw new Error(`Unexpected connection result: ${said}`);
        this.legacy(space, title, false);
        running.splice(running.findIndex((one) => one.session === id), 1);
    }
    async checkHandoffConflict(from, to, tools) {
        const { folder, chmodSync, follow, passToken, byToken, disk } = tools;
        const old = this.id(from);
        const next = this.id(to);
        const token = 'session-change-test-key-123456';
        const runs = tools.make(next);
        runs.know(this.project);
        await runs.recovered(this.project);
        this.must(this.attachment.change(this.project, (places) => { places.sessions[old].token = token; }, true));
        const before = JSON.stringify(disk());
        const unassigned = this.conversation('Not yet attached');
        chmodSync(folder, 0o500);
        try {
            if (follow(this.project, old, unassigned).ok || JSON.stringify(disk()) !== before)
                throw new Error('Failed handoff changed the record');
        }
        finally {
            chmodSync(folder, 0o700);
        }
        if (follow(this.project, old, next).ok)
            throw new Error('Cross-space continuation accepted');
        const passed = passToken(this.project, old, next);
        if ((passed.ok && byToken(passed.value, token)?.id !== old) || JSON.stringify(disk()) !== before) {
            throw new Error('A cross-space switch moved the original token');
        }
        const seen = [];
        const result = await runs.open({ what: 'session', projectPath: this.project, place: this.place('Auth'), session: old, cols: 120, rows: 40 }, { say(message) { if ('session' in message && typeof message.session === 'string')
                seen.push(message.session); }, output() { }, close() { } });
        if (!('code' in result) || seen.includes(next) || JSON.stringify(disk()) !== before)
            throw new Error('Refused continuation reached the viewer');
    }
    async checkFailedStart(space, tools) {
        const { blocked, project, folder, join, readFileSync, chmodSync } = tools;
        const place = this.place(space);
        const key = this.key(space);
        const file = join(folder, 'places.json');
        const calls = [];
        const runs = tools.make(() => {
            calls.push(Boolean(JSON.parse(readFileSync(file, 'utf8')).starting?.[key]?.handle));
            throw new Error('simulated spawn failure');
        });
        const open = (projectPath = project) => runs.open({ what: 'session', projectPath, place, session: null, cols: 120, rows: 40 }, { say() { }, output() { }, close() { } });
        if (blocked && (!('code' in await open(blocked)) || calls.length || readFileSync(join(blocked, '.kehikot'), 'utf8') !== 'not a directory')) {
            throw new Error('Blocked record path allowed a launch or changed the file');
        }
        chmodSync(folder, 0o500);
        try {
            const first = await open();
            if (!('code' in first) || calls.length || !('why' in first) || typeof first.why !== 'string' || !first.why.includes('save'))
                throw new Error('A failed write must refuse the start before spawn');
        }
        finally {
            chmodSync(folder, 0o700);
        }
        await Promise.all([open(), open()]);
        if (JSON.stringify(calls) !== '[true]')
            throw new Error(`Expected one reserved launch, got ${JSON.stringify(calls)}`);
        if (JSON.parse(readFileSync(file, 'utf8')).starting?.[key])
            throw new Error('Failed spawn left a reservation');
        await open();
        if (JSON.stringify(calls) !== '[true,true]')
            throw new Error('Failed launch prevented a retry');
    }
    legacy(space, title, task) {
        this.must(this.attachment.change(this.project, (places) => {
            const key = this.key(space);
            const id = this.id(title);
            places.places[key].sessions.push(id);
            places.sessions[id] = { added: new Date().toISOString(), lastActive: null, label: title, home: key, ...(task ? { task: true } : {}) };
        }));
    }
    async disconnectStale(space) {
        const id = this.listedNow(space)[0];
        this.must(this.adapter.markSession(this.project, id, entry => {
            entry.stated = { state: 'needs-you', since: 1 };
            return true;
        }));
        await this.reopenTogether(space);
        const key = this.key(space);
        const detach = () => this.adapter.answer('POST', '/api/detach', new URLSearchParams(), { projectPath: this.project, key, session: id }, this.adapter.ticket);
        // A failed restore does not resolve a saved question.
        const refused = await detach();
        const before = this.attachment.readPlaces(this.project);
        if (refused?.body?.ok !== false || !before.ok ||
            this.attachment.homeOf(before.value, id) !== key || !this.listedNow(space).includes(id)) {
            throw new Error('Failed restore did not protect the waiting conversation');
        }
        this.must(this.adapter.markSession(this.project, id, entry => {
            entry.stated = { state: 'finished', since: Date.now() };
            return true;
        }));
        const result = await detach();
        const read = this.attachment.readPlaces(this.project);
        if (!result?.body?.ok || !read.ok || !read.value.sessions[id]?.detached ||
            this.attachment.homeOf(read.value, id) || this.listedNow(space).includes(id) || (await this.listing(space)).attached?.length) {
            throw new Error('Stale conversation was not disconnected with its record retained');
        }
    }
    async staleDetach(space) {
        const id = this.listedNow(space)[0];
        this.must(this.attachment.assign(this.project, this.place('Elsewhere'), id, { own: true }));
        const result = await this.adapter.answer('POST', '/api/detach', new URLSearchParams(), { projectPath: this.project, key: this.key(space), session: id }, this.adapter.ticket);
        if (!result)
            throw new Error('No detach response');
        if (result.body.ok)
            throw new Error('Historical listing disconnected the current owner');
        const read = this.attachment.readPlaces(this.project);
        if (!read.ok || this.attachment.homeOf(read.value, id) !== this.key('Elsewhere') || !this.attachment.placeEntryFor(read.value, id))
            throw new Error('Lost current attachment');
    }
    async scopedReplacement(space) {
        const historical = this.conversation('Legacy');
        const key = this.key(space);
        const other = this.key('Elsewhere');
        const old = this.listedNow(space)[0];
        this.must(this.attachment.change(this.project, (places) => {
            places.sessions[historical] = { added: new Date().toISOString(), lastActive: null, label: 'Legacy' };
            places.places[key].sessions.push(historical);
            places.places[other] = { ...this.place('Elsewhere'), kehikko: null, sessions: [historical], current: historical };
        }));
        const before = await this.listing(space);
        if (before.attached?.length !== 1 || before.attached[0] !== old)
            throw new Error('Legacy history counted as attached');
        const id = this.conversation('New owner');
        const place = this.place(space);
        if (this.attachment.assign(this.project, place, id, { own: true, replace: [old, historical] }).ok)
            throw new Error('Cross-space replacement accepted');
        this.must(this.attachment.assign(this.project, place, id, { own: true, replace: [old] }));
        const read = this.attachment.readPlaces(this.project);
        if (!read.ok)
            throw new Error(read.error);
        const record = read.value;
        if (record.sessions[historical]?.detached || !record.places[other]?.sessions.includes(historical) ||
            !record.places[key]?.sessions.includes(historical) || this.attachment.homeOf(record, historical) || this.attachment.placeEntryFor(record, historical) ||
            this.attachment.placeEntryFor(record, old) || !this.attachment.placeEntryFor(record, id))
            throw new Error('Unsafe historical membership after replacement');
    }
    async reopenTogether(space) {
        const attempts = [];
        const runs = this.attachment.withMissingTranscript(async (_project, id) => {
            attempts.push(id);
            return null;
        });
        const open = (key) => runs.open({
            what: 'session', projectPath: this.project, session: null, cols: 120, rows: 40,
            place: { ...this.place(space), kehikko: { key } },
        }, { say() { }, output() { }, close() { } });
        const expected = this.listedNow(space)[0];
        const results = await Promise.all([open('k1a2b3c4'), open('k9a8b7c6')]);
        if (attempts.length !== 1 || attempts[0] !== expected || !results.every((result) => 'code' in result)) {
            throw new Error(`Expected one resume and no fallback, got ${JSON.stringify(attempts)} for ${expected}`);
        }
        await open('k9a8b7c6');
        if (attempts.at(1) !== expected)
            throw new Error('A failed start must allow a retry by the same id');
    }
    async choose(space, title) {
        const replace = (await this.listing(space)).attached;
        if (replace?.length !== 2)
            throw new Error('Expected both full ids');
        const assign = async (session) => {
            const result = await this.adapter.answer('POST', '/api/assign', new URLSearchParams(), { projectPath: this.project, key: this.key(space), session, own: true, replace }, this.adapter.ticket);
            if (!result)
                throw new Error('No assign response');
            return result.body.ok;
        };
        const id = this.id(title);
        const other = replace.find((one) => one !== id);
        if (!await assign(id) || await assign(other))
            throw new Error('The confirmed selection must only succeed once');
        const read = this.attachment.readPlaces(this.project);
        if (!read.ok || !read.value.sessions[other]?.detached || read.value.sessions[other]?.home)
            throw new Error('Old owner still attached');
    }
    listedNow(space) {
        const read = this.attachment.readPlaces(this.project);
        if (!read.ok)
            throw new Error(read.error);
        return read.value.places[this.key(space)]?.sessions ?? [];
    }
}
export function attachmentSteps() {
    return defineSteps(define => {
        define('the person replaces the owner of {string} beside a multi-space history', (w, space) => w.scopedReplacement(String(space)));
        define('the person disconnects the stale conversation in {string}', (w, space) => w.disconnectStale(String(space)));
        define('an old window tries to disconnect the moved chat from {string}', (w, space) => w.staleDetach(String(space)));
        define('two windows retry {string} after a storage failure and a failed launch', (w, space) => w.failedStart(String(space)));
        define('two windows reopen {string} together after a restart', (w, space) => w.reopenTogether(String(space)));
        define('the person keeps {string} in {string}', (w, title, space) => w.choose(String(space), String(title)));
    });
}
export function handoffSteps() {
    return defineSteps(define => {
        define('the terminal switches from {string} to {string} without a handoff', (w, from, to) => w.switchOnly(String(from), String(to)));
        define('the program carries {string} on as {string} in {string}', (w, from, to, space) => w.handoff(String(from), String(to), String(space)));
        define('the program tries to carry {string} on as {string} across spaces', (w, from, to) => w.conflictingHandoff(String(from), String(to)));
    });
}
/** Modules with a live terminal that can change session exercise replacement and failed writes on disk. */
export class HandoffWorld extends AttachmentWorld {
    tools;
    constructor(adapter, attachment, tools) {
        super(adapter, attachment);
        this.tools = tools;
    }
    checkOwner(disk, space, old, next, token) {
        const { homeOf, placeEntryFor } = this.attachment;
        const { byToken } = this.tools;
        const key = this.key(space);
        if (homeOf(disk, old) || homeOf(disk, next) !== key || disk.places[key]?.own !== next ||
            disk.places[key]?.current !== next || byToken(disk, token)?.id !== next ||
            !disk.sessions[old]?.turned || !placeEntryFor(disk, next) || placeEntryFor(disk, old)) {
            throw new Error('Continuation did not commit the new owner, token and preserved history together');
        }
    }
    async switchViewer(old, to, token, running, runs) {
        const seen = [];
        const run = await runs.open({ what: 'session', projectPath: this.project, place: this.place('Auth'), session: old, cols: 120, rows: 40 }, { say(message) { if (typeof message.session === 'string')
                seen.push(message.session); }, output() { }, close() { } });
        if ('code' in run)
            throw new Error(run.why);
        // Supply the fake process's token without installing a terminal configuration.
        run.token = token;
        const owns = () => runs.deliverySessions().some((one) => one.own && one.token === token);
        if (!owns())
            throw new Error('Original session did not own delivery');
        const switchTo = async (id) => {
            running.splice(0, running.length, { session: id, kind: 'interactive', called: 'interactive', handle: null, pid: run.pty.pid, cwd: this.project, startedAt: 1, name: to });
            await runs.track(run);
            if (run.settled !== old || runs.sessionOf(old) !== old || (id !== old && (runs.find(id) === run || seen.includes(id)))) {
                throw new Error('A terminal switch changed the original viewer or session address');
            }
        };
        return { run, owns, switchTo };
    }
    async checkSwitched(owns, runs, token, old) {
        if (owns() || (await runs.recordedPlace(token, this.project)).place ||
            this.tools.byToken(this.tools.disk(), token)?.id !== old)
            throw new Error('Switched terminal inherited authority');
    }
    async restoreDelivery(old, extra, owns, switchTo) {
        const { assign } = this.attachment;
        await switchTo(old);
        if (!owns())
            throw new Error('Returning to the original conversation did not restore delivery');
        this.must(assign(this.project, this.place('Auth'), extra, { own: true, replace: [old] }));
        if (owns())
            throw new Error('Replaced chat kept delivery');
        this.must(assign(this.project, this.place('Auth'), old, { own: true, replace: [extra] }));
    }
    async conflictingHandoff(from, to) {
        const folder = this.adapter.folders.join(this.project, '.kehikot', this.tools.moduleFolder);
        await this.checkHandoffConflict(from, to, { ...this.tools, folder });
    }
    async failedStart(space) {
        const { join } = this.adapter.folders;
        const { writeFileSync, mkdirSync, chmodSync, readFileSync, assign } = this.tools;
        const blocked = this.dir('blocked');
        writeFileSync(join(blocked, '.kehikot'), 'not a directory');
        if (assign(blocked, this.place(space), this.id('Plan the login')).ok)
            throw new Error('Assigned through a blocked record path');
        const replacement = this.attachment.assign(blocked, this.place(space), this.id('Plan the login'), { own: true, replace: [] });
        if (replacement.ok || this.attachment.readPlaces(blocked).ok)
            throw new Error('Blocked path looked like a free space');
        const project = this.dir('fresh');
        const folder = join(project, '.kehikot', this.tools.moduleFolder);
        mkdirSync(folder, { recursive: true });
        await this.checkFailedStart(space, {
            blocked, project, folder, join, readFileSync, chmodSync, make: this.tools.start,
        });
    }
    async leftAsLastOpen(space, title) {
        const { join } = this.adapter.folders;
        const { readFileSync, writeFileSync } = this.tools;
        /* The file as a release before this one wrote it: the conversation the place last had open, named as such. */
        const file = join(this.project, '.kehikot', this.tools.moduleFolder, 'places.json');
        const raw = JSON.parse(readFileSync(file, 'utf8'));
        raw.places[this.key(space)].current = this.id(title);
        writeFileSync(file, JSON.stringify(raw, null, 2));
    }
    async othersItems() {
        /* The module's own Inbox lines, once it has asked the program what it calls the conversations they name. */
        return (await this.tools.inbox(this.project))
            .filter((row) => row.id.startsWith('others-here:'))
            .map((row) => ({ label: row.label, detail: row.detail }));
    }
}
/** These stand-in runs never spawn a real process. The failed launch injects the scenario's throwing spawn. */
function handoffPrograms(get, create) {
    function run(program, spawn = () => { throw new Error('unexpected spawn'); }) {
        return create({ program, spawn, every: null, watchEvery: null });
    }
    return {
        withMissingTranscript: (settled) => run({ ...get(), settled }),
        make: (next) => run({ ...get(), topOf: async () => ({ id: next }) }),
        start: (spawn) => run({
            ...get(), settled: async () => null,
            supports: async (file) => ({ ...await get().supports(file), backgrounds: false, tells: false, plugins: false, configures: false }),
        }, spawn),
        switching: () => ({
            ...get(), supports: async (file) => ({ ...await get().supports(file), backgrounds: false, lists: true, plugins: false, configures: false }),
        }),
        registry: () => run(get(), () => { throw new Error('nothing is started here'); }),
    };
}
/** The same live registry backs external connections and Inbox listings. Re-read the durable record before queued writes flush. */
export class TerminalWorld extends HandoffWorld {
    program;
    running = [];
    switching;
    registry;
    external;
    finish;
    stored;
    constructor(adapter, record, driver) {
        const { files, folders } = driver;
        const program = { ...driver.program, active: async () => ({ known: true, active: this.running }) };
        const programs = handoffPrograms(() => program, driver.create);
        super({ ...adapter, folders }, { ...record, withMissingTranscript: programs.withMissingTranscript }, {
            ...files, ...record, make: programs.make, start: programs.start,
            disk: () => record.tidy(JSON.parse(files.readFileSync(folders.join(this.project, '.kehikot', files.moduleFolder, 'places.json'), 'utf8'))),
            inbox: project => this.registry.inboxOf(project),
        });
        this.program = adapter.label;
        this.installStandIn(...driver.install);
        this.stored = driver.stored;
        this.registry = programs.registry();
        this.switching = programs.switching;
        this.external = (space, title) => this.connectExternal(space, title, this.running, this.registry, (id, needs) => driver.here(id, '', { ...needs, program }));
        this.finish = async () => {
            if (driver.flushRecord)
                await driver.flushRecord();
            for (const one of this.undo.reverse())
                one();
            this.removeFolders(files.existsSync);
        };
    }
    connectsHere(space, title) { return this.external(space, title); }
    onDisk() { return this.tools.disk(); }
    async end() { await this.finish(); }
    programHas(title) { return this.stored(this.project, this.id(title)); }
    continuation(from, to, decisions) {
        const old = this.id(from);
        const next = this.conversation(to);
        const token = 'session-change-test-key-123456';
        this.must(this.adapter.markSession(this.project, old, entry => {
            entry.token = token;
            entry.turned = true;
            if (decisions)
                entry.decisions = decisions;
            return true;
        }));
        return { old, next, token };
    }
    terminalSwitch(from, to) {
        return { old: this.id(from), next: this.id(to), token: 'session-change-test-key-123456' };
    }
}
