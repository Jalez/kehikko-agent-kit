import { PROJECT_ID } from 'kehikot-module-protocol';
import { sameTicket } from 'kehikot-module-protocol/serve';
import { CLOSED_ORPHANED } from '../serve/top.js';
import { size, readPlace } from './place.js';
export const CLOSED = {
    ended: 4000,
    rested: 4001,
    installed: 4010,
    notInstalled: 4011,
    refused: 4403,
    missing: 4404,
    silent: 4408,
    elsewhere: 4409,
    orphaned: CLOSED_ORPHANED,
    moved: 4002,
    failed: 4500,
};
export function opening(raw, ticket, program, watch = false) {
    if (typeof raw !== 'string')
        return 'The first frame must be text.';
    let parsed;
    try {
        parsed = JSON.parse(raw);
    }
    catch {
        return 'The first frame must be JSON naming a ticket.';
    }
    if (typeof parsed !== 'object' || parsed === null)
        return 'The first frame must be a JSON object.';
    const held = parsed;
    if (typeof held.ticket !== 'string' || !sameTicket(held.ticket, ticket)) {
        return 'That did not carry this module’s ticket. Only the page this module serves has it.';
    }
    const cols = size(held.cols, 20, 500, 80);
    const rows = size(held.rows, 5, 200, 24);
    if (held.exact === true && (held.install === true || held.watch !== undefined))
        return 'An exact opening requires a session.';
    if (held.install === true)
        return { what: 'install', cols, rows };
    /* A server-issued handle for one running terminal in the `agent.tasks` view. */
    if (watch && held.watch !== undefined) {
        if (typeof held.watch !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(held.watch))
            return 'That is not a terminal watch handle.';
        return { what: 'watch', handle: held.watch, ...(held.w === false ? { unwatched: true } : {}), cols, rows };
    }
    if (typeof held.projectPath !== 'string' || !held.projectPath)
        return 'A session belongs to a project, and no project was named.';
    const place = readPlace(held.place);
    if (!place)
        return 'That did not say which place the session is for.';
    const session = held.session ?? null;
    if (session !== null && (typeof session !== 'string' || !program.isId(session)))
        return 'That is not a session id.';
    if (held.exact === true && (session === null || held.copy === true))
        return 'An exact opening requires a session and cannot open a copy.';
    const projectId = typeof held.projectId === 'string' && PROJECT_ID.test(held.projectId) ? held.projectId : null;
    return {
        what: 'session',
        projectPath: held.projectPath,
        ...(projectId ? { projectId } : {}),
        place,
        session,
        ...(held.exact === true ? { exact: true } : {}),
        ...(held.copy === true && session !== null ? { copy: true } : {}),
        ...(held.w === false ? { unwatched: true } : {}),
        cols,
        rows,
    };
}
/** One token cache per module. Refreshing a token also moves it to the back. */
export function placementCache() {
    const placedKeys = new Map();
    function rememberPlaced(token, projectPath) {
        placedKeys.delete(token);
        placedKeys.set(token, projectPath);
        while (placedKeys.size > 500)
            placedKeys.delete(placedKeys.keys().next().value);
    }
    return { placedKeys, rememberPlaced };
}
export function onlyEntry(places, id, homeOf, attachedIds) {
    const key = homeOf(places, id);
    if (!key)
        return null;
    const ids = attachedIds(places, key);
    return ids.length === 1 && ids[0] === id ? places.places[key] : null;
}
export function uncheckedLine(name, why, method = 'lsof') {
    const said = why === 'too-old'
        ? `This ${name} cannot say whether a conversation is already open somewhere else, so this one was resumed without checking. Update ${name} to have that checked.`
        : `Which process holds this conversation could not be asked (${method}), so it was resumed without checking whether it is open somewhere else.`;
    return `\x1b[2m${said}\x1b[0m\r\n`;
}
export function singlePlace(home, attached) {
    return (places, id) => onlyEntry(places, id, home, attached);
}
/** Give each activity reader its own bounded placement history. */
export function placedActivity(activity, port) {
    const cache = placementCache();
    return { ...cache, ...activity({ ...port, placedKeys: cache.placedKeys }) };
}
