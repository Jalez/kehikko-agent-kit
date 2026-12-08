/**
 * The record as read, with every older entry found under its space. `make` builds the space's entry
 * from the most recent older entry (`lead`) and the joined conversation list, so a module keeps the
 * names beside the key it writes. Entries already under a key of this module are left as they are.
 */
export function foldPlaces(read, keys, make) {
    const filed = { ...(read.filed ?? {}) };
    const places = {};
    const groups = new Map();
    for (const [key, entry] of Object.entries(read.places)) {
        const space = keys.spaceKeyOf(key);
        if (space === null)
            continue;
        if (space === key) {
            places[key] = entry;
            continue;
        }
        filed[key] = entry;
        groups.set(space, [...(groups.get(space) ?? []), entry]);
    }
    if (!groups.size)
        return { ...read, places };
    const lastOf = (entry) => entry.sessions.map((id) => read.sessions[id]?.lastActive ?? read.sessions[id]?.added ?? '').sort().at(-1) ?? '';
    for (const [space, entries] of groups) {
        if (Object.hasOwn(places, space))
            continue;
        const newest = [...entries].sort((a, b) => lastOf(b).localeCompare(lastOf(a)));
        places[space] = make(newest[0], [...new Set(newest.flatMap((entry) => entry.sessions))], space);
    }
    const sessions = {};
    for (const [id, session] of Object.entries(read.sessions)) {
        const home = session.home ? keys.spaceKeyOf(session.home) : null;
        sessions[id] = home && home !== session.home ? { ...session, home } : session;
    }
    return { places, sessions, filed };
}
/** What is written: the older entries back among the places, as the file had them, then the space's entries. */
export function writtenPlaces(record) {
    const { filed, ...rest } = record;
    return filed && Object.keys(filed).length ? { ...rest, places: { ...filed, ...rest.places } } : rest;
}
