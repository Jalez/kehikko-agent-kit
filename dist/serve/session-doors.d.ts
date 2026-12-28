import type { NamedPlace } from '../run/place.js';
import type { AssignOptions } from '../record/belong.js';
type Written = {
    ok: true;
} | {
    ok: false;
    error: string;
};
export interface SessionDoors {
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
    detach(project: string | null, key: string, id: string): Written;
    theRuns(): {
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
export declare function sessionDoors(method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null, { validateReplacement, refreshOnDetach, isId, readPlaceKey, projectRoot, assign, detach, theRuns }: SessionDoors): Promise<{
    status: number;
    body: unknown;
} | null>;
export {};
