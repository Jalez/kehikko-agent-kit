import { Scenario } from './scenario.js';
import { placedGuardsSchema, HOST_CALLER, SERVICE_CALLER_HEADER, SERVICE_PASS_HEADER } from 'kehikot-module-protocol';
import { defineSteps } from './gherkin.js';
const has = (text, part, what) => {
    if (!text.includes(part))
        throw new Error(`${what}: expected it to say ${JSON.stringify(part)}, it says ${JSON.stringify(text.slice(0, 400))}`);
};
const status = (w, want, what) => {
    if (w.said?.status !== want)
        throw new Error(`${what}: expected ${want}, got ${w.said?.status} ${JSON.stringify(w.said?.text.slice(0, 300))}`);
};
export function securityStepsFor(command, provider) {
    return defineSteps((define) => {
        provider(define);
        /* The launch key */
        define('Kehikot started the module with a launch key', (w) => w.kehikotStartsWithKey());
        define('a program on this computer asks the module for its tools without the key', (w) => w.asksForTools(false));
        define('it asks again with the key', (w) => w.asksForTools(true));
        define('it is refused for want of the key: {string}', (w, words) => {
            status(w, 401, 'the ask without the key');
            has(w.said.text, String(words), 'the refusal');
        });
        define('the module’s tools are listed', (w) => {
            status(w, 200, 'the ask with the key');
            has(w.said.text, '"tools"', 'the answer');
        });
        /* Kehikot's services */
        define('a conversation {string} filed under no space', (w, title) => w.unplaced(String(title)));
        define('a conversation {string} filed under {string}', (w, title, space) => w.placedIn(String(title), String(space)));
        define('a caller with no pass from Kehikot asks the module to file {string} under {string}', (w, title, space) => w.brings(String(title), String(space), 'nobody'));
        define('another module asks the module to file {string} under {string}', (w, title, space) => w.brings(String(title), String(space), 'another module'));
        define('a caller with a pass Kehikot did not mint asks the module to file {string} under {string}', (w, title, space) => w.brings(String(title), String(space), 'an unminted pass'));
        define('Kehikot asks the module to file {string} under {string}', (w, title, space) => w.brings(String(title), String(space), 'Kehikot'));
        define('a caller with no pass from Kehikot asks the module which conversations worked on a change', (w) => w.finds('nobody'));
        define('it is refused as forbidden', (w) => status(w, 403, 'the call'));
        define('{string} is filed under {string}', async (w, title, space) => {
            const filed = await w.filedUnder(String(title));
            if (filed !== String(space))
                throw new Error(`${title} is filed under ${JSON.stringify(filed)}, not ${space}`);
        });
        define('{string} is filed under no space', async (w, title) => {
            const filed = await w.filedUnder(String(title));
            if (filed !== null)
                throw new Error(`${title} is filed under ${filed}`);
        });
        define('the module answers that it is elsewhere', (w) => {
            status(w, 200, 'bring');
            const outcome = JSON.parse(w.said.text).outcome;
            if (outcome !== 'elsewhere')
                throw new Error(`bring answered ${JSON.stringify(outcome)}: ${w.said.text}`);
        });
        /* Placement */
        define('the person has {string} on screen', (w, space) => w.onScreen(String(space)));
        define(`{string} types ${command}`, (w, title) => w.typesHere(String(title)));
        define(`{string} types ${command} in a folder Kehikot does not hold as a project`, (w, title) => w.typesHere(String(title), false));
        define('it is told: {string}', (w, words) => has(w.said.text, String(words), `what ${command} said`));
        /* Messaging */
        define('{string} and {string}, two conversations the module launched in {string} and {string}', async (w, one, two, space, other) => {
            await w.launchedIn(String(one), String(space));
            await w.launchedIn(String(two), String(other));
        });
        define('{string} sends a message giving the key of {string}', (w, title, other) => w.sendsWithKeyOf(String(title), String(other)));
        define('the message is sent as {string}', (w, title) => {
            const as = w.sentAs();
            if (as !== String(title))
                throw new Error(`the message was sent as ${JSON.stringify(as)}: ${w.said?.text}`);
        });
        /* Edit guards */
        define('the project is a git repository with a worktree {string}', (w, name) => w.repository(String(name)));
        define('a module on the kehikko refuses edits in a main checkout: {string}', (w, why) => w.guardedBy(String(why)));
        define('the module started {string} in {string}', (w, title, space) => w.startedIn(String(title), String(space)));
        define('the edit is refused: {string}', (w, words) => {
            status(w, 403, 'the edit');
            has(w.said.text, String(words), 'the refusal');
        });
        define('the edit goes through', (w) => status(w, 200, 'the edit'));
    });
}
function serviceHeaders(host, otherModule, as) {
    const headers = { 'content-type': 'application/json' };
    if (as === 'another module')
        Object.assign(headers, { [SERVICE_CALLER_HEADER]: otherModule, [SERVICE_PASS_HEADER]: host.host.mintPass() });
    if (as === 'an unminted pass')
        Object.assign(headers, { [SERVICE_CALLER_HEADER]: HOST_CALLER, [SERVICE_PASS_HEADER]: 'q'.repeat(40) });
    if (as === 'Kehikot')
        Object.assign(headers, { [SERVICE_CALLER_HEADER]: HOST_CALLER, [SERVICE_PASS_HEADER]: host.host.mintPass() });
    return headers;
}
/** The door token must win over the other session's token in the message body. */
class ConversationKeys extends Map {
    async send(host, title, other) {
        await host.call(this.get(title), 'send_message', { body: 'hello', placeToken: this.get(other) });
        return { status: host.answer?.isError ? 400 : 200, text: host.answer?.text ?? '' };
    }
    sentAs(bench) {
        const sends = bench?.host.asked.filter((one) => one.method === 'messages.send') ?? [];
        const token = sends.at(-1)?.params.token;
        for (const [title, key] of this)
            if (key === token)
                return title;
        return token === undefined ? null : String(token);
    }
}
/** The module supplies the real server, transcript writer and host. Each scenario owns its keys and worktrees. */
export class SecurityFixtureWorld extends Scenario {
    fixture;
    async server(request) {
        const before = await this.fixture.before(request.clone(), new URL(request.url));
        if (before)
            return before;
        const { doorsFetch, manifest, answer, routes } = this.fixture;
        const doors = doorsFetch({ ...routes, manifest, answer });
        return (await doors(request)) ?? new Response('not found', { status: 404 });
    }
    async typesHere(title, holds = true) {
        this.said = { status: 200, text: await this.fixture.here(this.id(title), holds) };
    }
    onScreen(space) {
        this.show(space, this.runs);
    }
    runsIn(title, folder = 'the project') {
        const id = this.conversation(title);
        const cwd = folder === 'the project' ? this.project : this.dir('elsewhere');
        this.running.push({ session: id, kind: 'interactive', called: 'interactive', handle: null, pid: 4000 + this.n, cwd, startedAt: 1, name: title });
    }
    guardNeeds(token, program, host) {
        return {
            program, host,
            startedOf: (asked) => asked === token ? { projectPath: this.project, projectId: null, place: this.place('Auth') } : null,
            keptGuards: () => null,
            keepGuards: () => { },
        };
    }
    async closeScenario() {
        await this.bench?.close();
        for (const one of this.undo.reverse())
            await one();
        this.removeFolders();
    }
    bench = null;
    guards = [];
    async host() {
        const { manifest, answer, bench } = this.fixture;
        return this.bench ??= await bench.open({
            project: this.project, manifest,
            door: async (method, path, query, body) => answer(method, path, query, body, null),
            adopt: async () => { throw new Error('Use the placement command to adopt a security scenario session'); },
        });
    }
    async headers(as) {
        return serviceHeaders(await this.host(), this.fixture.otherModule, as);
    }
    guardedBy(why) {
        this.guards = placedGuardsSchema.parse([{ module: this.fixture.guardModule, name: 'Worktrees', guard: {
                    id: 'main-checkout', tool: 'edit', match: { checkouts: ['main'] }, action: 'deny', why,
                } }]);
    }
    filed(title, exists, readPlaces, homeOf) {
        if (!exists(this.fixture.join(this.project, '.kehikot')))
            return null;
        const read = readPlaces(this.project);
        if (!read.ok)
            throw new Error(read.error);
        const home = homeOf(read.value, this.id(title));
        if (home === null)
            return null;
        for (const space of ['Auth', 'Docs', 'Billing'])
            if (this.fixture.placeKey(this.place(space)) === home)
                return space;
        return home;
    }
    show(space, runs) {
        const page = `page-${++this.n}-security`;
        runs.feeds(page);
        runs.show(page, { projectPath: this.project, key: this.fixture.placeKey(this.place(space)), place: this.place(space), onScreen: true });
    }
    placement(holds, program, runs) {
        return {
            program,
            showingIn: (path) => runs.showingIn(path),
            knownProjects: () => [this.project],
            hostHas: async (folder) => holds && folder === this.project,
            told: (path, assigned) => runs.told(path, assigned),
        };
    }
    undo = [];
    ids = new Map();
    keys = new ConversationKeys();
    worktrees = new Map();
    secret = null;
    said = null;
    constructor(fixture) {
        super(fixture.folders);
        this.fixture = fixture;
    }
    place(space) {
        return { epic: space.toLowerCase(), parts: [], kehikko: this.fixture.kehikko, kehikkoName: 'Development' };
    }
    id(title) {
        const id = this.ids.get(title);
        if (!id)
            throw new Error(`no conversation is called ${JSON.stringify(title)} here`);
        return id;
    }
    kehikotStartsWithKey() {
        this.secret = this.fixture.mintLaunchSecret();
        const had = this.fixture.env[this.fixture.secretName];
        this.fixture.env[this.fixture.secretName] = this.secret;
        this.undo.push(() => {
            if (had === undefined)
                delete this.fixture.env[this.fixture.secretName];
            else
                this.fixture.env[this.fixture.secretName] = had;
        });
    }
    async asksForTools(withKey) {
        const headers = { 'content-type': 'application/json', ...(withKey && this.secret ? { authorization: `Bearer ${this.secret}` } : {}) };
        const response = await this.server(new Request(new URL('/mcp', this.fixture.origin), { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) }));
        this.said = { status: response.status, text: await response.text() };
    }
    placedIn(title, space) {
        const id = this.conversation(title);
        const written = this.fixture.assign(this.project, this.place(space), id, { own: true });
        if (!written.ok)
            throw new Error(written.error);
    }
    async launchedIn(title, space) {
        const host = await this.host();
        const id = this.conversation(title);
        const written = this.fixture.assign(this.project, this.place(space), id, { own: false });
        if (!written.ok)
            throw new Error(written.error);
        const token = this.fixture.token(this.project, id);
        if (!token)
            throw new Error('no key was given');
        host.host.issued.set(token, { module: this.fixture.module, project: this.project });
        this.keys.set(title, token);
    }
    async sendsWithKeyOf(title, other) {
        const host = await this.host();
        this.said = await this.keys.send(host, title, other);
    }
    sentAs() {
        return this.keys.sentAs(this.bench);
    }
    repository(worktree) {
        this.worktrees.set(worktree, this.fixture.guardRepository(this.project, this.dir('worktrees'), worktree));
    }
    startedIn(title, space) {
        const id = this.conversation(title);
        const written = this.fixture.assign(this.project, this.place(space), id, { own: true });
        if (!written.ok)
            throw new Error(written.error);
        const token = this.fixture.token(this.project, id);
        if (!token)
            throw new Error('no token was given');
        this.keys.set(title, token);
    }
    fileIn(where, file) {
        if (where === 'the main checkout')
            return this.fixture.join(this.project, file);
        if (where === 'outside any checkout')
            return this.fixture.join(this.dir('scratch'), file);
        const worktree = this.worktrees.get(where.replace(/^the worktree /, '').replace(/^"|"$/g, ''));
        if (!worktree)
            throw new Error(`no ${where} here`);
        return this.fixture.join(worktree, file);
    }
}
export function securityProgram(program, file, running) {
    return {
        ...program,
        find: () => ({ file, looked: ['/fake/bin'], usual: [] }),
        supports: async () => ({ ok: true, missing: null, tells: false, lists: true, names: false, configures: false, plugins: false }),
        active: async () => ({ known: true, active: running }),
    };
}
/** Programs that write a private JSON file with bearer credentials. */
export class PrivateDoorsWorld extends SecurityFixtureWorld {
    config;
    doorsFile = null;
    constructor(fixture, config) {
        super(fixture);
        this.config = config;
    }
    doorsCarryKey() {
        const written = JSON.parse(this.config.readFileSync(this.doorsFile, 'utf8'));
        const servers = Object.entries(written.mcpServers);
        if (!servers.length)
            throw new Error('the doors file names no door');
        for (const [name, server] of servers) {
            if (server.headers?.Authorization !== `Bearer ${this.secret}`)
                throw new Error(`the door ${name} does not carry the launch key: ${JSON.stringify(server.headers ?? null)}`);
        }
    }
    doorsOnlyThePersons() {
        const file = this.config.statSync(this.doorsFile).mode & 0o777;
        const folder = this.config.statSync(this.fixture.join(this.doorsFile, '..')).mode & 0o777;
        if (file !== 0o600 || folder !== 0o700)
            throw new Error(`the doors file is ${file.toString(8)} in a folder ${folder.toString(8)}, not 600 in 700`);
    }
}
/** The host offers one HTTP door with a fresh test ticket, separate from the launch key. */
export function sessionDoor(module, name, url) {
    return { module, name, url: url('http://127.0.0.1:4170', module, 't'.repeat(22)), transport: 'http' };
}
