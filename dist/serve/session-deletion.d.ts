import type { DeletePort } from './delete-extra.js';
import type { Places, Result, SessionEntry } from '../record/model.js';
/** Read afresh on each check, including the final check before disconnect. */
export declare function sessionDeletion<P extends Pick<Places, 'sessions'>>(options: {
    program: string;
    readPlaces(path: string): Result<P>;
    sessionsAt(places: P, key: string): readonly string[];
    ownOf(places: P, key: string): string | null;
    find(id: string): {
        label?: string | null;
        state?: string | null;
    } | null | undefined;
    sessions(path: string, ids: string[]): Promise<readonly {
        id: string;
        label?: string | null;
    }[]>;
    savedTitle?(entry: SessionEntry): string | null | undefined;
    disconnect(path: string, id: string): ReturnType<DeletePort['disconnect']>;
    forget: DeletePort['forget'];
    wouldForget: DeletePort['wouldForget'];
    doing?: DeletePort['doing'];
    decisionWaiting?(path: string, id: string, entry: SessionEntry | undefined): boolean;
}): DeletePort;
/** A program with no deletion command reports the same retained files at both steps. */
export declare function retainedRecord(files: (path: string, id: string) => string[] | Promise<string[]>): {
    wouldForget: (projectPath: string, id: string) => Promise<import("./delete-extra.js").Forgotten>;
    forget: (projectPath: string, id: string) => Promise<import("./delete-extra.js").Forgotten>;
};
