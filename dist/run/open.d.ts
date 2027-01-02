import { attachedIds } from '../record/attachment.js';
import { type Top } from '../serve/top.js';
import type { Refusal } from './project.js';
import type { Viewer } from './pty.js';
import type { NamedPlace } from './place.js';
interface Request {
    projectPath: string;
    projectId?: string | null;
    place: NamedPlace;
    session: string | null;
    cols: number;
    rows: number;
    unwatched?: boolean;
    exact?: boolean;
    copy?: boolean;
}
interface Live {
    switchedTo?: string;
    ended?: boolean;
    key?: string | null;
    projectPath?: string;
    projectId?: string | null;
    joined: unknown;
    owned: boolean;
    copyOf: unknown;
    settled: string | null;
}
type Result<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    error: string;
};
interface OpenPort<R, A> {
    CLOSED: {
        refused: number;
        orphaned: number;
    };
    projectRoot(path: string): Result<string>;
    readPlaces(path: string): Result<Parameters<typeof attachedIds>[0]>;
    placeKey(place: NamedPlace): string;
    know(path: string): void;
    find(id: string): R | null;
    topOf(path: string, id: string): Promise<Top | Refusal | null>;
    claim(run: R, path: string, project: string | null): boolean;
    remember(run: R, place: NamedPlace): void;
    attach(run: R, viewer: Viewer, cols: number, rows: number, how: 'attached' | 'background' | 'copy' | 'resumed' | 'new', watched: boolean): void;
    newId(): string;
    start(path: string, id: string, asked: A): Promise<R | Refusal>;
}
/** One per run manager. Concurrent viewers share parent lookup and launch, but attach separately. */
export declare class SessionOpener<R extends Live> {
    private readonly resolving;
    private readonly starting;
    open<A extends Request>(asked: A, viewer: Viewer, port: OpenPort<R, A>): Promise<R | Refusal>;
}
export {};
