import { type Place, type SpaceStep } from '../page/place.js';
import type { NamedPlace } from '../run/place.js';
import { type AssignOptions, type BornAbout } from './belong.js';
import { type CutKind, type Places as ProjectRecord, type SessionEntry as Session, type Result } from './model.js';
export { currentAt, listedAt } from './reads.js';
export { isDetached } from './belong.js';
export { isCleared } from './runs.js';
export type { NamedPlace } from '../run/place.js';
type Project = string | null | undefined;
interface Storage<R> {
    readPlaces(project: Project): Result<R>;
    change(project: Project, edit: (places: R) => void | boolean, durable?: boolean): Result<R>;
}
interface RecordPolicy {
    /** Viewing a run normally leaves the current conversation in place. */
    selectRuns?: boolean;
    durableViews?: boolean;
    explicitHomeOnly?: boolean;
    untitled?: boolean;
    /** A repaired transcript retires its previous id even across delayed hooks. */
    retireIds?: boolean;
    preserveRunFlags?: boolean;
    disconnectByListing?: boolean;
}
/** Keep all mutations inside the provider's synchronous read-modify-write boundary. */
export declare function sessionRecords<K extends CutKind>(module: string, storage: Storage<ProjectRecord<K>>, policy?: RecordPolicy): {
    sessionsAt: (places: ProjectRecord<K>, key: string) => string[];
    recordedIds: (places: ProjectRecord<K>) => string[];
    attach: (projectPath: string | null | undefined, place: NamedPlace, id: string, about?: {
        label?: string;
        lastActive?: number;
    }, now?: number) => Result<ProjectRecord<K>>;
    rekey: (projectPath: string | null | undefined, kehikko: {
        key: string;
        name: string;
        id?: number;
    }) => Result<{
        moved: number;
    }>;
    follow: (projectPath: Project, from: string, to: string, about?: {
        label?: string;
        lastActive?: number;
        /** The home captured before resuming. Root has a key and null means unowned. */
        expectedHome?: string | null;
        /** The program traced a sub-agent back to its parent conversation. */
        provenAlias?: true;
    }) => Result<ProjectRecord<K>>;
    stayDetached: (projectPath: string | null | undefined, from: string, to: string) => Result<ProjectRecord<K>>;
    passToken: (projectPath: string | null | undefined, from: string, to: string) => Result<ProjectRecord<K>>;
    homeOf: (places: ProjectRecord<K>, id: string) => string | null;
    placeAt: (places: ProjectRecord<K> | null | undefined, key: string) => (Omit<Place, "space"> & {
        space: SpaceStep[];
    }) | null;
    ownOf: (places: ProjectRecord<K>, key: string) => string | null;
    isPlaceless: (places: ProjectRecord<K>, id: string) => boolean;
    byToken: (places: ProjectRecord<K>, token: string) => {
        id: string;
        home: string | null;
    } | null;
    unassigned: (places: ProjectRecord<K>) => string[];
    ignore: (projectPath: string | null | undefined, id: string, now?: number) => Result<ProjectRecord<K>>;
    born: (projectPath: string | null | undefined, place: NamedPlace, id: string, token: string | null, about?: BornAbout, now?: number) => Result<ProjectRecord<K>>;
    assign: (projectPath: string | null | undefined, place: NamedPlace, id: string, options?: AssignOptions, now?: number) => Result<ProjectRecord<K>>;
    sighted: (projectPath: string | null | undefined, id: string, via: "hook" | "agents", now?: number, label?: string) => Result<ProjectRecord<K>>;
    tokenFor: (projectPath: string | null | undefined, id: string, fresh: () => string) => string | null;
    rename: (project: Project, key: string, id: string, label: string) => Result<ProjectRecord<K>>;
    detach: (projectPath: string | null | undefined, key: string, id: string) => Result<ProjectRecord<K>>;
    disconnect: (projectPath: string | null | undefined, id: string, now?: number, expectedHome?: string, reviewed?: string) => Result<ProjectRecord<K>>;
    note: (projectPath: string | null | undefined, id: string, about: {
        label?: string;
        lastActive?: number;
    }) => Result<ProjectRecord<K>>;
    describe: (places: ProjectRecord<K>, id: string, about: {
        label?: string;
        lastActive?: number;
    }, now?: number) => void;
    markSession: (projectPath: string | null | undefined, id: string, edit: (entry: Session<K>) => boolean) => Result<ProjectRecord<K>>;
    markSessions: (projectPath: string | null | undefined, edits: ReadonlyMap<string, (entry: Session<K>) => boolean>) => Result<ProjectRecord<K>>;
    readsOnly: (projectPath: string, id: string | null | undefined) => boolean;
    startedForSpace: (projectPath: string, id: string | null | undefined) => boolean;
    recordedFolder: (projectPath: string | null | undefined, id: string) => string | null;
};
