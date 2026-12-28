import { type GherkinWorld, type Runner, type StepDefinition } from './gherkin.js';
import type { AgentConformanceOptions, AgentTasksConformance, AgentFolderConformance, AgentPrepareConformance, FakeHost } from 'kehikot-module-protocol/testing';
import type { DeliverySession } from 'kehikot-module-protocol/serve';
type Environment = Record<string, string | undefined>;
interface RepositoryTools {
    join(...paths: string[]): string;
    realpathSync(path: string): string;
    rmSync(path: string, options: {
        recursive: true;
        force: true;
    }): void;
    run(command: string[], options: {
        cwd: string;
        env: Environment;
    }): {
        exitCode: number;
        stderr: {
            toString(): string;
        };
    };
    env: Environment;
}
export declare function repositoryFixtures({ join, realpathSync, rmSync, run, env }: RepositoryTools): {
    conformanceRepository: (dir: () => string) => {
        project: string;
        worktree: (where: "inside" | "beside") => Promise<{
            folder: string;
            branch: string;
            remove: () => void;
        }>;
    };
    guardRepository: (project: string, parent: string, branch: string) => string;
};
/** A discovered interactive session that was launched outside the host. */
export declare function outsideProgram(project: string, session: string, file: string): {
    find: () => {
        file: string;
        looked: string[];
        usual: never[];
    };
    supports: () => Promise<{
        ok: true;
        missing: null;
        tells: boolean;
        lists: boolean;
        names: boolean;
        configures: boolean;
        plugins: boolean;
    }>;
    active: () => Promise<{
        known: true;
        active: {
            session: string;
            kind: "interactive";
            called: "interactive";
            handle: null;
            pid: number;
            cwd: string;
            startedAt: number;
            name: string;
        }[];
    }>;
};
export declare function standInProgram(tools: {
    runtime?: string;
    env: Environment;
    delimiter: string;
    join(...paths: string[]): string;
    chmodSync(path: string, mode: number): void;
    copyFileSync(from: string, to: string): void;
}, source: string, bin: string, executable: string, RUNS: string, WHERE: string, behaviour: {
    bootMs: number;
    fails?: boolean;
}, end: () => void): () => void;
export declare const writingPlace: {
    epic: string;
    parts: never[];
    kehikko: {
        key: string;
    };
    kehikkoName: string;
};
/** Use the real placement record and delivery loop. The host should hear only the initial lookup. */
export declare function conformanceSessions(options: {
    project: string;
    module: string;
    launched: string;
    assign(project: string, place: typeof writingPlace, session: string, options: {
        own: false;
    }): {
        ok: true;
    } | {
        ok: false;
        error: string;
    };
    token(session: string): string;
    delivery(sessions: () => DeliverySession[]): {
        look(): Promise<unknown>;
        start(): void;
        stop(): void;
    };
    pause?(): () => void;
}): {
    launched: (host: FakeHost) => Promise<{
        token: string;
    }>;
    idle: (host: FakeHost) => Promise<() => void>;
};
/** Show a real page in the project and expose the placement callbacks the external session will use. */
export declare function shownProject<Program, Showing>(project: string, program: Program, key: string, runs: {
    feeds(page: string): unknown;
    show(page: string, shown: {
        projectPath: string;
        key: string;
        place: typeof writingPlace;
        onScreen: true;
    }): unknown;
    showingIn(path: string): Showing;
    told(path: string, assigned?: {
        key: string;
        session: string;
    }): void;
}): {
    program: Program;
    showingIn: (path: string) => Showing;
    knownProjects: () => string[];
    hostHas: (folder: string) => Promise<boolean>;
    told: (path: string, assigned?: {
        key: string;
        session: string;
    }) => void;
};
interface FixtureServer {
    listen(port: number, hostname: string, ready: () => void): unknown;
    address(): {
        port: number;
    } | string | null;
    close(): unknown;
}
export declare function hookServer(before: (start: () => Promise<void>) => unknown, after: (stop: () => void) => unknown, create: () => FixtureServer, runs: () => {
    port: () => number | null;
}): void;
export declare function taskDoor(path: string, dispatch: (request: Request, url: URL) => Promise<Response | null | undefined> | Response | null | undefined): (body: unknown, headers: Record<string, string>) => Promise<{
    status: number;
    body: any;
}>;
/** The task checks must inspect both the initial process and the resumed one. */
export declare function conformanceOptions(options: Parameters<typeof conformanceSessions>[0] & {
    manifest: AgentConformanceOptions['manifest'];
    answer(method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null, ticket: null): ReturnType<AgentConformanceOptions['door']>;
    outside: string;
    adopt(): Promise<string>;
    start: AgentTasksConformance['start'];
    program: AgentTasksConformance['program'];
    held: AgentPrepareConformance['held'];
    resume: AgentPrepareConformance['resume'];
    worktree: AgentFolderConformance['worktree'];
    ran: AgentFolderConformance['ran'];
    reportWithinMs?: number;
}): AgentConformanceOptions;
/** Remember the last running session even if a subsequent resume is refused. */
export declare function resumeSession<Live extends {
    find(id: string): {
        ended: unknown;
        id: string;
        projectPath: string;
        at?: unknown;
        place?: unknown;
        settled?: string | null;
    } | null | undefined;
    end(id: string): unknown;
}>(runs: () => Live, sleep: (ms: number) => Promise<unknown>, ready?: (live: Live, project: string, id: string) => Promise<void>): AgentPrepareConformance['resume'];
export declare function hookRequest(answer: (method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null, ticket: string) => Promise<{
    status: number;
} | null>): (request: {
    url?: string;
    method?: string;
    headers: Record<string, unknown>;
    resume(): unknown;
}, response: {
    writeHead(status: number): {
        end(): unknown;
    };
}) => void;
/** All feature files share one binding check. The protocol suite has its own hooks and timeout. */
export declare function moduleFeatures<W extends GherkinWorld, C extends GherkinWorld>(runner: Runner, files: string[], read: (name: string) => string, steps: StepDefinition<W>[], worlds: {
    main: new () => W;
    program: new () => W;
    security: new () => W;
}, protocol: {
    hooks(): void;
    feature(): {
        file: string;
        text: string;
    };
    steps: readonly StepDefinition<C>[];
    world: (scenario: string) => Promise<C>;
}): void;
type ModuleOptions = Parameters<typeof conformanceOptions>[0];
/** Capture the stand-in's actual command lines and working directories. Each provider evaluates its own read-only flags. */
export declare function conformanceFixture<Ran>(tools: Parameters<typeof standInProgram>[0] & {
    prefix: string;
    source: string;
    executable: string;
    tmpdir(): string;
    realpathSync(path: string): string;
    mkdtempSync(path: string): string;
    existsSync(path: string): boolean;
    readFileSync(path: string, encoding: 'utf8'): string;
    rmSync(path: string, options: {
        recursive: true;
        force: true;
    }): void;
    live(): {
        sessions(): Iterable<{
            id: string;
        }>;
        end(id: string): unknown;
    };
}): {
    cleanup(): void;
    options(input: Pick<ModuleOptions, "answer" | "manifest" | "assign" | "module" | "start" | "resume" | "reportWithinMs"> & {
        sessions?: {
            outside: string;
            launched: string;
        };
        repository(dir: () => string): Pick<ModuleOptions, "project" | "worktree">;
        heldToReading(command: Ran): boolean;
        bind(project: string, outside: string): Pick<ModuleOptions, "adopt" | "token" | "delivery">;
    }): AgentConformanceOptions;
};
/** Let the host adopt an external conversation and deliver to the same visible run registry. */
export declare function moduleFixture<Program, Showing, Runs extends Parameters<typeof shownProject<Program, Showing>>[3], Screen>(options: {
    program: Program;
    executable: string;
    folders: Omit<import('./scenario.js').Folders, 'prefix'> & {
        name: string;
    };
    git: Pick<RepositoryTools, 'run' | 'env'>;
    files: {
        chmodSync(path: string, mode: number): void;
        readFileSync(path: string, encoding: 'utf8'): string;
        writeFileSync(path: string, text: string): void;
        mkdirSync(path: string, options: {
            recursive: true;
        }): unknown;
        existsSync(path: string): boolean;
    };
    Runs: new (options: {
        program: Program;
        screen: Screen;
        spawn(): never;
        every: null;
        watchEvery: null;
    }) => Runs;
    screen: Screen;
    manifest: ModuleOptions['manifest'];
    module: string;
    assign: ModuleOptions['assign'];
    answer: ModuleOptions['answer'];
    placeKey(place: typeof writingPlace): string;
    here(id: string, text: string, needs: ReturnType<typeof shownProject<Program, Showing>>): Promise<string>;
    freshToken(): string;
    tokenFor(project: string, id: string, fresh: () => string): string | null;
    deliveryOf(runs: Runs, log: (line: string) => void, sessions: Parameters<ModuleOptions['delivery']>[0]): ReturnType<ModuleOptions['delivery']>;
}): {
    conformance: {
        manifest: {
            id: string;
            declares?: {
                uses?: readonly string[];
            };
            services?: Record<string, unknown> | null;
            mcp?: unknown;
        };
        module: string;
        assign: (project: string, place: typeof writingPlace, session: string, options: {
            own: false;
        }) => {
            ok: true;
        } | {
            ok: false;
            error: string;
        };
        answer: (method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null, ticket: null) => ReturnType<AgentConformanceOptions["door"]>;
        bind: (project: string, outside: string) => {
            adopt: () => Promise<string>;
            token: (id: string) => string;
            delivery: (sessions: Parameters<ModuleOptions["delivery"]>[0]) => {
                look(): Promise<unknown>;
                start(): void;
                stop(): void;
            };
        };
        repository: (dir: () => string) => {
            project: string;
            worktree: (where: "inside" | "beside") => Promise<{
                folder: string;
                branch: string;
                remove: () => void;
            }>;
        };
    };
    security: {
        placeKey: (place: typeof writingPlace) => string;
        token: (project: string, id: string) => string | null;
        guardRepository: (project: string, parent: string, branch: string) => string;
    };
    folders(kind: "behaviour" | "security"): {
        prefix: string;
        join: (...paths: string[]) => string;
        tmpdir: () => string;
        mkdtempSync: (prefix: string) => string;
        realpathSync: (path: string) => string;
        rmSync: (path: string, options: {
            recursive: true;
            force: true;
        }) => void;
        name: string;
    };
    terminal: {
        folders: {
            prefix: string;
            join: (...paths: string[]) => string;
            tmpdir: () => string;
            mkdtempSync: (prefix: string) => string;
            realpathSync: (path: string) => string;
            rmSync: (path: string, options: {
                recursive: true;
                force: true;
            }) => void;
            name: string;
        };
        files: {
            moduleFolder: string;
            chmodSync(path: string, mode: number): void;
            readFileSync(path: string, encoding: "utf8"): string;
            writeFileSync(path: string, text: string): void;
            mkdirSync(path: string, options: {
                recursive: true;
            }): unknown;
            existsSync(path: string): boolean;
        };
        program: Program;
        here: (id: string, text: string, needs: ReturnType<typeof shownProject<Program, Showing>>) => Promise<string>;
        create: (setup: {
            program: Program;
            spawn(): never;
            every: null;
            watchEvery: null;
        }) => Runs;
    };
};
export {};
