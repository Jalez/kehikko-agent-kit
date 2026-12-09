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
/** Which kehikko: by its stable key, or, only when a host sent no key, by its row number. Beside a key; never filed under. */
export type Kehikko = {
    key: string;
} | {
    id: number;
};
export interface Place {
    /** The top-level space's id (the older "epic"), or null at the root. Said to a host that reads epics. */
    epic: string | null;
    /** The parts picked in the epic, or the depth-2 space the place is in (the older "parts"). Said to a host that reads parts. */
    parts: string[];
    /** The kehikko it is on, when there is one: kept beside the key, never part of it. */
    kehikko: Kehikko | null;
    /**
     * The space, root first (`[]` is the root): by ids, or by steps with what a person calls each. What the
     * place is filed under, by its ids; from `epic` and `parts` when absent.
     */
    space?: readonly (string | SpaceStep)[];
}
/** One step of a space's path: an id, and what a person calls it when the host said. */
export interface SpaceStep {
    id: string;
    name?: string;
}
/** A space id, an epic's slug or a part id (`EPIC_SLUG`, `SPACE_ID`, `PART_ID`): lowercase letters, digits and dashes. */
export declare const SPACE_ID: RegExp;
/** How deep a space path may be (`LIMITS.SPACE_DEPTH`). */
export declare const SPACE_DEPTH = 32;
/** A kehikko's key, as the protocol spells it (`KEHIKKO_KEY`). */
export declare const KEHIKKO_KEY: RegExp;
/** Is this a kehikko's key? What arrives from a host or over the wire is checked with it. */
export declare const isKehikkoKey: (key: unknown) => key is string;
/** The kehikko a host named, as a place holds it: by `key` when there is one, by `id` when there is not, null for none. */
export declare function kehikkoOf(said: {
    id?: number;
    key?: string;
} | null | undefined): Kehikko | null;
/** The parts as a set: no duplicates, sorted, so picking order never matters. */
export declare function sortedParts(parts: readonly string[]): string[];
/**
 * The space a place stands for, by ids: its `space` when it says one (`[]`, the root, included), else
 * its epic and its one part (one picked part is standing in that part; several are picked within the
 * epic), else the root. The protocol's `placeSpaceIds` but for an empty `space`, which the protocol reads
 * as unsaid and this as the root a page said; written out because this file imports nothing.
 */
export declare function spaceOf(place: {
    epic?: string | null;
    parts?: readonly string[];
    space?: readonly (string | SpaceStep)[] | null;
} | null | undefined): string[];
/** The epic and parts a host that reads epics is told for a space (the protocol's `epicPartsOf`, without picks). */
export declare function epicPartsOf(space: readonly string[]): {
    epic: string | null;
    parts: string[];
};
/**
 * A conversation's place as a module answers a host for its token (`/api/kehikot/place`, protocol 2.4.0): the
 * conversation, the epic and parts a host that reads them is told, the kehikko's key, and the WHOLE space path by
 * ids (protocol 2.89.0, `[]` for Root) — at every depth, so a conversation below depth 2 is never placed at its
 * depth-2 ancestor. The one spelling every agent module answers with (Jalez/kehikko#566).
 */
export interface PlaceAnswer {
    conversation: string;
    epic: string | null;
    parts: string[];
    kehikko: string | null;
    space: string[];
}
export declare function placeAnswer(conversation: string, place: Place): PlaceAnswer;
/**
 * Whether a place at Root says its path, `space: []`, to a host. Not yet: before protocol 2.150.1 a
 * conversation place's `space` needs at least one id, so a host on an older protocol refuses `[]`, and Root's
 * epic, null, already says it. Flip this once hosts read 2.150.1; nothing else changes.
 */
export declare const ROOT_SPACE_SAID = false;
/**
 * A place as the protocol says one to a host (`ConversationPlace`, protocol 2.88.0): what adoption answers in
 * `conversations.find` and `conversations.bring`, and what a host sends to `bring` and `start`. The epic and parts
 * a host that reads them is told, the kehikko by its key, and the WHOLE space path by ids (protocol 2.89.0).
 */
export interface ConversationPlaceSaid {
    epic: string | null;
    parts: string[];
    kehikko: string | null;
    space?: string[];
}
/**
 * A module's place as the protocol says one: its whole space path at every depth, never cut to its depth-2
 * ancestor (`spaceOf`: from `space`, else epic and parts). Root's path is said only when `ROOT_SPACE_SAID`. A
 * kehikko known only by an older host's row number has no key to say: it is said as none. The one spelling
 * every agent module answers adoption with.
 */
export declare function conversationPlace(place: Pick<Place, 'epic' | 'parts' | 'kehikko' | 'space'>): ConversationPlaceSaid;
/**
 * A place the protocol says (`ConversationPlace`) as a module files it: the kehikko by its key, the parts as a
 * set, and the WHOLE space path as steps (`spaceOf`: its `space`, else its epic and parts), so a place below
 * depth 2 is filed in its own space. Null, no place asked for, is Root (the project itself): what `start` files a
 * conversation under when a host names none.
 */
export declare function placeOfConversation(place: {
    epic: string | null;
    parts?: readonly string[];
    kehikko?: string | null;
    space?: readonly string[];
} | null): Place & {
    space: SpaceStep[];
};
/** Whether two places are the same space: what a conversation is filed under, the kehikko aside (`sameSpacePlace`). */
export declare function samePlace(a: Parameters<typeof spaceOf>[0], b: Parameters<typeof spaceOf>[0]): boolean;
/** A place spelled as releases before 2.133.0 filed it, its kehikko included. Read, and said to a host; never filed under. */
export declare function olderKey(place: Place): string;
/** An older key read back, or null for anything `olderKey` did not write. Strict: it must round-trip. */
export declare function readOlderKey(key: string): (Omit<Place, 'space'> & {
    space: SpaceStep[];
}) | null;
/** The key functions for one module: what every agent module files its places with. */
export interface PlaceKeys {
    /** The one spelling of a place: its space's instance key. Stable: written in people's files. */
    placeKey(place: {
        epic?: string | null;
        parts?: readonly string[];
        space?: Place['space'] | null;
        kehikko?: Kehikko | null;
    }): string;
    /** The key a space's ids are filed under. */
    spaceKey(space: readonly string[]): string;
    /**
     * A key read back into a place, its space as steps with no names, or null for anything this module
     * never wrote. An instance key of this module, or any older spelling (which keeps the kehikko it
     * named, beside the space).
     */
    readPlaceKey(key: string): (Omit<Place, 'space'> & {
        space: SpaceStep[];
    }) | null;
    /** The key a place is filed under now, for any key this module ever wrote; null for anything else. */
    spaceKeyOf(key: string): string | null;
}
export declare function placeKeys(module: string): PlaceKeys;
/** A space off the wire, or undefined: a short list of `{ id, name? }`, bounded. */
export declare function readSpace(raw: unknown): SpaceStep[] | undefined;
/** Space ids off the wire, or undefined: a bounded list of ids (`[]` is the root). */
export declare function readSpaceIds(raw: unknown): string[] | undefined;
/**
 * The space a host's context stands in, by ids: the root (`[]`) at the `project` scope — the project
 * itself is the root space — else the instance's when the host said one (protocol 2.133.0), else
 * `context.space`'s path, else from the epic and the picked parts (a host before spaces). Never the
 * kehikko.
 */
export declare function contextSpace(context: {
    scope?: string | null;
    instance?: {
        space?: readonly string[];
    } | null;
    space?: {
        path: readonly {
            id: string;
        }[];
    } | null;
    epic?: string | null;
    parts?: readonly {
        id: string;
        picked?: boolean;
    }[] | readonly string[];
}): string[];
