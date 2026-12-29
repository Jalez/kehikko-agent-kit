import type { NamedPlace } from '../run/place.js';
import type { AssignOptions } from '../record/belong.js';
type Written = {
    ok: true;
} | {
    ok: false;
    error: string;
};
export interface SessionDoors {
    ID?: string;
    validateReplacement?: boolean;
    refreshOnDetach?: boolean;
    isId(id: string): boolean;
    readPlaceKey(key: string): NamedPlace | null;
    projectRoot(path: string | null): {
        ok: true;
        value: string;
    } | {
        ok: false;
    };
    assign(project: string | null, place: NamedPlace, id: string, options: AssignOptions): Written;
    rename?(project: string, key: string, id: string, label: string): Written;
    detach(project: string | null, key: string, id: string): Written;
    theRuns(): {
        find?(id: string): {
            state?: string | null;
            decision?: unknown;
        } | null | undefined;
        end(id: string): boolean;
        restartIn(id: string, why: 'doors' | 'folders' | 'moved'): true | string;
        recorded(): void;
        show(page: string, showing: {
            projectPath: string;
            key: string;
            place: NamedPlace;
            onScreen: boolean;
        } | null): boolean;
        doorsChanged(id: string): Promise<unknown>;
    };
}
/** Session controls for the page only. The caller must verify the page ticket before dispatch. */
export declare function sessionDoors(method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null, { ID, validateReplacement, refreshOnDetach, isId, readPlaceKey, projectRoot, assign, rename, detach, theRuns }: SessionDoors): Promise<{
    status: number;
    body: unknown;
} | null>;
/** Older protocol versions omit the option fields, so they cannot authorize a row mutation. */
export declare function verifiedOption(proof: Record<string, unknown>, module: string, action: 'edit' | 'delete', body: Record<string, unknown> | null): Promise<boolean>;
export {};
