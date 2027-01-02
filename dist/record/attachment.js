import { PLACE_TOKEN } from 'kehikot-module-protocol';
import { pendingDecisions, readDecisions } from '../run/decisions.js';
import { listedAt } from './reads.js';
export function ambiguousHome(record, id) {
    const entry = Object.hasOwn(record.sessions, id) ? record.sessions[id] : undefined;
    return !entry?.home && !entry?.detached && !entry?.task && listedAt(record, id).length > 1;
}
/** Pending decisions can still be reached at their verified home after a listing is removed. */
export function hasDecisionAt(record, key, id) {
    const entry = Object.hasOwn(record.sessions, id) ? record.sessions[id] : undefined;
    return Boolean(entry?.home === key && !entry.detached && !entry.ignored && pendingDecisions(readDecisions(entry)).length);
}
/** An exact view is scoped to the destination and never claims an unassigned conversation. */
export function canOpenExactAt(record, key, id) {
    const entry = Object.hasOwn(record.sessions, id) ? record.sessions[id] : undefined;
    if (entry?.detached || entry?.ignored || (entry?.task && !entry.home) || (entry?.home && entry.home !== key))
        return false;
    if (hasDecisionAt(record, key, id))
        return true;
    return !entry?.cleared && !ambiguousHome(record, id) &&
        Object.hasOwn(record.places, key) && record.places[key].sessions.includes(id);
}
/** Viewing these conversations leaves the personal attachment and placement alone. */
export function canViewBesideAttachment(record, key, id) {
    const entry = Object.hasOwn(record.sessions, id) ? record.sessions[id] : undefined;
    const listed = Object.hasOwn(record.places, key) && record.places[key].sessions.includes(id);
    if (listed && entry?.task && !entry.kept && entry.home === key && !entry.detached && !entry.cleared && !entry.ignored)
        return true;
    return !listed && hasDecisionAt(record, key, id);
}
export class AttachmentConflict extends Error {
    constructor() {
        super('The attached conversation changed or more than one is attached. Refresh and choose which conversation to keep.');
    }
}
/** Only listed conversations can own the slot. Old program ids and completed runs
 * retain historical homes. A legacy listing without a home is a candidate even
 * when another chat was viewed more recently. */
export function attachedIds(record, key) {
    if (!Object.hasOwn(record.places, key))
        return [];
    const place = record.places[key];
    const ids = [...new Set(place.sessions)].filter((id) => {
        const entry = Object.hasOwn(record.sessions, id) ? record.sessions[id] : undefined;
        if (entry?.detached || entry?.cleared || entry?.ignored)
            return false;
        return entry?.home ? entry.home === key : !entry?.task && !ambiguousHome(record, id);
    });
    // A run can share a home without competing for the personal conversation.
    // Never infer an owner from recency, a legacy listing or a promoted task.
    const owner = place.own;
    if (ids.length > 1 && owner && owner === place.current && ids.includes(owner) &&
        Object.hasOwn(record.sessions, owner) && record.sessions[owner]?.home === key &&
        !record.sessions[owner]?.task && ids.every(id => id === owner ||
        (record.sessions[id]?.task === true && !record.sessions[id]?.kept)))
        return [owner];
    return ids;
}
export function assertAvailable(record, key, id) {
    if (record.starting?.[key] || ambiguousHome(record, id) || attachedIds(record, key).some((other) => other !== id))
        throw new AttachmentConflict();
}
/** Compare the exact membership the person confirmed before changing any field.
 * The caller commits the entire edit with the new home in one record write. */
export function replaceAttached(record, key, id, expected, now) {
    const ids = attachedIds(record, key);
    if (record.starting?.[key] || expected.length !== ids.length || !ids.every((one) => expected.includes(one)))
        throw new AttachmentConflict();
    const detached = new Date(now).toISOString();
    for (const other of ids) {
        if (other === id)
            continue;
        const place = record.places[key];
        if (place) {
            place.sessions = place.sessions.filter((one) => one !== other);
            if (place.current === other)
                delete place.current;
            if (place.own === other)
                delete place.own;
        }
        const session = Object.hasOwn(record.sessions, other) ? record.sessions[other] : (record.sessions[other] = {});
        delete session.home;
        session.detached = detached;
    }
}
/** One module service owns a map. Starts reserve before the first await.
 * A fresh task must never inject its brief into an existing conversation. */
export class SessionStarts {
    pending = new Map();
    start(project, key, id, task, launch, refused) {
        const slot = JSON.stringify([project, key]);
        const current = this.pending.get(slot);
        if (current)
            return task || id !== current.id ? Promise.resolve(refused()) : current.result;
        const result = Promise.resolve().then(launch).finally(() => this.pending.delete(slot));
        this.pending.set(slot, { id, result });
        return result;
    }
}
const boot = crypto.randomUUID();
export function readStarting(raw, valid) {
    const starts = raw?.starting;
    if (!starts || typeof starts !== 'object')
        return {};
    const entries = Object.entries(starts).filter(([key, one]) => valid(key) && one?.boot === boot && typeof one.handle === 'string' && (one.token == null || PLACE_TOKEN.test(one.token)));
    return entries.length ? { starting: Object.fromEntries(entries) } : {};
}
export function reserveStart(record, key, handle, token) {
    if (record.starting?.[key] || attachedIds(record, key).length)
        throw new AttachmentConflict();
    record.starting ??= {};
    record.starting[key] = { boot, handle, token };
}
export function releaseStart(record, key, handle) {
    if (record.starting?.[key]?.handle !== handle)
        return false;
    delete record.starting[key];
    return true;
}
