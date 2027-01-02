import type { BelongRecord } from './belong.js';
type AttachmentRecord = {
    sessions: Record<string, BelongRecord['sessions'][string] & {
        kept?: true;
    }>;
    places: Record<string, {
        sessions: string[];
        own?: string;
        current?: string;
    }>;
};
export declare function ambiguousHome(record: AttachmentRecord, id: string): boolean;
/** Pending decisions can still be reached at their verified home after a listing is removed. */
export declare function hasDecisionAt(record: AttachmentRecord, key: string, id: string): boolean;
/** An exact view is scoped to the destination and never claims an unassigned conversation. */
export declare function canOpenExactAt(record: AttachmentRecord, key: string, id: string): boolean;
/** Viewing these conversations leaves the personal attachment and placement alone. */
export declare function canViewBesideAttachment(record: AttachmentRecord, key: string, id: string): boolean;
export declare class AttachmentConflict extends Error {
    constructor();
}
/** Only listed conversations can own the slot. Old program ids and completed runs
 * retain historical homes. A legacy listing without a home is a candidate even
 * when another chat was viewed more recently. */
export declare function attachedIds(record: AttachmentRecord, key: string): string[];
export declare function assertAvailable(record: BelongRecord, key: string, id: string): void;
/** Compare the exact membership the person confirmed before changing any field.
 * The caller commits the entire edit with the new home in one record write. */
export declare function replaceAttached(record: BelongRecord, key: string, id: string, expected: readonly string[], now: number): void;
/** One module service owns a map. Starts reserve before the first await.
 * A fresh task must never inject its brief into an existing conversation. */
export declare class SessionStarts<T> {
    private pending;
    start(project: string, key: string, id: string | null, task: boolean, launch: () => Promise<T>, refused: () => T): Promise<T>;
}
/** Temporary handles are not conversations. Keep the reservation through
 * unrelated record edits, but discard it when the owning service restarts. */
export type Starting = Record<string, {
    boot: string;
    handle: string;
    token?: string | null;
}>;
export declare function readStarting(raw: unknown, valid: (key: string) => unknown): {
    starting?: Starting;
};
export declare function reserveStart(record: BelongRecord, key: string, handle: string, token?: string | null): void;
export declare function releaseStart(record: BelongRecord, key: string, handle: string): boolean;
export {};
