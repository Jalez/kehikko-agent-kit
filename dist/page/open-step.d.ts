/** Restore the recorded attachment. A remembered id is evidence of a prior
 * conversation, never permission to claim one from another place. */
export type OpenStep = {
    do: 'unavailable';
    why: string;
} | {
    do: 'choose';
}
/** The program is missing, or too old: one sentence and one press. */
 | {
    do: 'install';
    update: boolean;
}
/** Open this session; null is a new one. */
 | {
    do: 'open';
    session: string | null;
};
/** What the rule needs of a module's listing. */
export interface OpenListing {
    program: {
        found: unknown;
        lacks: unknown;
    };
    sessions: readonly {
        id: string;
        missing?: boolean;
        lastActive: number | null;
        task?: boolean;
        attention?: true;
        state?: string;
    }[];
    /** The place's own conversation, null for none; undefined from a server that does not say. */
    attached?: readonly string[];
    own?: string | null;
}
export declare function openStep(listing: OpenListing, showing?: string | null): OpenStep;
/**
 * The conversations of a place other than its own, the most recently active first: what the chooser lists under
 * "Other conversations here", what the page's strip offers to delete, and what the Inbox item names.
 */
export declare function extrasOf<S extends {
    id: string;
    missing?: boolean;
    lastActive: number | null;
}>(listing: {
    sessions: readonly S[];
    own?: string | null;
}): S[];
export declare function confirmReplacement(attached: readonly string[], id: string): boolean;
