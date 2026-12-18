import { activityPlace } from './needs-you.js';
/** The item's id for a place: never a session id, so a host's Go to it opens the place, not one conversation. */
export const extrasItemId = (key) => `others-here:${key}`;
/** How long ago, in a few words. */
export function agoWords(at, now) {
    const minutes = Math.max(0, Math.round((now - at) / 60_000));
    if (minutes < 1)
        return 'just now';
    if (minutes < 60)
        return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 48)
        return `${hours} h ago`;
    return `${Math.round(hours / 24)} days ago`;
}
const DETAIL = 200;
const LABEL = 120;
const clip = (text, most) => (text.length <= most ? text : `${text.slice(0, most - 1).trimEnd()}…`);
/** One extra in words: “title” · working · 2 h ago. */
export function extraWords(one, now) {
    const doing = one.doing === 'working' ? 'working' : one.doing === 'needs-you' ? 'waiting for you' : 'idle';
    const when = one.lastActive ? ` · ${agoWords(one.lastActive, now)}` : '';
    return `“${clip(one.title || 'No prompt yet', 48)}” · ${one.run ? 'a run for this space, ' : ''}${doing}${when}`;
}
/**
 * The item, or null when there is nothing to say: no extras, or only runs still going.
 * `since` is when the oldest extra that will not leave by itself was listed here: the same extras said again are the
 * same item, never news.
 */
export function extrasItem(o) {
    if (!o.extras.some((one) => !one.run))
        return null;
    const n = o.extras.length;
    const place = activityPlace(o.place);
    return {
        id: extrasItemId(o.key),
        state: 'done',
        label: clip(`${o.name} has ${n} other conversation${n === 1 ? '' : 's'} besides its own — its page lists ${n === 1 ? 'it' : 'them'} to delete`, LABEL),
        detail: clip(o.extras.map((one) => extraWords(one, o.now)).join('; '), DETAIL),
        since: o.since,
        priority: 'low',
        ...(place ? { place } : {}),
        project: o.project,
    };
}
