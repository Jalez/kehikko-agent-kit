import { Scenario, type Folders } from './scenario.js';
import type { BelongRecord, BelongSession } from '../record/belong.js';
import type { OpenStep } from '../page/open-step.js';
declare const KEHIKKO: {
    key: string;
};
type Place = {
    epic: string;
    parts: string[];
    kehikko: typeof KEHIKKO;
    kehikkoName: string;
};
type Write = {
    ok: true;
} | {
    ok: false;
    error: string;
};
interface Turn {
    token?: string | null;
    decisions?: import('../run/decisions.js').Decision[];
    stated?: {
        state: 'working' | 'finished' | 'needs-you';
        since: number;
    };
    working?: string;
    turned?: boolean;
}
interface PlaceAdapter<Listing> {
    folders: Folders;
    ticket: string;
    answer(method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null, ticket: string): Promise<{
        body?: unknown;
    } | null>;
    decide(listing: Listing): OpenStep;
    placeKey(place: Place): string;
    born(project: string, place: Place, id: string, previous: null, options: {
        label: string;
        title?: string;
        task?: true;
    }): Write;
    markSession(project: string, id: string, edit: (entry: Turn) => boolean): Write;
}
interface SessionListing {
    sessions: {
        id: string;
    }[];
    attached?: string[];
    own?: string | null;
}
/** Scenario titles identify real sessions. Read through the module door and use the same opener as its page. */
export declare abstract class PlaceWorld<Listing extends SessionListing> extends Scenario {
    protected readonly adapter: PlaceAdapter<Listing>;
    answer: {
        outcome: string;
        words: string;
    } | null;
    opened?: string;
    protected readonly undo: (() => void)[];
    abstract conversation(title: string): string;
    protected readonly ids: Map<string, string>;
    constructor(adapter: PlaceAdapter<Listing>);
    /** Some programs must be copied away from the checkout to exercise executable discovery. */
    protected installStandIn(source: string, env: Record<string, string | undefined>, delimiter: string, copy?: {
        runtime?: string;
        names: string[];
        executable: string[];
        copyFileSync(source: string, target: string): void;
        chmodSync(path: string, mode: number): void;
    }): void;
    protected place(space: string): {
        epic: string;
        parts: string[];
        kehikko: {
            key: string;
        };
        kehikkoName: string;
    };
    protected key(space: string): string;
    protected id(title: string): string;
    protected title(id: string | null): string;
    protected must<T>(written: {
        ok: true;
        value?: T;
    } | {
        ok: false;
        error: string;
    }): void;
    personStarts(space: string, title: string): Promise<void>;
    turnEnds(title: string, how: 'done' | 'needs-you'): Promise<void>;
    works(title: string): Promise<void>;
    recordWritten(): Promise<void>;
    protected listing(space: string): Promise<Listing>;
    opens(space: string): Promise<string>;
    listed(space: string): Promise<string[]>;
    deletes(space: string, title: string, confirm: boolean): Promise<{
        outcome: string;
        words: string;
    }>;
}
interface HistoryRecord extends BelongRecord {
    sessions: Record<string, BelongSession & {
        added: string;
        label: string;
        lastActive: string | null;
    }>;
}
interface AttachmentAdapter<R extends HistoryRecord> {
    readPlaces(project: string): {
        ok: true;
        value: R;
    } | {
        ok: false;
        error: string;
    };
    change(project: string, edit: (record: HistoryRecord) => void, durable?: boolean): Write;
    homeOf(record: R, id: string): string | null;
    placeEntryFor(record: R, id: string): unknown;
    assign(project: string, place: Place, id: string, options: {
        own: true;
        replace?: string[];
    }): Write;
    withMissingTranscript(settled: (project: string, id: string) => Promise<null>): {
        open(request: {
            what: 'session';
            projectPath: string;
            session: null;
            cols: number;
            rows: number;
            place: Place;
        }, viewer: {
            say(): void;
            output(): void;
            close(): void;
        }): Promise<object>;
    };
}
/** Exercise historical memberships, competing windows and explicit replacement on the real record. */
export declare abstract class AttachmentWorld<Listing extends SessionListing, R extends HistoryRecord> extends PlaceWorld<Listing> {
    protected readonly attachment: AttachmentAdapter<R>;
    constructor(adapter: PlaceAdapter<Listing>, attachment: AttachmentAdapter<R>);
    rootStartsRun(space: string, title: string): Promise<void>;
    protected connectExternal<Showing>(space: string, title: string, running: {
        session: string;
        kind: 'background' | 'interactive' | 'other';
        called: string;
        handle: string | null;
        pid: number | null;
        cwd: string;
        startedAt: number | null;
        name: string;
    }[], runs: {
        feeds(page: string): unknown;
        show(page: string, shown: {
            projectPath: string;
            key: string;
            place: Place;
            onScreen: true;
        }): unknown;
        showingIn(path: string): Showing;
        told(path: string, assigned?: {
            key: string;
            session: string;
        }): void;
    }, connect: (id: string, needs: {
        showingIn(path: string): Showing;
        knownProjects(): string[];
        hostHas(folder: string): Promise<boolean>;
        told(path: string, assigned?: {
            key: string;
            session: string;
        }): void;
    }) => Promise<string>): Promise<void>;
    protected checkHandoffConflict(from: string, to: string, tools: {
        folder: string;
        chmodSync(path: string, mode: number): void;
        disk(): R;
        follow(project: string, from: string, to: string): Write;
        passToken(project: string, from: string, to: string): {
            ok: true;
            value: R;
        } | {
            ok: false;
            error: string;
        };
        byToken(record: R, token: string): {
            id: string;
        } | null;
        make(next: string): {
            know(project: string): void;
            recovered(project: string): Promise<unknown>;
            open(request: {
                what: 'session';
                projectPath: string;
                session: string;
                cols: number;
                rows: number;
                place: Place;
            }, viewer: {
                say(message: object): void;
                output(): void;
                close(): void;
            }): Promise<object>;
        };
    }): Promise<void>;
    protected checkFailedStart(space: string, tools: {
        blocked?: string;
        project: string;
        folder: string;
        join(...paths: string[]): string;
        readFileSync(path: string, encoding: 'utf8'): string;
        chmodSync(path: string, mode: number): void;
        make(spawn: () => never): {
            open(request: {
                what: 'session';
                projectPath: string;
                session: null;
                cols: number;
                rows: number;
                place: Place;
            }, viewer: {
                say(): void;
                output(): void;
                close(): void;
            }): Promise<object | {
                code: number;
                why: string;
            }>;
        };
    }): Promise<void>;
    protected legacy(space: string, title: string, task: boolean): void;
    disconnectStale(space: string): Promise<void>;
    staleDetach(space: string): Promise<void>;
    scopedReplacement(space: string): Promise<void>;
    reopenTogether(space: string): Promise<void>;
    choose(space: string, title: string): Promise<void>;
    protected listedNow(space: string): string[];
}
export declare function attachmentSteps<W extends {
    scopedReplacement(space: string): Promise<void>;
    disconnectStale(space: string): Promise<void>;
    staleDetach(space: string): Promise<void>;
    failedStart(space: string): Promise<void>;
    reopenTogether(space: string): Promise<void>;
    choose(space: string, title: string): Promise<void>;
}>(): import("./gherkin.js").StepDefinition<W>[];
export declare function handoffSteps<W extends {
    switchOnly(from: string, to: string): Promise<void>;
    handoff(from: string, to: string, space: string): Promise<void>;
    conflictingHandoff(from: string, to: string): Promise<void>;
}>(): import("./gherkin.js").StepDefinition<W>[];
type HandoffTools<R extends HistoryRecord> = Parameters<AttachmentWorld<SessionListing, R>['checkHandoffConflict']>[2];
type StartTools = Parameters<AttachmentWorld<SessionListing, HistoryRecord>['checkFailedStart']>[1];
/** Modules with a live terminal that can change session exercise replacement and failed writes on disk. */
export declare abstract class HandoffWorld<Listing extends SessionListing, R extends HistoryRecord> extends AttachmentWorld<Listing, R> {
    protected readonly tools: Omit<HandoffTools<R>, 'folder'> & Pick<StartTools, 'readFileSync'> & {
        moduleFolder: string;
        start: StartTools['make'];
        writeFileSync(path: string, text: string): void;
        mkdirSync(path: string, options: {
            recursive: true;
        }): unknown;
        assign(project: string, place: Place, id: string): Write;
        inbox(project: string): Promise<readonly {
            id: string;
            label: string;
            detail: string;
        }[]>;
    };
    constructor(adapter: PlaceAdapter<Listing>, attachment: AttachmentAdapter<R>, tools: Omit<HandoffTools<R>, 'folder'> & Pick<StartTools, 'readFileSync'> & {
        moduleFolder: string;
        start: StartTools['make'];
        writeFileSync(path: string, text: string): void;
        mkdirSync(path: string, options: {
            recursive: true;
        }): unknown;
        assign(project: string, place: Place, id: string): Write;
        inbox(project: string): Promise<readonly {
            id: string;
            label: string;
            detail: string;
        }[]>;
    });
    protected checkOwner(disk: R, space: string, old: string, next: string, token: string): void;
    protected switchViewer<Run extends {
        id: string;
        token?: string | null;
        settled: string | null;
        pty: {
            pid: number;
        };
    }>(old: string, to: string, token: string, running: {
        length: number;
        splice(start: number, count: number, value: {
            session: string;
            kind: 'interactive';
            called: 'interactive';
            handle: null;
            pid: number;
            cwd: string;
            startedAt: number;
            name: string;
        }): unknown;
    }, runs: {
        open(request: {
            what: 'session';
            projectPath: string;
            place: Place;
            session: string;
            cols: number;
            rows: number;
        }, viewer: {
            say(message: {
                session?: unknown;
            }): void;
            output(): void;
            close(): void;
        }): Promise<Run | {
            code: unknown;
            why: string;
        }>;
        deliverySessions(): readonly {
            own?: boolean;
            token?: string | null;
        }[];
        track(run: Run): Promise<unknown>;
        sessionOf(id: string): unknown;
        find(id: string): unknown;
    }): Promise<{
        run: Run;
        owns: () => boolean;
        switchTo: (id: string) => Promise<void>;
    }>;
    protected checkSwitched(owns: () => boolean, runs: {
        recordedPlace(token: string, project: string): Promise<{
            place: unknown;
        }>;
    }, token: string, old: string): Promise<void>;
    protected restoreDelivery(old: string, extra: string, owns: () => boolean, switchTo: (id: string) => Promise<void>): Promise<void>;
    conflictingHandoff(from: string, to: string): Promise<void>;
    failedStart(space: string): Promise<void>;
    leftAsLastOpen(space: string, title: string): Promise<void>;
    othersItems(): Promise<{
        label: string;
        detail: string;
    }[]>;
}
type Interactive = Parameters<AttachmentWorld<SessionListing, HistoryRecord>['connectExternal']>[2];
type Registry<Showing> = {
    feeds(page: string): unknown;
    show(page: string, shown: {
        projectPath: string;
        key: string;
        place: Place;
        onScreen: true;
    }): unknown;
    showingIn(path: string): Showing;
    told(path: string, assigned?: {
        key: string;
        session: string;
    }): void;
    inboxOf(project: string): Promise<readonly {
        id: string;
        label: string;
        detail: string;
    }[]>;
} & ReturnType<HandoffTools<HistoryRecord>['make']> & ReturnType<StartTools['make']>;
/** The same live registry backs external connections and Inbox listings. Re-read the durable record before queued writes flush. */
export declare abstract class TerminalWorld<Listing extends SessionListing, R extends HistoryRecord, Program extends {
    supports(file: string): Promise<object>;
}, Showing> extends HandoffWorld<Listing, R> {
    readonly program: string;
    protected readonly running: Interactive;
    protected readonly switching: () => Program;
    private readonly registry;
    private readonly external;
    private readonly finish;
    private readonly stored;
    constructor(adapter: Omit<PlaceAdapter<Listing>, 'folders'> & {
        label: string;
    }, record: Omit<AttachmentAdapter<R>, 'withMissingTranscript'> & Pick<HandoffTools<R>, 'follow' | 'passToken' | 'byToken'> & {
        assign(project: string, place: Place, id: string): Write;
        tidy(raw: unknown): R;
    }, driver: {
        folders: Folders;
        flushRecord?(): unknown;
        files: Pick<HandoffTools<R>, 'chmodSync'> & Pick<StartTools, 'readFileSync'> & {
            moduleFolder: string;
            writeFileSync(path: string, text: string): void;
            mkdirSync(path: string, options: {
                recursive: true;
            }): unknown;
            existsSync(path: string): boolean;
        };
        program: Program;
        create(options: {
            program: Program;
            spawn(): never;
            every: null;
            watchEvery: null;
        }): Registry<Showing>;
        here(id: string, text: string, needs: {
            program: Program;
            showingIn(path: string): Showing;
            knownProjects(): string[];
            hostHas(folder: string): Promise<boolean>;
            told(path: string, assigned?: {
                key: string;
                session: string;
            }): void;
        }): Promise<string>;
        install: Parameters<PlaceWorld<Listing>['installStandIn']>;
        stored(project: string, id: string): Promise<boolean>;
    });
    connectsHere(space: string, title: string): Promise<void>;
    protected onDisk(): R;
    end(): Promise<void>;
    programHas(title: string): Promise<boolean>;
    protected continuation(from: string, to: string, decisions?: Turn['decisions']): {
        old: string;
        next: string;
        token: string;
    };
    protected terminalSwitch(from: string, to: string): {
        old: string;
        next: string;
        token: string;
    };
}
export {};
