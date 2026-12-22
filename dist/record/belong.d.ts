import { type Starting } from './attachment.js';
export { ambiguousHome, assertAvailable, attachedIds, AttachmentConflict, SessionStarts } from './attachment.js';
import { type PlaceKeys, type Place } from '../page/place.js';
import type { NamedPlace } from '../run/place.js';
/**
 * Where a conversation belongs, written into a module's place record: the same in every agent module, moved here
 * from each module's `record.ts`. A conversation STARTED at a place (`born`), a person's say that it belongs to one
 * (`assign`), and the place's list it is in (`listAt`).
 *
 * Pure: each mutates the record a module is changing (its `change`, which reads and writes the file). What differs
 * is passed in by the module (`belonging`): its place keys, and how it brings a session's entry up to date
 * (`describe`), which keeps the fields its own record holds.
 */
/** A place's entry, as far as this needs it: the names beside the key, the conversations it lists, its last open and own. */
export interface BelongEntry {
    epic: string | null;
    parts: string[];
    /**
     * The kehikko, as a person reads it. With a `key`, that is what the place is
     * filed under and `id` is only the row number a host last called it by.
     * Without one, the place is filed under `id` (an older host).
     */
    kehikko: {
        key?: string;
        id?: number;
        name: string;
    } | null;
    sessions: string[];
    /** The session last open at this place. One of `sessions`, or absent. */
    current?: string;
    /** The conversation that is this place's OWN: the one its frame names as its own and goes back to. One of `sessions`, or absent. */
    own?: string;
}
/** A session's entry, as far as this writes it. */
export interface BelongSession {
    /** The place this conversation BELONGS to (a place key). Absent: not yet assigned. */
    home?: string;
    cleared?: string;
    /** The token its sessions carry on every Kehikot door (`PLACE_TOKEN`). */
    token?: string;
    /** A person's say that it is not a Kehikot conversation. Taken back by `assign`. */
    ignored?: unknown;
    /** When a person last took it off the place it belonged to. Cleared by `assign`. */
    detached?: string;
    /** The step of a plan it was started for. Written once, when it is born. */
    step?: {
        module: string;
        epic: string;
        id: string;
    };
    /** It only reads. Never taken away. */
    prepare?: true;
    /** Kehikot started it for a space. Written once, when the task starts. */
    task?: true;
    /** The title the host started it with. Written once, when it is born. */
    title?: string;
    /** The folder it was started in, by its real path. Written once, when it is born. */
    folder?: string;
}
export interface BelongRecord {
    starting?: Starting;
    places: Record<string, BelongEntry>;
    sessions: Record<string, BelongSession>;
}
/** What a session is born with, beside its label and last activity. */
export interface BornAbout {
    handle?: string;
    label?: string;
    lastActive?: number;
    step?: {
        module: string;
        epic: string;
        id: string;
    };
    prepare?: boolean;
    task?: boolean;
    title?: string;
    folder?: string | null;
    /**
     * Started with no place of its own (a task conversation the host gave no place, Jalez/kehikko#827): it is listed at
     * the place it was opened at, so it can be found and opened there, but nothing says it belongs there — no `home` is
     * written, and it is not made the place's `own`. Absent: as before.
     */
    placeless?: boolean;
}
/** A person's say that a conversation belongs to a place. */
export interface AssignOptions {
    /** Also make it the place's own conversation. */
    own?: boolean;
    /** Full set shown in the replacement confirmation. */
    replace?: readonly string[];
    label?: string;
    lastActive?: number;
    /** The place it is re-filed from, which lets it go (`letGoOf`). */
    leaving?: string | null;
}
/** What is the module's: its place keys, and how it brings a session's entry up to date. */
export interface Belonging<R extends BelongRecord> {
    placeKey: PlaceKeys['placeKey'];
    /**
     * The module's own: the session's entry made, or brought up to date with what is said, every field it held kept.
     * After it, `record.sessions[id]` is there.
     */
    describe: (record: R, id: string, about: {
        label?: string;
        lastActive?: number;
    }, now: number) => void;
}
/** The kehikko as it is written beside a key: tagged the way the place is, with the id as a note when keyed. */
export declare function beside(kehikko: Place['kehikko'], name: string, seen?: number): BelongEntry['kehikko'];
/** Whether a person disconnected this conversation and nobody has assigned it since. */
export declare function isDetached(record: BelongRecord, id: string): boolean;
export declare function belonging<R extends BelongRecord>(how: Belonging<R>): {
    listAt: (record: R, place: NamedPlace, id: string) => void;
    born: (record: R, place: NamedPlace, id: string, token: string | null, about?: BornAbout, now?: number) => void;
    assign: (record: R, place: NamedPlace, id: string, options?: AssignOptions, now?: number) => void;
};
