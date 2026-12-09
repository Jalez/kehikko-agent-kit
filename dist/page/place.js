/**
 * A place: where a person is standing when they open an agent module, and what its conversations are
 * filed under in the module's record (`<project>/.kehikot/<module>/places.json`).
 *
 * ## A place is its space's instance (protocol 2.133.0)
 *
 * A module's instance is (project, space, module): the same at every depth of the space tree, the root
 * space (the project itself) included. A kehikko is only how a space is arranged, so swapping a space's
 * kehikko finds the same conversations; picked children do not make another instance, the space they
 * were picked in does. So a place is FILED under the protocol's instance key and nothing else:
 *
 *     :kehikot.example                   the root space
 *     billing:kehikot.example            a top-level space
 *     billing/sign-in/errors:kehikot.example   any depth below it
 *
 * The project is not in the key: the record holding the keys is kept inside the project, so a key read
 * out of it is already about that folder.
 *
 * ## Keys written before
 *
 * Releases before this one filed a place under its epic, the SET of parts picked in it and the
 * kehikko: `epic=thesis;parts=methods+results;kehikko=key:4072c9e5`, `…;kehikko=3` (a host's row
 * number, from a host that sent no key) and `…;kehikko=-` (the space alone, the interim spelling of a
 * kehikko swap). Every one of those is still READ, as the space it maps to (`placeSpaceIds` in the
 * protocol: one part is that child, several parts are picked within the epic, no epic is the root). They
 * are never written again; `record/places` finds their entries lazily and leaves them in the file.
 *
 * ## The names beside a key
 *
 * A key holds ids only. What a person calls a space or a kehikko, and which kehikko a place was last
 * on, is kept BESIDE the key so the file can be read by a person and an agent can be told it. Never
 * compared.
 *
 * Shared by the page and the server, so it imports nothing; a test holds the spellings written out
 * here equal to the protocol's (`instanceKey`, `INSTANCE_KEY`, `placeSpaceIds`, `KEHIKKO_KEY`).
 */
const NONE = '-';
/** A space id, an epic's slug or a part id (`EPIC_SLUG`, `SPACE_ID`, `PART_ID`): lowercase letters, digits and dashes. */
export const SPACE_ID = /^[a-z0-9-]{1,80}$/;
/** How deep a space path may be (`LIMITS.SPACE_DEPTH`). */
export const SPACE_DEPTH = 32;
/** A module id (`MODULE_ID`). */
const MODULE = /^[a-z0-9][a-z0-9.-]{1,62}[a-z0-9]$/;
const KEYED = 'key:';
/** A kehikko's key, as the protocol spells it (`KEHIKKO_KEY`). */
export const KEHIKKO_KEY = /^[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$/;
/** Is this a kehikko's key? What arrives from a host or over the wire is checked with it. */
export const isKehikkoKey = (key) => typeof key === 'string' && KEHIKKO_KEY.test(key);
/** The kehikko a host named, as a place holds it: by `key` when there is one, by `id` when there is not, null for none. */
export function kehikkoOf(said) {
    if (!said)
        return null;
    if (isKehikkoKey(said.key))
        return { key: said.key };
    return typeof said.id === 'number' && Number.isSafeInteger(said.id) ? { id: said.id } : null;
}
/** The parts as a set: no duplicates, sorted, so picking order never matters. */
export function sortedParts(parts) {
    return [...new Set(parts)].sort();
}
/**
 * The space a place stands for, by ids: its `space` when it says one (`[]`, the root, included), else
 * its epic and its one part (one picked part is standing in that part; several are picked within the
 * epic), else the root. The protocol's `placeSpaceIds` but for an empty `space`, which the protocol reads
 * as unsaid and this as the root a page said; written out because this file imports nothing.
 */
export function spaceOf(place) {
    if (!place)
        return [];
    /* A space that is said is the place, the root (`[]`) included; only a place that says none is read off its epic and parts. */
    if (place.space)
        return place.space.map((step) => (typeof step === 'string' ? step : step.id));
    if (!place.epic)
        return [];
    const parts = place.parts ?? [];
    return parts.length === 1 ? [place.epic, parts[0]] : [place.epic];
}
/** The epic and parts a host that reads epics is told for a space (the protocol's `epicPartsOf`, without picks). */
export function epicPartsOf(space) {
    const epic = space[0] ?? null;
    return { epic, parts: space.length > 1 ? [space[1]] : [] };
}
export function placeAnswer(conversation, place) {
    const kehikko = place.kehikko && 'key' in place.kehikko ? place.kehikko.key : null;
    return { conversation, epic: place.epic, parts: [...place.parts], kehikko, space: spaceOf(place) };
}
/**
 * Whether a place at Root says its path, `space: []`, to a host. Not yet: before protocol 2.147.1 a
 * conversation place's `space` needs at least one id, so a host on an older protocol refuses `[]`, and Root's
 * epic, null, already says it. Flip this once hosts read 2.147.1; nothing else changes.
 */
export const ROOT_SPACE_SAID = false;
/**
 * A module's place as the protocol says one: its whole space path at every depth, never cut to its depth-2
 * ancestor (`spaceOf`: from `space`, else epic and parts). Root's path is said only when `ROOT_SPACE_SAID`. A
 * kehikko known only by an older host's row number has no key to say: it is said as none. The one spelling
 * every agent module answers adoption with.
 */
export function conversationPlace(place) {
    const space = spaceOf(place);
    const kehikko = place.kehikko && 'key' in place.kehikko ? place.kehikko.key : null;
    return { epic: place.epic, parts: [...place.parts], kehikko, ...(space.length || ROOT_SPACE_SAID ? { space } : {}) };
}
/**
 * A place the protocol says (`ConversationPlace`) as a module files it: the kehikko by its key, the parts as a
 * set, and the WHOLE space path as steps (`spaceOf`: its `space`, else its epic and parts), so a place below
 * depth 2 is filed in its own space. Null, no place asked for, is Root (the project itself): what `start` files a
 * conversation under when a host names none.
 */
export function placeOfConversation(place) {
    if (!place)
        return { epic: null, parts: [], kehikko: null, space: [] };
    return { epic: place.epic, parts: sortedParts(place.parts ?? []), kehikko: place.kehikko ? { key: place.kehikko } : null, space: steps(spaceOf(place)) };
}
/** Whether two places are the same space: what a conversation is filed under, the kehikko aside (`sameSpacePlace`). */
export function samePlace(a, b) {
    if (!a || !b)
        return !a && !b;
    return spaceOf(a).join('/') === spaceOf(b).join('/');
}
/** A place spelled as releases before 2.133.0 filed it, its kehikko included. Read, and said to a host; never filed under. */
export function olderKey(place) {
    const parts = sortedParts(place.parts);
    const kehikko = place.kehikko === null ? NONE : 'key' in place.kehikko ? `${KEYED}${place.kehikko.key}` : String(place.kehikko.id);
    return [`epic=${place.epic ?? NONE}`, `parts=${parts.length ? parts.join('+') : NONE}`, `kehikko=${kehikko}`].join(';');
}
/** An older key read back, or null for anything `olderKey` did not write. Strict: it must round-trip. */
export function readOlderKey(key) {
    const found = /^epic=([^;]+);parts=([^;]+);kehikko=([^;]+)$/.exec(key);
    if (!found)
        return null;
    const [, epic = '', parts = '', kehikko = ''] = found;
    if (epic !== NONE && !SPACE_ID.test(epic))
        return null;
    const ids = parts === NONE ? [] : parts.split('+');
    if (ids.some((id) => !SPACE_ID.test(id)))
        return null;
    let which = null;
    if (kehikko.startsWith(KEYED)) {
        const at = kehikko.slice(KEYED.length);
        if (!KEHIKKO_KEY.test(at))
            return null;
        which = { key: at };
    }
    else if (kehikko !== NONE) {
        /* Bare digits are a row number, whatever else they could be read as. */
        if (!/^-?\d{1,15}$/.test(kehikko))
            return null;
        which = { id: Number(kehikko) };
    }
    const place = { epic: epic === NONE ? null : epic, parts: ids, kehikko: which };
    return olderKey(place) === key ? { ...place, space: steps(spaceOf(place)) } : null;
}
/** A space's ids as steps, with no names: what a key read back says. */
const steps = (ids) => ids.map((id) => ({ id }));
/** The protocol's instance key: the space's ids joined by `/`, a colon, the module. */
function instanceKey(space, module) {
    return `${space.join('/')}:${module}`;
}
/** An instance key read back into its space and module, or null when it is not one's spelling. */
function readInstanceKey(key) {
    const at = key.lastIndexOf(':');
    if (at < 0)
        return null;
    const path = key.slice(0, at);
    const module = key.slice(at + 1);
    if (!MODULE.test(module))
        return null;
    const space = path === '' ? [] : path.split('/');
    if (space.length > SPACE_DEPTH || space.some((id) => !SPACE_ID.test(id)))
        return null;
    return { space, module };
}
/** A place filed under an instance key: the space, and the epic and parts a host that reads them is told. */
function placeOfSpace(space) {
    return { ...epicPartsOf(space), kehikko: null, space: steps(space) };
}
export function placeKeys(module) {
    if (!MODULE.test(module))
        throw new Error(`${module} is not a module id`);
    const spaceKey = (space) => instanceKey(space, module);
    const readPlaceKey = (key) => {
        if (typeof key !== 'string' || key.length > SPACE_DEPTH * 81 + 64)
            return null;
        const read = readInstanceKey(key);
        if (read)
            return read.module === module ? placeOfSpace(read.space) : null;
        return readOlderKey(key);
    };
    return {
        placeKey: (place) => spaceKey(spaceOf(place)),
        spaceKey,
        readPlaceKey,
        spaceKeyOf: (key) => {
            const place = readPlaceKey(key);
            return place ? spaceKey(spaceOf(place)) : null;
        },
    };
}
/** A space off the wire, or undefined: a short list of `{ id, name? }`, bounded. */
export function readSpace(raw) {
    if (!Array.isArray(raw) || raw.length === 0 || raw.length > SPACE_DEPTH)
        return undefined;
    const steps = [];
    for (const one of raw) {
        if (typeof one !== 'object' || one === null || Array.isArray(one))
            return undefined;
        const { id, name } = one;
        if (typeof id !== 'string' || !SPACE_ID.test(id))
            return undefined;
        steps.push({ id, ...(typeof name === 'string' && name.trim() ? { name: name.slice(0, 120) } : {}) });
    }
    return steps;
}
/** Space ids off the wire, or undefined: a bounded list of ids (`[]` is the root). */
export function readSpaceIds(raw) {
    if (!Array.isArray(raw) || raw.length > SPACE_DEPTH)
        return undefined;
    return raw.every((one) => typeof one === 'string' && SPACE_ID.test(one)) ? [...raw] : undefined;
}
/**
 * The space a host's context stands in, by ids: the root (`[]`) at the `project` scope — the project
 * itself is the root space — else the instance's when the host said one (protocol 2.133.0), else
 * `context.space`'s path, else from the epic and the picked parts (a host before spaces). Never the
 * kehikko.
 */
export function contextSpace(context) {
    if (context.scope === 'project')
        return [];
    const instance = readSpaceIds(context.instance?.space);
    if (instance)
        return instance;
    if (context.space)
        return context.space.path.map((step) => step.id);
    const parts = (context.parts ?? []).flatMap((one) => (typeof one === 'string' ? [one] : one.picked === false ? [] : [one.id]));
    return spaceOf({ epic: context.epic ?? null, parts });
}
