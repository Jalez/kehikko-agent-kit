import { Scenario, type Folders } from './scenario.js';
import { placedGuardsSchema } from 'kehikot-module-protocol';
import type { AgentBench, AgentConformanceOptions } from 'kehikot-module-protocol/testing';
import { type StepDefinition } from './gherkin.js';
interface SecurityScenario {
    said: {
        status: number;
        text: string;
    } | null;
    kehikotStartsWithKey(): void;
    asksForTools(withKey: boolean): Promise<void>;
    unplaced(title: string): void;
    placedIn(title: string, space: string): void;
    brings(title: string, space: string, as: 'nobody' | 'another module' | 'an unminted pass' | 'Kehikot'): Promise<void>;
    finds(as: 'nobody'): Promise<void>;
    filedUnder(title: string): string | null | Promise<string | null>;
    onScreen(space: string): void;
    typesHere(title: string, holds?: boolean): Promise<void>;
    launchedIn(title: string, space: string): Promise<void>;
    sendsWithKeyOf(title: string, other: string): Promise<void>;
    sentAs(): string | null;
    repository(worktree: string): void;
    guardedBy(why: string): void;
    startedIn(title: string, space: string): void;
}
export declare function securityStepsFor<W extends SecurityScenario>(command: string, provider: (define: (pattern: string, run: StepDefinition<W>['run']) => void) => void): StepDefinition<W>[];
/** The door token must win over the other session's token in the message body. */
declare class ConversationKeys extends Map<string, string> {
    send(host: Pick<AgentBench, 'call' | 'answer'>, title: string, other: string): Promise<{
        status: number;
        text: string;
    }>;
    sentAs(bench: {
        host: Pick<AgentBench['host'], 'asked'>;
    } | null): string | null;
}
type NamedPlace = {
    epic: string;
    parts: string[];
    kehikko: {
        key: string;
    };
    kehikkoName: string;
};
type Bench = Pick<AgentBench, 'call' | 'answer' | 'host' | 'close'>;
interface SecurityFixture {
    before(request: Request, url: URL): Promise<Response | null | undefined> | Response | null | undefined;
    here(id: string, holds: boolean): Promise<string>;
    doorsFetch: typeof import('kehikot-module-protocol/serve').doorsFetch;
    routes: Pick<import('kehikot-module-protocol/serve').DoorsOptions, 'stream' | 'build' | 'page' | 'maxBodyBytes' | 'ours'>;
    folders: Folders;
    bench: {
        open(options: AgentConformanceOptions): Promise<Bench>;
    };
    manifest: import('kehikot-module-protocol/serve').DoorsOptions['manifest'];
    answer: import('kehikot-module-protocol/serve').Answer;
    placeKey(place: NamedPlace): string;
    guardModule: string;
    otherModule: string;
    module: string;
    origin: string;
    kehikko: {
        key: string;
    };
    env: Record<string, string | undefined>;
    secretName: string;
    mintLaunchSecret(): string;
    join(...paths: string[]): string;
    guardRepository(project: string, parent: string, branch: string): string;
    assign(project: string, place: NamedPlace, id: string, options: {
        own: boolean;
    }): {
        ok: true;
    } | {
        ok: false;
        error: string;
    };
    token(project: string, id: string): string | null | undefined;
}
/** The module supplies the real server, transcript writer and host. Each scenario owns its keys and worktrees. */
export declare abstract class SecurityFixtureWorld extends Scenario {
    protected readonly fixture: SecurityFixture;
    protected abstract readonly runs: {
        feeds(page: string): unknown;
        show(page: string, shown: {
            projectPath: string;
            key: string;
            place: NamedPlace;
            onScreen: true;
        }): unknown;
    };
    protected abstract readonly running: {
        push(run: {
            session: string;
            kind: 'interactive';
            called: 'interactive';
            handle: null;
            pid: number;
            cwd: string;
            startedAt: number;
            name: string;
        }): unknown;
    };
    protected server(request: Request): Promise<Response>;
    typesHere(title: string, holds?: boolean): Promise<void>;
    onScreen(space: string): void;
    runsIn(title: string, folder?: 'the project' | 'elsewhere'): void;
    protected guardNeeds<P, H>(token: string, program: P, host: () => Promise<H>): {
        program: P;
        host: () => Promise<H>;
        startedOf: (asked: string) => {
            projectPath: string;
            projectId: null;
            place: NamedPlace;
        } | null;
        keptGuards: () => null;
        keepGuards: () => void;
    };
    protected closeScenario(): Promise<void>;
    protected abstract conversation(title: string): string;
    protected bench: Bench | null;
    protected guards: ReturnType<typeof placedGuardsSchema.parse>;
    protected host(): Promise<Bench>;
    protected headers(as: 'nobody' | 'another module' | 'an unminted pass' | 'Kehikot'): Promise<Record<string, string>>;
    guardedBy(why: string): void;
    protected filed<R>(title: string, exists: (file: string) => boolean, readPlaces: (project: string) => {
        ok: true;
        value: R;
    } | {
        ok: false;
        error: string;
    }, homeOf: (record: R, id: string) => string | null): string | null;
    protected show(space: string, runs: {
        feeds(page: string): unknown;
        show(page: string, shown: {
            projectPath: string;
            key: string;
            place: NamedPlace;
            onScreen: true;
        }): unknown;
    }): void;
    protected placement<Program, Showing>(holds: boolean, program: Program, runs: {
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
    protected readonly undo: (() => unknown)[];
    protected readonly ids: Map<string, string>;
    protected readonly keys: ConversationKeys;
    protected readonly worktrees: Map<string, string>;
    protected secret: string | null;
    said: {
        status: number;
        text: string;
    } | null;
    constructor(fixture: SecurityFixture);
    protected place(space: string): NamedPlace;
    id(title: string): string;
    kehikotStartsWithKey(): void;
    asksForTools(withKey: boolean): Promise<void>;
    placedIn(title: string, space: string): void;
    launchedIn(title: string, space: string): Promise<void>;
    sendsWithKeyOf(title: string, other: string): Promise<void>;
    sentAs(): string | null;
    repository(worktree: string): void;
    startedIn(title: string, space: string): void;
    protected fileIn(where: string, file: string): string;
}
export declare function securityProgram<Program, Active>(program: Program, file: string, running: Active[]): Program & {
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
        active: Active[];
    }>;
};
/** Programs that write a private JSON file with bearer credentials. */
export declare abstract class PrivateDoorsWorld extends SecurityFixtureWorld {
    private readonly config;
    doorsFile: string | null;
    constructor(fixture: SecurityFixture, config: {
        readFileSync(path: string, encoding: 'utf8'): string;
        statSync(path: string): {
            mode: number;
        };
    });
    doorsCarryKey(): void;
    doorsOnlyThePersons(): void;
}
/** The host offers one HTTP door with a fresh test ticket, separate from the launch key. */
export declare function sessionDoor(module: string, name: string, url: (origin: string, module: string, ticket: string) => string): {
    module: string;
    name: string;
    url: string;
    transport: "http";
};
export {};
