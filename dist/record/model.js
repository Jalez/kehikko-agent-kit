import { readStarting } from './attachment.js';
import { readDecisions } from '../run/decisions.js';
import { KEHIKOT_DIR, PLACE_TOKEN, taskStepSchema } from 'kehikot-module-protocol';
import { folderOf } from '../serve/folder.js';
import { foldPlaces } from './places.js';
import { beside } from './belong.js';
import { restartOf } from './restart.js';
import { isKehikkoKey, placeKeys } from '../page/place.js';
export { PLACE_TOKEN };
export const FILE = 'places';
export const NO_PROJECT = 'Nothing has said which project this is, so there is nowhere to keep anything. Open a project in the host, '
    + 'or send projectPath.';
/** Decode the version-one project file with the provider's legacy field rules. */
export function recordModel(module, options) {
    const { readPlaceKey, spaceKeyOf } = placeKeys(module);
    const WHERE = `<project>/${KEHIKOT_DIR}/${module.slice('kehikot.'.length)}/${FILE}.json`;
    const empty = () => ({ version: 1, places: {}, sessions: {} });
    /**
     * What was read, in the shape this file promises. Anything that is not that
     * shape is left out rather than trusted: the file is in somebody's project
     * and may have been edited by hand, or by a release that wrote more.
     */
    function tidy(raw) {
        const out = empty();
        if (typeof raw !== 'object' || raw === null)
            return out;
        const { places, sessions } = raw;
        readPlaceEntries(places, out);
        if (typeof sessions === 'object' && sessions !== null) {
            for (const [id, value] of Object.entries(sessions)) {
                if (!id || id.length > 128 || typeof value !== 'object' || value === null)
                    continue;
                const entry = value;
                const via = entry.seen?.via;
                const cut = cutOffOf(entry.cutOff);
                const step = stepOf(entry.step);
                const decision = entry.decision && options.legacyDecision ? options.legacyDecision(entry.decision) : entry.decision;
                out.sessions[id] = {
                    ...options.extraFields?.(entry),
                    added: typeof entry.added === 'string' ? entry.added : '',
                    ...(typeof entry.customName === 'string' && entry.customName.trim() ? { customName: entry.customName.trim().slice(0, 200) } : {}),
                    label: typeof entry.label === 'string' ? entry.label.slice(0, 200) : '',
                    lastActive: typeof entry.lastActive === 'string' ? entry.lastActive : null,
                    ...(typeof entry.home === 'string' && readPlaceKey(entry.home) ? { home: entry.home } : {}),
                    ...(typeof entry.token === 'string' && PLACE_TOKEN.test(entry.token) ? { token: entry.token } : {}),
                    ...((via === 'hook' || via === 'agents') && typeof entry.seen?.at === 'string' ? { seen: { via, at: entry.seen.at } } : {}),
                    ...(typeof entry.ignored?.at === 'string' ? { ignored: { at: entry.ignored.at } } : {}),
                    ...(typeof entry.detached === 'string' ? { detached: entry.detached } : {}),
                    ...(entry.background === true ? { background: true } : {}),
                    ...(typeof entry.working === 'string' ? { working: entry.working } : {}),
                    ...(typeof entry.looked === 'string' ? { looked: entry.looked } : {}),
                    ...restartOf(entry),
                    ...((entry.stated?.state === 'working' || entry.stated?.state === 'needs-you' || entry.stated?.state === 'finished') &&
                        typeof entry.stated.since === 'number' && Number.isSafeInteger(entry.stated.since) && entry.stated.since >= 0
                        ? { stated: { state: entry.stated.state, since: entry.stated.since } }
                        : {}),
                    ...(typeof entry.resumed?.at === 'string' ? { resumed: { at: entry.resumed.at, ...(entry.resumed.told === true ? { told: true } : {}) } } : {}),
                    ...(cut ? { cutOff: cut } : {}),
                    ...readDecisions({ ...entry, decision }),
                    ...(step ? { step } : {}),
                    ...(entry.prepare === true ? { prepare: true } : {}),
                    ...(entry.task === true ? { task: true } : {}),
                    ...(entry.kept === true ? { kept: true } : {}),
                    ...(typeof entry.cleared === 'string' ? { cleared: entry.cleared } : {}),
                    ...(!options.untitled && typeof entry.title === 'string' && entry.title ? { title: entry.title.slice(0, 200) } : {}),
                    ...folderOf(entry),
                };
            }
        }
        /* A place is its space's instance (protocol 2.133.0): older entries are found under their space, nothing rewritten (the agent kit's `foldPlaces`). */
        return { version: 1, ...readStarting(raw, readPlaceKey), ...foldPlaces(out, { spaceKeyOf }, (lead, sessions) => ({ ...lead, sessions })) };
    }
    function readPlaceEntries(places, out) {
        if (typeof places === 'object' && places !== null) {
            for (const [key, value] of Object.entries(places)) {
                const place = readPlaceKey(key);
                if (!place || typeof value !== 'object' || value === null)
                    continue;
                const entry = value;
                const seen = entry.kehikko?.id;
                const listed = Array.isArray(entry.sessions) ? [...new Set(entry.sessions.filter((one) => typeof one === 'string' && one.length > 0 && one.length <= 128))] : [];
                out.places[key] = {
                    epic: place.epic,
                    parts: place.parts,
                    /* Which kehikko is read off the KEY. Of what is beside it only the name is taken, and the id as a note. */
                    /* A space's key names no kehikko (protocol 2.133.0): the kehikko it was last on is what is beside it. */
                    kehikko: beside(place.kehikko ?? besideOf(entry.kehikko), typeof entry.kehikko?.name === 'string' ? entry.kehikko.name : '', typeof seen === 'number' ? seen : undefined),
                    sessions: listed,
                    ...(typeof entry.current === 'string' && listed.includes(entry.current) ? { current: entry.current } : {}),
                    ...(typeof entry.own === 'string' && listed.includes(entry.own) ? { own: entry.own } : {}),
                };
            }
        }
    }
    /** A cut-off mark as read back, or null for anything that is not one. At most eight tasks are kept open. */
    function cutOffOf(raw) {
        if (!raw || typeof raw.through !== 'number' || !Number.isFinite(raw.through))
            return null;
        const open = Array.isArray(raw.open)
            ? raw.open.flatMap((one) => {
                const said = one;
                if (!said || typeof said.at !== 'number' || typeof said.summary !== 'string')
                    return [];
                const kind = options.kinds.find(one => one === said.kind);
                if (!kind)
                    return [];
                return [{ at: said.at, kind, summary: said.summary.slice(0, 200), tasks: typeof said.tasks === 'number' && said.tasks > 0 ? Math.min(99, Math.trunc(said.tasks)) : 1 }];
            })
            : [];
        return { through: raw.through, open: open.slice(-8) };
    }
    return { empty, tidy, WHERE };
}
/** The kehikko written beside a space's key, as a place holds one: by key, else by row number; none when neither reads. */
export function besideOf(said) {
    if (!said)
        return null;
    if (isKehikkoKey(said.key))
        return { key: said.key };
    return typeof said.id === 'number' && Number.isSafeInteger(said.id) ? { id: said.id } : null;
}
/** A kept step as read back (`taskStepSchema`'s shape), or null for anything that is not one. */
function stepOf(raw) {
    const read = taskStepSchema.safeParse(raw);
    return read.success ? { module: read.data.module, epic: read.data.epic, id: read.data.id } : null;
}
