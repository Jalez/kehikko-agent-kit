/**
 * A module's place record read once per event and parsed once per version of its text, and the places that name
 * each conversation indexed once per version. The same in every agent module.
 *
 * Why: a module's listing asks its record about every conversation of the project (the folder each ran in, through
 * `serve/folder`'s `inFolders`), and a project with hundreds of spaces holds hundreds of conversations. A record
 * read, parsed and checked whole for each of those held the module's one thread for most of a second per listing
 * (measured at ~650 ms for ~400 conversations), and every terminal's keystrokes waited behind it.
 *
 * - `RecordReads.event`: what a read answered is answered again until the event being handled is over, and let go
 *   at once when the module changes the record (`changed`). Nothing is awaited inside an event, so nothing else can
 *   change the file under a read.
 * - `RecordReads.parsed`: the text is parsed once per version; the value is shared, deep-frozen (`frozen`) so a
 *   caller that tried to change it would throw rather than change it for the others. A caller that changes what it
 *   read (a read-modify-write) asks for a copy of its own (`mine`).
 * - `listedAt` / `currentAt`: which places list a conversation, and which have it as their last open, by id, built
 *   once per shared (frozen) value; a copy of a caller's own is scanned, as it may have changed.
 *
 * Pure: the module reads and writes its file; this only remembers what was read.
 */
/** Runs `clear` once the event being handled is over (`Later` of `record/quiet`, by default after any I/O callback). */
export type AfterEvent = (clear: () => void) => void;
/** A value nothing may change: frozen all the way down. Returns it. */
export declare function frozen<T>(value: T): T;
export declare class RecordReads<V> {
    /** The text as the module's value, checked and tidied. */
    private readonly parse;
    private readonly later;
    private readonly thisEvent;
    private readonly texts;
    /** How many times a text has been parsed: what a test holds to the number of versions read. */
    parses: number;
    constructor(
    /** The text as the module's value, checked and tidied. */
    parse: (text: string) => V, later?: AfterEvent);
    /** What `read` answers for `key`, asked once in the event being handled. */
    event<R>(key: string, read: () => R): R;
    /** The module changed the record: what this event read before is not what it holds now. */
    changed(): void;
    /** `text` of `file` as the module's value: shared and frozen, parsed once per version; `mine`, a copy to change. Throws what `parse` throws. */
    parsed(file: string, text: string, mine?: boolean): V;
}
/** What the index needs of a record: its places, each with the conversations it lists and its last open. */
export interface IndexedRecord {
    places: Readonly<Record<string, {
        readonly sessions: readonly string[];
        readonly current?: string | null;
    }>>;
}
/** The keys of the places that list `id`, in the record's order. */
export declare function listedAt(record: IndexedRecord, id: string): readonly string[];
/** The keys of the places whose last open (`current`) is `id`, in the record's order. */
export declare function currentAt(record: IndexedRecord, id: string): readonly string[];
