import { releaseStart, assertAvailable, replaceAttached, AttachmentConflict } from './attachment.js';
export { ambiguousHome, assertAvailable, attachedIds, AttachmentConflict, SessionStarts } from './attachment.js';
import { PLACE_TOKEN } from 'kehikot-module-protocol';
import { sortedParts } from '../page/place.js';
import { folderOf } from '../serve/folder.js';
import { letGoOf } from './places.js';
import { isRun } from './runs.js';
/** The kehikko as it is written beside a key: tagged the way the place is, with the id as a note when keyed. */
export function beside(kehikko, name, seen) {
    if (kehikko === null)
        return null;
    if ('id' in kehikko)
        return { id: kehikko.id, name };
    return typeof seen === 'number' && Number.isSafeInteger(seen) ? { key: kehikko.key, id: seen, name } : { key: kehikko.key, name };
}
/** Whether a person disconnected this conversation and nobody has assigned it since. */
export function isDetached(record, id) {
    return Boolean(Object.hasOwn(record.sessions, id) && record.sessions[id].detached && !record.sessions[id].home);
}
export function belonging(how) {
    /**
     * The place's entry with `id` in its list, made when there is none, and `id` its last open (`current`) — unless it
     * is a run Kehikot started for the space (`record/runs`), which is listed and never the last open.
     */
    function listAt(record, place, id) {
        if (isDetached(record, id))
            return;
        assertAvailable(record, how.placeKey(place), id);
        list(record, place, id);
    }
    function list(record, place, id) {
        const places = record.places;
        const key = how.placeKey(place);
        const was = Object.hasOwn(places, key) ? places[key] : undefined;
        places[key] = {
            epic: place.epic,
            parts: sortedParts(place.parts),
            kehikko: beside(place.kehikko, place.kehikkoName ?? was?.kehikko?.name ?? '', place.kehikkoId ?? was?.kehikko?.id),
            sessions: was?.sessions.includes(id) ? was.sessions : [...(was?.sessions ?? []), id],
            ...(isRun(record, id) ? (was?.current ? { current: was.current } : {}) : { current: id }),
            ...(was?.own ? { own: was.own } : {}),
        };
    }
    /**
     * A conversation STARTED at a place: it belongs there from the first moment,
     * it is the place's own when the place had none, and it keeps its token.
     * `placeless`: listed there, and nothing more. A run Kehikot started for the
     * space (`task`) belongs there and is listed, and is never the place's own
     * (`record/runs`).
     */
    function born(record, place, id, token, about = {}, now = Date.now()) {
        if (!about.placeless && !isDetached(record, id)) {
            const key = how.placeKey(place);
            const pending = record.starting?.[key];
            if (pending && (pending.handle === about.handle || (token && pending.token === token)))
                releaseStart(record, key, pending.handle);
            assertAvailable(record, key, id);
        }
        how.describe(record, id, about, now);
        const entry = record.sessions[id];
        if (token && PLACE_TOKEN.test(token))
            entry.token = token;
        if (about.step)
            entry.step = { module: about.step.module, epic: about.step.epic, id: about.step.id };
        if (about.prepare)
            entry.prepare = true;
        if (about.task)
            entry.task = true;
        if (about.title)
            entry.title = about.title;
        const folder = folderOf({ folder: about.folder }).folder;
        if (folder)
            entry.folder = folder;
        /* A disconnected one opened again at a place is not started there: it stays disconnected. */
        if (isDetached(record, id))
            return;
        list(record, place, id);
        if (about.placeless)
            return;
        const key = how.placeKey(place);
        if (!entry.home)
            entry.home = key;
        if (!entry.task && !record.places[key].own)
            record.places[key].own = id;
    }
    /**
     * A person's say: this conversation belongs to this place — by assigning one
     * that belonged nowhere, or by "Make this the kehikko's own". `own: true`
     * also makes it the place's own conversation. Written as asked; the place it
     * belonged to before keeps it in its list.
     */
    function assign(record, place, id, options = {}, now = Date.now()) {
        const key = how.placeKey(place);
        if (options.replace !== undefined) {
            if (!options.own || !Array.isArray(options.replace))
                throw new AttachmentConflict();
            replaceAttached(record, key, id, options.replace, now);
        }
        else
            assertAvailable(record, key, id);
        list(record, place, id);
        how.describe(record, id, { label: options.label, lastActive: options.lastActive }, now);
        record.sessions[id].home = key;
        /* Re-filed from another place (`bring` with a `from`, Jalez/kehikko#817): that place lets it go. */
        if (options.leaving && options.leaving !== key)
            letGoOf(record, id, options.leaving);
        /* Assigning one that was said to be no Kehikot conversation is the person changing their mind. */
        delete record.sessions[id].ignored;
        delete record.sessions[id].detached;
        /* A person making a run the place's own keeps it there: it is no longer a run that leaves by itself (`record/runs`). */
        if (options.own && record.sessions[id].task) {
            ;
            record.sessions[id].kept = true;
            delete record.sessions[id].cleared;
        }
        if (options.own || !record.places[key].own)
            record.places[key].own = id;
    }
    return { listAt, born, assign };
}
