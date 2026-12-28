import { manifestSchema, HELD_PATH, PLACE_FACTS_PARAM, PROJECT_ID } from 'kehikot-module-protocol';
import { hostHasProject, hostProject, NO_HOST_ANSWERED, deliveryReply, refuseTicket, sameTicket, settingsDoor } from 'kehikot-module-protocol/serve';
import { sessionDoors } from './session-doors.js';
import { deleteExtra } from './delete-extra.js';
const ok = (body) => ({ status: 200, body });
const bad = (error, status = 400) => ({ status, body: { ok: false, error } });
export function deleteOther(deletePort) {
    return (projectPath, key, session, confirm) => deleteExtra(deletePort(), { projectPath, key, session, confirm });
}
/** Resolve only the provider's own claim. Each provider's here() verifies the conversation and folder. */
export function hereDoor({ program, here, theRuns, hostCheck, fromRun, vouch, folder }) {
    return async (query, _body, ticket) => {
        const runs = theRuns();
        const session = (query.get('session') ?? '').slice(0, 64) || fromRun?.((query.get('run') ?? '').slice(0, 64)) || '';
        const said = await here(session, query.get('say') ?? '', {
            program,
            ...(vouch ? { vouched: vouch(session, ticket) } : {}),
            showingIn: project => runs.showingIn(project),
            knownProjects: () => runs.knownProjects(),
            hostHas: path => hostCheck.says(path),
            told: (project, assigned) => runs.told(project, assigned),
        }, folder ? (query.get('folder') ?? '').slice(0, 4096) : undefined);
        return { status: 200, body: null, raw: { bytes: `${said}\n`, type: 'text/plain; charset=utf-8' } };
    };
}
function hookReply(said) {
    return said ? { status: 200, body: null, raw: { bytes: JSON.stringify(said), type: 'application/json' } } : { status: 204, body: null };
}
/** Public metadata, independently vouched host and session calls, then ticketed page controls. */
export function dispatch(port) {
    const { ID, VERSION, WHERE, TICKET, PLACE_TOKEN, DELIVER_PATH, projectRoot, skillAt, mcp, settings, theRuns, saidVars, listing, isKehikkoKey, rekey, readSettings, readPlaceKey } = port;
    async function answer(...args) {
        const [method, path, query, body, ticket] = args;
        if (path === '/healthz')
            return ok({ ok: true, id: ID, version: VERSION, where: WHERE });
        if (path === '/mcp') {
            if (method !== 'POST')
                return bad('the MCP door takes POST', 405);
            if (!body || typeof body.method !== 'string') {
                return { status: 400, body: { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'not a request' } } };
            }
            return mcp({ ...body, method: body.method }, query.get('kehikot-place'));
        }
        /* The skills this module offers (protocol 2.5.0): each one's SKILL.md, as text. Public: it is
           what a host shows a person before they install it, and holds nothing of anybody's. */
        const skill = skillAt(path);
        if (skill) {
            if (method !== 'GET')
                return bad('this door takes GET', 405);
            return { status: 200, body: null, raw: { bytes: skill.text, type: 'text/markdown; charset=utf-8' } };
        }
        if (!path.startsWith('/api/'))
            return null;
        if (port.primePlaces) {
            const named = query.get('projectPath') ?? query.get('project') ?? (typeof body?.projectPath === 'string' ? body.projectPath : null);
            if (named)
                await port.primePlaces(named);
        }
        const said = await settings(...args);
        if (said)
            return said;
        if (path === '/api/state' || path === '/api/here' || path === '/api/context') {
            if (method !== 'POST')
                return bad('this door takes POST', 405);
            if (path === '/api/here')
                return port.here(query, body, ticket);
            if (path === '/api/context')
                return hookReply(await port.context(query, body, ticket));
            const thread = query.get('thread') ?? '';
            const agent = query.get('agent');
            const took = port.state({
                query, body, ticket, session: query.get('session') ?? '', event: query.get('event') ?? '',
                thread: port.isId(thread) ? thread : null,
                agent: agent ? { id: agent.slice(0, 64), type: query.get('type')?.slice(0, 64) ?? null } : null,
            });
            if (took === 'send-back')
                return { status: 200, body: null, raw: { bytes: 'send-back', type: 'text/plain; charset=utf-8' } };
            return took ? { status: 204, body: null } : bad('that is not a running session’s own report', 403);
        }
        if (path === DELIVER_PATH)
            return deliveryReply(method, body, port.deliver);
        if (path === HELD_PATH && method === 'GET')
            return ok({ ...theRuns().restartEnds() });
        if (path === '/api/kehikot/place' && method === 'GET') {
            const token = query.get('kehikot-place') ?? '';
            if (!PLACE_TOKEN.test(token))
                return ok({ ok: true, place: null });
            return ok(await theRuns().recordedPlace(token, query.get('project'), query.get(PLACE_FACTS_PARAM) === '1'));
        }
        if (path === '/api/guard') {
            if (method !== 'POST')
                return bad('this door takes POST', 405);
            const said = await theRuns().guard((query.get('session') ?? '').slice(0, 64), ticket, body, query.get('direct') === '1', { sure: query.get('posts') === '1', vars: saidVars(query) });
            /* The session's guards cannot be known yet (Kehikot is restarting): guard.sh asks again rather than let the tool run unguarded. */
            if (said === 'unknown')
                return { status: 503, body: { ok: false, error: 'Kehikot is not answering yet; ask again in a moment.' } };
            return hookReply(said);
        }
        const program = await port.programDoor?.(...args);
        if (program)
            return program;
        const refused = refuseTicket(ticket, TICKET);
        if (refused)
            return refused;
        if (path === '/api/place' && method === 'GET') {
            const id = query.get('projectId') ?? '';
            const said = await listing(query.get('projectPath') ?? '', query.get('key') ?? '', undefined, undefined, PROJECT_ID.test(id) ? id : null);
            return said.ok ? ok(said) : bad(said.error);
        }
        if (path === '/api/rekey' && method === 'POST') {
            const said = (typeof body?.kehikko === 'object' && body.kehikko !== null ? body.kehikko : {});
            if (!isKehikkoKey(said.key))
                return bad('that is not a kehikko’s key');
            const written = rekey(typeof body?.projectPath === 'string' ? body.projectPath : null, {
                key: said.key,
                name: typeof said.name === 'string' ? said.name.slice(0, 120) : '',
                id: typeof said.id === 'number' && Number.isSafeInteger(said.id) ? said.id : undefined,
            });
            return written.ok ? ok({ ok: true, moved: written.value.moved }) : bad(written.error);
        }
        if (path === '/api/told' && method === 'GET') {
            const said = theRuns().toldFor(query.get('projectPath'), (query.get('session') ?? '').slice(0, 64));
            return ok({ ok: true, told: said });
        }
        if (path === '/api/settings' && method === 'GET') {
            const root = projectRoot(query.get('projectPath'));
            if (!root.ok)
                return bad(root.error);
            return ok({ ok: true, settings: readSettings(root.value) });
        }
        const session = await sessionDoors(method, path, query, body, port);
        if (session)
            return session;
        if (path === '/api/delete-other' && method === 'POST') {
            const id = typeof body?.session === 'string' ? body.session : '';
            const key = typeof body?.key === 'string' ? body.key : '';
            if (!port.isId(id))
                return bad('that is not a session id');
            if (!readPlaceKey(key))
                return bad('that is not a place this module wrote');
            const root = projectRoot(typeof body?.projectPath === 'string' ? body.projectPath : null);
            if (!root.ok)
                return bad(root.error);
            const answer = await port.deleteConversation(root.value, key, id, body?.confirm === true, typeof body?.reviewed === 'string' ? body.reviewed : undefined);
            if (answer.outcome === 'deleted')
                theRuns().told(root.value);
            return ok({ ok: true, ...answer });
        }
        return (await port.pageDoor(...args)) ?? bad('not here', 404);
    }
    /**
     * `GET /api/feed`: what changes while a page is open, as server-sent events.
     *
     * Every change of a running session's state (an unnamed event), and — for a
     * page that says a host is framing it — the notices raised for a person who
     * is not looking (`notice`), which only a framed page can pass on, and the whole
     * activity list (`activity`: on arrival and on every change) that the page hands to
     * the host as `activity.set`. The page
     * opens it instead of asking on a clock.
     *
     * Ticketed like the read it sits beside, since a notice carries a session's
     * label. An `EventSource` cannot send a header, so the ticket is in the
     * query; the address is this module's own origin and is asked by its own
     * page, and nothing logs it.
     */
    const stream = (method, path, query, emit, ticket) => {
        if (path !== '/api/feed')
            return null;
        if (method !== 'GET')
            return { reply: bad('this door takes GET', 405) };
        if (!sameTicket(ticket ?? query.get('ticket'), TICKET))
            return { reply: refuseTicket(null, TICKET) };
        /* The project the page is framed in: its activity list is that project's sessions only. */
        const asked = query.get('project');
        const project = asked ? projectRoot(asked) : null;
        const page = query.get('page');
        /* What the page says it shows is kept while this stream is open: the page says it on every change
           and again whenever this stream (re)opens, and never on a clock. */
        const fed = page ? theRuns().feeds(page) : null;
        const stop = theRuns().subscribe({
            notices: query.get('notices') === '1',
            project: project?.ok ? project.value : null,
            state: (stated) => emit(stated),
            notice: (notice) => emit(notice, 'notice'),
            activity: (items) => emit({ items }, 'activity'),
            sessions: (project, assigned) => emit({ project, ...(assigned ?? {}) }, 'sessions'),
            context: (said) => emit(said, 'context'),
        });
        /* A page that stops following has nothing on screen any more, as far as `/kehikot-here` knows. */
        const close = () => {
            stop();
            fed?.();
        };
        return { close };
    };
    return { answer, stream };
}
export function projectSettings({ ID, TICKET, SETTINGS, SETTINGS_FILE, projectRoot, hostCheck, readSettings, writeSettings, settingIssue, theRuns, empty, vouch, }) {
    const settings = settingsDoor({
        module: ID,
        fields: SETTINGS,
        ticket: TICKET,
        vouch,
        read: async (project) => {
            const root = projectRoot(project);
            if (!root.ok)
                return { values: {}, problem: root.error };
            if (!(await hostCheck.has(root.value)))
                return { values: {}, problem: `${root.value} is not a project open in Kehikot.` };
            return { values: Object.fromEntries(Object.entries(readSettings(root.value))), file: SETTINGS_FILE };
        },
        write: async (project, key, value) => {
            const root = projectRoot(project);
            if (!root.ok)
                return root.error;
            if (!(await hostCheck.has(root.value)))
                return `${root.value} is not a project open in Kehikot.`;
            const issue = settingIssue(key, value);
            if (issue)
                return issue;
            const written = writeSettings(root.value, { ...readSettings(root.value), [key]: value });
            if (written.ok)
                theRuns().settingsSaved(root.value);
            return written.ok ? null : written.error;
        },
    });
    const save = (method, path, _query, body) => {
        if (path === '/api/settings' && method === 'POST') {
            const project = typeof body?.projectPath === 'string' ? body.projectPath : null;
            const change = Object.entries(body ?? {}).filter(([key]) => key !== 'projectPath');
            if (!change.length)
                return bad(empty);
            for (const [key, value] of change) {
                const issue = settingIssue(key, value);
                if (issue)
                    return bad(issue);
            }
            const written = writeSettings(project, { ...readSettings(project), ...Object.fromEntries(change) });
            const root = projectRoot(project);
            if (written.ok && root.ok)
                theRuns().settingsSaved(root.value);
            return written.ok ? ok({ ok: true, settings: written.value }) : bad(written.error);
        }
        return null;
    };
    return { settings, save };
}
/** Each server owns its manifest, skill origin and replaceable host checks. */
export function doorProtocol(DECLARED, { serveFrom, skillDeclarations, isSkillPath }) {
    const MANIFEST = manifestSchema.parse({ ...DECLARED, declares: { ...DECLARED.declares, skills: skillDeclarations() } });
    /**
     * Say the origin this process really serves on, once it is listening (vite.config.ts): the skills'
     * text is filled in for it, and the versions the manifest declares follow. In place, because the
     * manifest `doors()` serves is this object's `declares`, read on every request.
     */
    function servingAt(origin) {
        serveFrom(origin);
        const skills = MANIFEST.declares?.skills;
        if (skills)
            skills.splice(0, skills.length, ...skillDeclarations());
    }
    /** The paths `answer` and `stream` are asked about, under Vite (`doors()`) and the built server (`run`) alike. */
    const ours = (path) => path === '/healthz' || path === '/mcp' || path.startsWith('/api/') || isSkillPath(path);
    /** The largest body a door reads. */
    const MOST_READ = 64 * 1024;
    /** Whether the host holds a folder as a project: the protocol's question, here so a test can stand a host in. */
    const hostCheck = {
        has: (folder) => hostHasProject(folder),
        /** The same question, with "no host answered" kept apart from "not a project" (`null`): what `/kehikot-here` says (Jalez/kehikko#629). */
        says: async (folder) => {
            const said = await hostProject(folder);
            return said.project ? true : said.why === NO_HOST_ANSWERED ? null : false;
        },
    };
    return { MANIFEST, servingAt, ours, MOST_READ, hostCheck, ok, bad };
}
