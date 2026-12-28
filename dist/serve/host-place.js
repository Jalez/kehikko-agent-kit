import { PLACE_TOKEN, NOTES_MESSAGES_MOST, agentMessageSchema, agentChangesSchema, hostChangesSchema, LIMITS, everywhereSkillSchema, kehikkoSkillsSchema, placedGuardsSchema, oneLine, noticeBoardSchema } from 'kehikot-module-protocol';
import { doorUrl, loopbackOrigin, askedHosts, launchHeaders, launchKeyOf, stableDoors, startingHost } from 'kehikot-module-protocol/serve';
/**
 * The doors a session is given: every one on the stable address of the host that started this
 * module (`stableDoors`, protocol 2.95.0), whatever address it was handed with — another host's, a
 * module's own port — and the ones that name no module dropped. No starting host: as handed.
 */
export function onStartingHost(doors, host, token) {
    return host ? stableDoors(doors, host, token) : [...doors];
}
/**
 * Ask the host for a session's doors and the modules on its kehikko (`POST /host/place`). Null
 * when no host answers or it refuses. Asked again with the same token, it is the kehikko as it is
 * now: what `context.ts` tells a running session changed.
 */
export async function hostPlace(moduleId, asked, options) {
    if (!PLACE_TOKEN.test(asked.token))
        return null;
    for (const origin of askedHosts(options.env)) {
        const control = new AbortController();
        const timer = setTimeout(() => control.abort(), options.timeoutMs ?? 1500);
        try {
            const response = await (options.fetch ?? fetch)(`${origin}/host/place`, {
                method: 'POST',
                /* A program's write to the host: it carries the launch key (protocol 2.148.0), none from an older host. */
                headers: { 'content-type': 'application/json', ...launchHeaders(launchKeyOf(askedHosts(options.env)[0], options.env)) },
                body: JSON.stringify({ module: moduleId, token: asked.token, project: asked.projectPath, projectId: asked.projectId, kehikko: asked.kehikko, messages: asked.messages === true, ...(asked.notices ? { notices: true } : {}) }),
                signal: control.signal,
            });
            if (!response.ok)
                continue;
            const said = (await response.json());
            if (said.ok !== true || said.token !== asked.token || !Array.isArray(said.doors))
                continue;
            const everywhere = everywhereSkillSchema.array().max(LIMITS.EVERYWHERE_SKILLS).safeParse(said.everywhere);
            return {
                /* On the starting host's stable address, whatever this host handed (protocol 2.95.0). */
                doors: onStartingHost(said.doors.filter(isDoor).slice(0, 64), startingHost(options.env) ?? origin, asked.token),
                modules: Array.isArray(said.modules) ? said.modules.flatMap(moduleOn).slice(0, 64) : null,
                absent: Array.isArray(said.absent) ? said.absent.flatMap(absentOne).slice(0, 32) : null,
                messages: Array.isArray(said.messages) ? said.messages.flatMap((one) => { const read = agentMessageSchema.safeParse(one); return read.success ? [read.data] : []; }).slice(0, NOTES_MESSAGES_MOST) : null,
                messagesMore: typeof said.messagesMore === 'number' && Number.isInteger(said.messagesMore) && said.messagesMore > 0 ? said.messagesMore : 0,
                everywhere: everywhere.success ? everywhere.data : null,
                kehikkoSkills: kehikkoSkillsOf(said.kehikkoSkills),
                guards: said.guards === undefined ? null : placedGuardsSchema.parse(said.guards),
                host: hostChangesOf(said.host),
                notices: noticeBoardSchema.safeParse(said.notices).data ?? null,
            };
        }
        catch {
            /* Not this origin. */
        }
        finally {
            clearTimeout(timer);
        }
    }
    return null;
}
/** The kehikko's own skills in a host's answer (protocol 2.53.0): each that parses, or null when the host did not say. */
export function kehikkoSkillsOf(raw) {
    if (raw === undefined)
        return null;
    const read = kehikkoSkillsSchema.safeParse(raw);
    return read.success ? read.data : null;
}
/** Kehikot's own changes for agents in a host's answer (protocol 2.62.0), or null when it did not say or they do not parse. */
export function hostChangesOf(raw) {
    if (raw === undefined)
        return null;
    const read = hostChangesSchema.safeParse(raw);
    return read.success ? read.data : null;
}
/** A listed module's version and its releases' lines for agents (protocol 2.62.0), when the host said them. */
function changesOf(one) {
    const version = typeof one.version === 'string' && /^\d+\.\d+\.\d+$/.test(one.version) ? one.version : null;
    if (!version)
        return {};
    const changes = agentChangesSchema.safeParse(one.changes ?? []);
    return { version, changes: changes.success ? changes.data : [] };
}
/** Ask the host for a session's doors (`POST /host/place`). Null when no host answers or it refuses: the session then starts exactly as it did before. */
export async function hostDoors(moduleId, asked, options) {
    return (await hostPlace(moduleId, asked, options))?.doors ?? null;
}
const MODULE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
/** One listed container, or nothing for anything that is not one. Every string is cut to one short line of text. */
function moduleOn(raw) {
    if (typeof raw !== 'object' || raw === null)
        return [];
    const one = raw;
    if (typeof one.module !== 'string' || !MODULE.test(one.module))
        return [];
    const door = typeof one.door === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(one.door) ? one.door : null;
    const skills = Array.isArray(one.skills) ? one.skills.filter((name) => typeof name === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(name)).slice(0, 16) : [];
    const says = oneLine(one.says);
    return [{ module: one.module, name: oneLine(one.name, 80) || one.module, summary: oneLine(one.summary), ...(says ? { says } : {}), door, skills, ...changesOf(one) }];
}
/** One installed module absent from the kehikko, with what it says there; nothing for anything else. */
function absentOne(raw) {
    if (typeof raw !== 'object' || raw === null)
        return [];
    const one = raw;
    const says = oneLine(one.says);
    if (typeof one.module !== 'string' || !MODULE.test(one.module) || !says)
        return [];
    return [{ module: one.module, name: oneLine(one.name, 80) || one.module, says }];
}
function isDoor(raw) {
    if (typeof raw !== 'object' || raw === null)
        return false;
    const door = raw;
    if (typeof door.module !== 'string' || typeof door.name !== 'string' || typeof door.url !== 'string')
        return false;
    if (!/^[A-Za-z0-9_.-]{1,64}$/.test(door.name))
        return false;
    try {
        const url = new URL(door.url);
        return (url.protocol === 'http:' || url.protocol === 'https:') && ['127.0.0.1', 'localhost'].includes(url.hostname);
    }
    catch {
        return false;
    }
}
/** Bind each module's own identity once. Read the environment at call time. */
export function sessionDoors(moduleId, name, environment) {
    function withOwnDoor(doors, host, token) {
        if (doors?.some((door) => door.module === moduleId))
            return [...doors];
        if (!host || !loopbackOrigin(host) || !PLACE_TOKEN.test(token))
            return doors ? [...doors] : null;
        const own = { module: moduleId, name, url: doorUrl(host, moduleId, token), transport: 'http' };
        return [...(doors ?? []).filter((door) => door.name !== name), own];
    }
    const hostOrigins = (env = environment()) => askedHosts(env);
    const launchKey = (env = environment()) => launchKeyOf(hostOrigins(env)[0], env);
    const lookup = (asked, options = {}) => hostPlace(moduleId, asked, { ...options, env: options.env ?? environment() });
    const hostDoors = async (asked, options) => (await lookup(asked, options))?.doors ?? null;
    return { withOwnDoor, hostOrigins, launchKey, hostPlace: lookup, hostDoors };
}
export function serverName(name) {
    return name.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) || 'kehikot';
}
/** Only the module supplies the file operation and path. */
export function configRemover(remove) {
    return (file) => {
        if (!file)
            return;
        try {
            remove(file, { force: true });
        }
        catch {
            /* Gone already. */
        }
    };
}
