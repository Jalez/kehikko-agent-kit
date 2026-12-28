import { runFeatures } from './gherkin.js';
export function repositoryFixtures({ join, realpathSync, rmSync, run, env }) {
    /** git in the test project only: no config of the person's, a test's own name. */
    const GIT_ENV = { ...env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid' };
    function git(cwd, ...args) {
        const done = run(['git', ...args], { cwd, env: GIT_ENV });
        if (done.exitCode !== 0)
            throw new Error(`git ${args.join(' ')}: ${done.stderr.toString()}`);
    }
    function conformanceRepository(dir) {
        const project = dir();
        /* A repository, for the worktrees a task is sent to (protocol 2.117.0). */
        git(project, 'init', '-q', '-b', 'main');
        git(project, 'commit', '-q', '--allow-empty', '-m', 'start');
        let worktrees = 0;
        return {
            project,
            worktree: async (where) => {
                worktrees += 1;
                const branch = `space-${worktrees}`;
                const folder = where === 'inside' ? join(project, `wt-${worktrees}`) : join(dir(), `wt-${worktrees}`);
                git(project, 'worktree', 'add', '-q', '-b', branch, folder);
                const real = realpathSync(folder);
                /* Asked more than once (and after the folder is put back empty): its files go, and git forgets it. */
                const remove = () => {
                    rmSync(real, { recursive: true, force: true });
                    git(project, 'worktree', 'prune');
                };
                return { folder: real, branch, remove };
            }
        };
    }
    function guardRepository(project, parent, branch) {
        git(project, 'init', '-q', '-b', 'main');
        git(project, 'commit', '-q', '--allow-empty', '-m', 'start');
        const folder = join(parent, branch);
        git(project, 'worktree', 'add', '-q', '-b', branch, folder);
        return realpathSync(folder);
    }
    return { conformanceRepository, guardRepository };
}
/** A discovered interactive session that was launched outside the host. */
export function outsideProgram(project, session, file) {
    const running = [{ session, kind: 'interactive', called: 'interactive', handle: null, pid: 4242, cwd: project, startedAt: 1, name: '' }];
    return {
        find: () => ({ file, looked: ['/fake/bin'], usual: [] }),
        supports: async () => ({ ok: true, missing: null, tells: false, lists: true, names: false, configures: false, plugins: false }),
        active: async () => ({ known: true, active: running }),
    };
}
export function standInProgram(tools, source, bin, executable, RUNS, WHERE, behaviour, end) {
    const { env, delimiter, join, chmodSync, copyFileSync } = tools;
    for (const name of [executable, executable + '.ts']) {
        copyFileSync(join(source, name), join(bin, name));
        chmodSync(join(bin, name), 0o755);
    }
    if (tools.runtime)
        copyFileSync(tools.runtime, join(bin, 'runtime.js'));
    const had = { PATH: env.PATH, STANDIN_BOOT_MS: env.STANDIN_BOOT_MS, STANDIN_BOOT_FAILS: env.STANDIN_BOOT_FAILS, STANDIN_RUNS: env.STANDIN_RUNS, STANDIN_WHERE: env.STANDIN_WHERE };
    env.PATH = `${bin}${delimiter}${env.PATH ?? ''}`;
    env.STANDIN_RUNS = RUNS;
    env.STANDIN_WHERE = WHERE;
    env.STANDIN_BOOT_MS = String(behaviour.bootMs);
    if (behaviour.fails)
        env.STANDIN_BOOT_FAILS = '1';
    else
        delete env.STANDIN_BOOT_FAILS;
    return () => {
        for (const [name, value] of Object.entries(had)) {
            if (value === undefined)
                delete env[name];
            else
                env[name] = value;
        }
        end();
    };
}
export const writingPlace = { epic: 'thesis', parts: [], kehikko: { key: 'k1a2b3c4' }, kehikkoName: 'writing' };
/** Use the real placement record and delivery loop. The host should hear only the initial lookup. */
export function conformanceSessions(options) {
    const { project, module } = options;
    function issue(host, id, epic) {
        const placed = options.assign(project, { ...writingPlace, epic }, id, { own: false });
        if (!placed.ok)
            throw new Error(placed.error);
        const token = options.token(id);
        host.issued.set(token, { module, project });
        return token;
    }
    return {
        launched: async (host) => ({ token: issue(host, options.launched, 'launched') }),
        idle: async (host) => {
            const resume = options.pause?.();
            try {
                const id = '66666666-6666-4666-8666-666666666666';
                const token = issue(host, id, 'idle');
                const delivery = options.delivery(() => [{ key: id, token, own: true, state: 'idle', wake: true, act: false }]);
                await delivery.look();
                delivery.start();
                return () => {
                    delivery.stop();
                    resume?.();
                };
            }
            catch (error) {
                resume?.();
                throw error;
            }
        },
    };
}
/** Show a real page in the project and expose the placement callbacks the external session will use. */
export function shownProject(project, program, key, runs) {
    runs.feeds('page-conformance');
    runs.show('page-conformance', { projectPath: project, key, place: writingPlace, onScreen: true });
    return {
        program,
        showingIn: (path) => runs.showingIn(path),
        knownProjects: () => [project],
        hostHas: async (folder) => folder === project,
        told: (path, assigned) => runs.told(path, assigned),
    };
}
export function hookServer(before, after, create, runs) {
    let server;
    before(async () => {
        server = create();
        await new Promise(done => server.listen(0, '127.0.0.1', done));
        const address = server.address();
        if (!address || typeof address === 'string')
            throw new Error('No loopback port for the hook server');
        runs().port = () => address.port;
    });
    after(() => {
        runs().port = () => null;
        server.close();
    });
}
export function taskDoor(path, dispatch) {
    return async (body, headers) => {
        const url = new URL(`http://127.0.0.1:1${path}`);
        const said = await dispatch(new Request(url, { method: 'POST', headers, body: JSON.stringify(body) }), url);
        if (!said)
            return { status: 404, body: null };
        return { status: said.status, body: await said.json().catch(() => null) };
    };
}
/** The task checks must inspect both the initial process and the resumed one. */
export function conformanceOptions(options) {
    const { manifest, project, answer, outside, start, program, held, resume, worktree, ran } = options;
    return {
        manifest, project,
        door: (method, path, query, body) => answer(method, path, query, body, null),
        adopt: async () => ({ said: await options.adopt(), conversation: outside }),
        ...conformanceSessions(options),
        tasks: {
            start, program,
            prepare: { held, resume },
            folder: { worktree, ran, resume },
        },
        ...(options.reportWithinMs === undefined ? {} : { reportWithinMs: options.reportWithinMs }),
    };
}
/** Remember the last running session even if a subsequent resume is refused. */
export function resumeSession(runs, sleep, ready) {
    const last = new Map();
    return async (conversation) => {
        const live = runs();
        const found = live.find(conversation);
        if (found && !found.ended)
            last.set(conversation, found);
        const run = last.get(conversation);
        if (!run)
            return { ok: false, why: 'This module runs no such conversation.' };
        const { projectPath } = run;
        const place = run.at ?? run.place ?? { epic: null, parts: [], kehikko: null };
        const id = run.settled ?? conversation;
        await ready?.(live, projectPath, id);
        live.end(run.id);
        await sleep(500);
        const again = await live.start(projectPath, id, {
            what: 'session', projectPath, place, session: id, unwatched: true, cols: 80, rows: 24,
        });
        return 'code' in again ? { ok: false, why: again.why ?? 'it would not resume' } : { ok: true };
    };
}
export function hookRequest(answer) {
    return (request, response) => {
        const url = new URL(request.url ?? '/', 'http://127.0.0.1');
        request.resume();
        void answer(request.method ?? 'GET', url.pathname, url.searchParams, null, String(request.headers['x-module-ticket'] ?? '')).then(reply => response.writeHead(reply?.status ?? 404).end());
    };
}
/** All feature files share one binding check. The protocol suite has its own hooks and timeout. */
export function moduleFeatures(runner, files, read, steps, worlds, protocol) {
    const features = files.filter(name => name.endsWith('.feature')).sort().map(name => ({ file: `behaviour/${name}`, text: read(name) }));
    const known = Array.from(read('../docs/use-cases.md').matchAll(/^## (UC-[A-Z0-9-]+) /gm), match => match[1]);
    runFeatures({
        features, steps, useCases: { known, uncovered: [] }, runner, world: async () => new worlds.main(),
        worlds: { program: async () => new worlds.program(), security: async () => new worlds.security() },
    });
    runner.describe('the agent-module conformance', () => {
        protocol.hooks();
        runFeatures({ features: [protocol.feature()], steps: protocol.steps, world: protocol.world, runner, timeout: 180_000 });
    });
}
/** Capture the stand-in's actual command lines and working directories. Each provider evaluates its own read-only flags. */
export function conformanceFixture(tools) {
    const { join, tmpdir, realpathSync, mkdtempSync, existsSync, readFileSync, live } = tools;
    const made = [];
    const dir = () => {
        const one = realpathSync(mkdtempSync(join(tmpdir(), tools.prefix)));
        made.push(one);
        return one;
    };
    const commands = join(dir(), 'runs');
    const locations = join(dir(), 'where');
    function lines(file) {
        return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line)) : [];
    }
    return {
        cleanup() { for (const one of made)
            tools.rmSync(one, { recursive: true, force: true }); },
        options(input) {
            const { project, worktree } = input.repository(dir);
            const { outside, launched } = input.sessions ?? {
                outside: '44444444-4444-4444-8444-444444444444', launched: '55555555-5555-4555-8555-555555555555',
            };
            return conformanceOptions({
                ...input, project, worktree, outside, launched, ...input.bind(project, outside),
                ran: () => lines(locations),
                held: () => lines(commands).map(input.heldToReading),
                program: async (behaviour) => standInProgram(tools, tools.source, dir(), tools.executable, commands, locations, behaviour, () => { for (const run of live().sessions())
                    live().end(run.id); }),
            });
        },
    };
}
/** Let the host adopt an external conversation and deliver to the same visible run registry. */
export function moduleFixture(options) {
    const { manifest, module, assign, answer, placeKey, tokenFor, freshToken, deliveryOf } = options;
    const token = (project, id) => tokenFor(project, id, freshToken);
    function bind(project, outside) {
        const program = { ...options.program, ...outsideProgram(project, outside, options.executable) };
        const runs = new options.Runs({ program, screen: options.screen, spawn: () => { throw new Error('nothing is started here'); }, every: null, watchEvery: null });
        const needs = shownProject(project, program, options.placeKey(writingPlace), runs);
        return {
            adopt: () => options.here(outside, '', needs),
            token: (id) => token(project, id),
            delivery: (sessions) => deliveryOf(runs, () => { }, sessions),
        };
    }
    const { conformanceRepository, guardRepository } = repositoryFixtures({ ...options.folders, ...options.git });
    return {
        conformance: { manifest, module, assign, answer, bind, repository: conformanceRepository },
        security: { placeKey, token, guardRepository },
        folders(kind) {
            return { ...options.folders, prefix: 'kehikko-' + options.folders.name + '-' + kind + '-' };
        },
        terminal: {
            folders: { ...options.folders, prefix: 'kehikko-' + options.folders.name + '-behaviour-' },
            files: { ...options.files, moduleFolder: options.folders.name },
            program: options.program, here: options.here,
            create: (setup) => new options.Runs({ ...setup, screen: options.screen }),
        },
    };
}
