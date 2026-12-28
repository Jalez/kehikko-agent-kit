import { issuePlaceToken } from 'kehikot-module-protocol/serve';
import { placeTokenLine } from 'kehikot-module-protocol';
import { isKehikkoKey } from '../page/place.js';
/**
 * The module's "here" command (`/kehikot-here`, or however the program spells a command): a person types it
 * in a conversation, and that conversation is assigned to the kehikko they have on screen. The answer, and
 * what it writes, are the same in every agent module; what is the program's is passed in (`HerePort`):
 *
 * - its words: the program's name, a container of it, its command, and what is said when it cannot be
 *   shown that the conversation is real;
 * - `where`: where the conversation runs, as the program says, or the evidence the module has instead.
 *   Anything on this machine can reach the module's door, so the id is a claim: it is believed only as far
 *   as `where` finds it;
 * - the record: the place record's own reads and writes, at the module's paths.
 *
 * The target is never guessed: the place a framed page of the module has on screen in that project, with a
 * container of it on the open kehikko (`showingIn`). None, or more than one, is said with the kehikot to
 * choose from (`kehikko: <key>`), and nothing is written. What it can do is what "Assign here" in the
 * container does: file one conversation under one place of its own project, and make it that place's own
 * when it had none or `own` was said. `off` alone is the container's "Disconnect this conversation", for
 * a conversation on screen in none. It starts, ends and types nothing.
 */
/** What answers start with, so the command can tell the module's answer from anything else on the port. */
export const SAID = 'Kehikot:';
/** What a person can add after the command: `own`, `kehikko: <key>`, or `off` alone (disconnect it). */
export function readSay(say) {
    let rest = ` ${say.slice(0, 200)} `;
    let kehikko = null;
    const named = /\skehikko\s*[:=]\s*(\S+)\s/i.exec(rest);
    if (named) {
        kehikko = named[1].toLowerCase();
        if (!isKehikkoKey(kehikko))
            return null;
        rest = rest.replace(named[0], ' ');
    }
    const own = /\sown\s/i.test(rest);
    rest = rest.replace(/\sown(?=\s)/gi, ' ');
    const off = /\soff\s/i.test(rest);
    rest = rest.replace(/\soff(?=\s)/gi, ' ');
    if (rest.trim() || (off && (own || kehikko)))
        return null;
    return { own, kehikko, off };
}
const keyOf = (kehikko) => typeof kehikko === 'object' && kehikko !== null && 'key' in kehikko && typeof kehikko.key === 'string' ? kehikko.key : null;
const listed = (lines) => lines.map((line) => `\n  ${line}`).join('');
/**
 * Do what the command with `say` asks for the conversation `id`, and say what was done in one answer for the
 * person — always starting with `SAID`. Nothing is written unless it says "Assigned".
 */
export async function answerHere(id, say, port) {
    const entries = (record) => Object.values((record?.places ?? {}));
    const { command, aConversation, aContainer, notFound } = port.words;
    /** A place in words: "writing · space Thesis (sub-spaces Methods + Results)". */
    const placeWords = (place) => `${place.kehikkoName || 'the kehikko'} · ${port.placeSpace(place)}`;
    const titleOf = (places, one) => {
        const label = Object.hasOwn(places.sessions, one) ? places.sessions[one]?.label : '';
        return label ? `“${label}”` : 'an untitled conversation';
    };
    /** The kehikot the record knows in a project, one line each, with what to type. */
    const choices = (places, showing) => {
        const lines = new Map();
        for (const one of showing) {
            const key = keyOf(one.place.kehikko);
            if (key && !lines.has(key))
                lines.set(key, `${command} kehikko: ${key}  (${placeWords(one.place)}, on screen)`);
        }
        for (const entry of entries(places)) {
            const key = keyOf(entry.kehikko);
            if (key && !lines.has(key))
                lines.set(key, `${command} kehikko: ${key}  (${entry.kehikko?.name || 'a kehikko'})`);
        }
        return [...lines.values()].slice(0, 12);
    };
    /** The conversation's key in words, appended to every answer that leaves it placed; nothing when the host does not hold one. */
    const keyed = async (said, project, place) => {
        const token = await port.issueKey(project, id, keyOf(place.kehikko));
        return token ? `${said}\n${placeTokenLine(token)}` : said;
    };
    if (!port.isId(id))
        return `${SAID} That is not ${aConversation}’s id, so nothing was assigned.`;
    const asked = readSay(say);
    if (!asked)
        return `${SAID} ${command} takes “own” and “kehikko: <key>”, or “off” on its own, and nothing else. Nothing was changed.`;
    const nothing = asked.off ? 'nothing was disconnected' : 'nothing was assigned';
    const where = await port.where(id);
    if (!where)
        return `${SAID} ${notFound}, so ${nothing}.`;
    const root = port.projectRoot(where.folder);
    const held = root.ok ? await port.hostHas(root.value) : false;
    if (held === null) {
        return `${SAID} Kehikot did not answer in time (it may be busy or restarting), so it could not say whether ${root.ok ? root.value : where.folder} is a project, and ${nothing}. Type ${command} again in a moment.`;
    }
    if (!root.ok || !held) {
        return `${SAID} This conversation runs in ${where.folder}, which is not a project in Kehikot, so ${nothing}. Open that folder as a project, or type ${command} in a conversation started in one. To message a project from here, use the kehikko door: set_my_place with project and a space, then send_message.`;
    }
    const project = root.value;
    /* Its folder's name, as `basename` says it. */
    const name = project.replace(/\/+$/, '').split('/').pop() ?? '';
    const read = port.readPlaces(project);
    const places = read.ok ? read.value : null;
    const before = places ?? { version: 1, places: {}, sessions: {} };
    if (asked.off) {
        const home = port.homeOf(before, id);
        const listedHere = entries(before).some((entry) => entry.sessions.includes(id));
        if (!home && !listedHere) {
            return port.isDetached(before, id)
                ? `${SAID} This conversation is already disconnected from every kehikko. Nothing changed; type ${command} in it to connect it to the kehikko on screen.`
                : `${SAID} This conversation is not connected to any kehikko. Nothing changed.`;
        }
        const written = port.disconnect(project, id);
        if (!written.ok)
            return `${SAID} The record could not be written (${written.error}), so nothing was disconnected.`;
        port.told(project);
        const from = home && Object.hasOwn(before.places, home) ? placeWords(port.placeOf(before.places[home])) : 'its kehikko';
        return `${SAID} Disconnected from ${from}. It belongs to no kehikko now, and nothing connects it again on its own; type ${command} in it to connect it to the kehikko on screen.`;
    }
    const showing = port.showingIn(project);
    let place = null;
    if (asked.kehikko) {
        const key = asked.kehikko;
        const shown = showing.filter((one) => keyOf(one.place.kehikko) === key);
        if (shown.length)
            place = shown[0].place;
        else {
            const kept = entries(places).filter((entry) => keyOf(entry.kehikko) === key);
            if (kept.length === 1)
                place = { ...port.placeOf(kept[0]) };
            else if (kept.length > 1) {
                return `${SAID} The kehikko ${kept[0].kehikko?.name || key} has ${kept.length} places in ${name} (${kept.map((entry) => port.placeSpace(entry)).join('; ')}), so nothing was assigned. Open it with the space you mean, and type ${command} again.`;
            }
            else {
                const can = choices(places, showing);
                return `${SAID} No kehikko ${key} with ${aContainer} is known in ${name}, so nothing was assigned.${can.length ? ` Type one of:${listed(can)}` : ''}`;
            }
        }
    }
    else if (showing.length === 1) {
        place = showing[0].place;
    }
    else if (showing.length > 1) {
        return `${SAID} ${showing.length} kehikot with ${aContainer} are on screen in ${name}, so nothing was assigned. Say which:${listed(choices(places, showing))}`;
    }
    else {
        const can = choices(places, []);
        return (`${SAID} No kehikko with ${aContainer} is on screen in ${name}, so nothing was assigned. Open the kehikko this conversation belongs to and type ${command} again`
            + (can.length ? `, or name one:${listed(can)}` : '.'));
    }
    const key = port.placeKey(place);
    const said = placeWords(place);
    const hadOwn = port.ownOf(before, key);
    if (port.homeOf(before, id) === key && (hadOwn === id || !asked.own)) {
        return keyed(hadOwn === id
            ? `${SAID} This conversation is already this kehikko’s own (${said}). Nothing changed.`
            : `${SAID} This conversation is already assigned to ${said}; ${titleOf(before, hadOwn)} is this kehikko’s own. Type ${command} own to make this one its own instead.`, project, place);
    }
    const written = port.assign(project, place, id, { own: asked.own });
    if (!written.ok)
        return `${SAID} The record could not be written (${written.error}), so nothing was assigned.`;
    port.told(project, { key, session: id });
    const done = !hadOwn
        ? `${SAID} Assigned to ${said}. It’s now this kehikko’s own (it had none).`
        : hadOwn === id
            ? `${SAID} Assigned to ${said}. It is this kehikko’s own.`
            : asked.own
                ? `${SAID} Assigned to ${said}, as this kehikko’s own: it replaced ${titleOf(before, hadOwn)}.`
                : `${SAID} Assigned to ${said}. ${titleOf(before, hadOwn)} stays this kehikko’s own conversation; type ${command} own to make this one its own instead.`;
    return keyed(done, project, place);
}
/** Undefined means the list was unavailable. A known list without this session is a refusal. */
export async function runningFolder(id, found, needs) {
    if (!found.file || !(await needs.program.supports(found.file)).lists)
        return undefined;
    const running = await needs.program.active(found.file, needs.env);
    if (!running.known)
        return undefined;
    const folder = running.active.find((one) => one.session === id)?.cwd;
    return folder ? { folder, via: 'running' } : null;
}
export async function recordedFolder(id, needs, folderOfRecord) {
    const running = await runningFolder(id, needs.program.find(needs.env), needs);
    if (running !== undefined)
        return running;
    const folder = await folderOfRecord(id, needs.env);
    if (!folder || needs.knownProjects().filter((project) => project === folder).length !== 1)
        return null;
    return { folder, via: 'record' };
}
/** Bind the command to the calling module's own record and place key. */
export function moduleHere(id, say, needs, port) {
    const { record } = port;
    return answerHere(id, say, {
        words: port.words, where: port.where, placeOf: port.placeOf, placeKey: port.placeKey, placeSpace: port.placeSpace,
        isId: (one) => needs.program.isId(one),
        hostHas: (folder) => needs.hostHas(folder),
        showingIn: (project) => needs.showingIn(project),
        told: (project, assigned) => needs.told(project, assigned),
        projectRoot: record.projectRoot, readPlaces: record.readPlaces,
        homeOf: record.homeOf, ownOf: record.ownOf, isDetached: record.isDetached,
        assign: (project, place, one, options) => record.assign(project, place, one, options),
        disconnect: (project, one) => record.disconnect(project, one),
        issueKey: async (project, one, kehikko) => {
            const token = record.tokenFor(project, one, port.freshToken);
            if (!token)
                return null;
            const issued = await issuePlaceToken({ module: port.module, token, project, projectId: await port.projectIdAt(project), kehikko });
            if (issued)
                port.rememberPlaced(token, project);
            return issued ? token : null;
        },
    });
}
/** Standard wording for programs that can list running conversations. */
export function hereWords(command, program, article, container = program) {
    return {
        command,
        aConversation: `${article} ${program} conversation`,
        aContainer: `${article} ${container} container`,
        notFound: `${program} does not list this conversation as running, and no Kehikot project has its record`,
    };
}
