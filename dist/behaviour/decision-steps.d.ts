import type { Decision } from '../run/decisions.js';
import type { StepDefinition } from './gherkin.js';
interface DecisionRow {
    id: string;
    detail: string;
    state?: string;
    session?: string | null;
    question?: {
        choices?: readonly string[] | null;
        text: string;
    } | null;
}
interface Assertions {
    (value: unknown): {
        toEqual(expected: unknown): void;
        toBe(expected: unknown): void;
        toBeUndefined(): void;
        toBeTruthy(): void;
        toHaveLength(length: number): void;
        toContain(value: string): void;
        not: {
            toBe(expected: unknown): void;
        };
    };
    any(kind: NumberConstructor): unknown;
}
export declare function decisionPair(expect: Assertions, inboxModule: string, ID: string, session: string, first: string, second: string, pending: () => Promise<readonly DecisionRow[]>): {
    message: {
        at: string;
        id: number;
        kind: "note" | "report" | "question";
        body: string;
        thread: string | null;
        to: {
            module?: string | undefined;
            session?: {
                module: string;
                session: string;
            } | undefined;
            project?: true | undefined;
            place?: {
                space?: string[] | undefined;
                epic?: string | undefined;
                parts?: string[] | undefined;
                kehikko?: string | undefined;
            } | undefined;
        };
        choices: string[];
        from: {
            name: string;
            module: string;
            person: boolean;
            session: string | null;
            place: {
                epic: string | null;
                parts: string[];
                kehikko: string | null;
                space?: string[] | null | undefined;
            };
        };
        replyTo: number | null;
        once: boolean;
        answers: string | null;
        answerItem?: {
            id: string;
            module: string;
        } | undefined;
    };
    code: (id: string) => Promise<string>;
    item: (id: string) => string;
    both(): Promise<void>;
    savedChoice(): Promise<{
        answers: string;
        answerItem: {
            module: string;
            id: string;
        };
        body: string;
        at: string;
        id: number;
        kind: "note" | "report" | "question";
        thread: string | null;
        to: {
            module?: string | undefined;
            session?: {
                module: string;
                session: string;
            } | undefined;
            project?: true | undefined;
            place?: {
                space?: string[] | undefined;
                epic?: string | undefined;
                parts?: string[] | undefined;
                kehikko?: string | undefined;
            } | undefined;
        };
        choices: string[];
        from: {
            name: string;
            module: string;
            person: boolean;
            session: string | null;
            place: {
                epic: string | null;
                parts: string[];
                kehikko: string | null;
                space?: string[] | null | undefined;
            };
        };
        replyTo: number | null;
        once: boolean;
    }>;
    answered(rows: readonly DecisionRow[], outcomes: unknown[], time: number): void;
};
type DecisionCase = Record<'adopted' | 'unrelated' | 'both' | 'inbox' | 'restored' | 'reply' | 'answered' | 'expire' | 'retire' | 'retired', () => unknown>;
export declare function decisionStepsFor<W extends object>(step: (pattern: string, run: StepDefinition<W>['run']) => void, cases: WeakMap<W, DecisionCase>): void;
/** Launch an isolated terminal with a controllable clock and no provider processes. */
export declare function decisionTerminal<Program, Screen>(program: Program, screen: Screen, now: () => number): {
    program: Program & {
        active: () => Promise<{
            known: true;
            active: never[];
        }>;
    };
    spawn: () => {
        pid: number;
        write(): void;
        resize(): void;
        kill(): void;
        onData(): void;
        onExit(): void;
    };
    now: () => number;
    port: () => number;
    doors: () => Promise<never[]>;
    place: () => Promise<null>;
    screen: Screen;
    every: null;
    watchEvery: null;
    meterEvery: null;
};
export declare function askForBranch(token: string, project: string, remember: (token: string, project: string) => unknown, answer: (method: string, path: string, query: URLSearchParams, body: Record<string, unknown>, ticket: null) => Promise<{
    status: number;
} | null>): Promise<{
    status: number;
} | null>;
type HookAnswer = (method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null, ticket: string | null) => Promise<{
    raw?: {
        bytes: unknown;
    } | null;
    status: number;
} | null>;
/** Record what the real context hook allowed to leave the shell, including empty requests. */
export declare function decisionDoor<Server>(answer: HookAnswer, serve: (options: {
    hostname: string;
    port: number;
    fetch(request: Request): Promise<Response>;
}) => Server): {
    server: Server;
    bodies: string[];
    replies: string[];
};
export declare function checkContextHook(expect: Assertions, door: {
    server: {
        port?: number;
        stop(force: boolean): unknown;
    };
    bodies: string[];
    replies: string[];
}, options: {
    code(): Promise<string>;
    prepare(origin: string): void;
    invoke(prompt: string): Promise<number>;
    expected: Record<string, string>;
}): Promise<void>;
/** Persist the third question, deliver an Inbox answer across a restart, and check expiry independently of the record. */
export declare function decisionLifecycle(options: {
    expect: Assertions;
    pair: ReturnType<typeof decisionPair>;
    first: string;
    second: string;
    now(): number;
    advance(ms: number): void;
    branch(): Promise<{
        status: number;
    } | null>;
    restart(recover: boolean): Promise<void>;
    deliver(): Promise<void>;
    receive(message: ReturnType<typeof decisionPair>['message']): void;
    pending(): Promise<readonly DecisionRow[]>;
    rows(): Promise<readonly DecisionRow[]>;
    history(): Decision[];
    chat(prompt: string): unknown;
    flush?(): Promise<unknown>;
    checkRestored?(): Promise<void>;
    beforeRetire?(): Promise<void>;
    checkSaved?(): Promise<void>;
}): {
    adopted(): Promise<void>;
    both: () => Promise<void>;
    inbox(): Promise<void>;
    restored(): Promise<void>;
    answered(): Promise<void>;
    expire(): Promise<void>;
    retire(): Promise<void>;
    retired(): Promise<void>;
};
declare const decisionPlace: () => {
    epic: string;
    parts: string[];
    kehikko: {
        key: string;
    };
};
/** Use a fresh transcript and a real terminal, then keep reading decisions from the persisted session. */
export declare function decisionSession(world: {
    project: string;
    conversation(title: string): string;
}, expect: Assertions, born: (project: string, place: ReturnType<typeof decisionPlace>, session: string, token: null) => {
    ok: boolean;
}, readPlaces: (project: string) => {
    ok: true;
    value: {
        sessions: Record<string, {
            decisions?: Decision[];
        }>;
    };
} | {
    ok: false;
    error: string;
}): {
    session: string;
    project: string;
    history: () => Decision[];
    open: <R extends object>(start: (request: {
        what: "session";
        projectPath: string;
        place: ReturnType<typeof decisionPlace>;
        session: string;
        cols: number;
        rows: number;
    }, viewer: {
        output(): void;
        say(): void;
        close(): void;
    }) => Promise<R>) => Promise<Exclude<R, {
        code: unknown;
    }>>;
};
export declare function askDecision(expect: Assertions, start: () => void, finish: () => void, tell: (event: 'needs-decision', label: string, choices: string[]) => unknown, current: () => string): () => string;
type Message = ReturnType<typeof decisionPair>['message'];
interface QuestionRuns {
    inboxOf(project: string): Promise<readonly (DecisionRow & {
        event?: string | null;
    })[]>;
    tellFinished(token: string, event: 'needs-decision' | 'done', text: string, choices?: string[]): unknown;
    context(event: string, session: string, token: string, text: string): unknown;
    received(token: string, messages: Message[]): void;
    deliver(session: string, text: string, messages: Message[]): boolean;
    heardPrompt(session: string, time: number): void;
    readCutOffs(project: string, force: true): Promise<unknown>;
    know(project: string): void;
}
/** A terminal with context hooks. Replies use the current server even after the initial terminal is gone. */
export declare function contextQuestions(options: {
    expect: Assertions;
    module: string;
    inbox: string;
    session: string;
    project: string;
    token: string;
    event: string;
    signal(event: string): void;
    type(text: string): void;
    current(): string;
    runs(): QuestionRuns;
    first?: string;
    clock: {
        time: number;
    };
    restart(): void;
    history(): Decision[];
    branch: Parameters<typeof decisionLifecycle>[0]['branch'];
}): {
    lifecycle: {
        expect: Assertions;
        pair: {
            message: {
                at: string;
                id: number;
                kind: "note" | "report" | "question";
                body: string;
                thread: string | null;
                to: {
                    module?: string | undefined;
                    session?: {
                        module: string;
                        session: string;
                    } | undefined;
                    project?: true | undefined;
                    place?: {
                        space?: string[] | undefined;
                        epic?: string | undefined;
                        parts?: string[] | undefined;
                        kehikko?: string | undefined;
                    } | undefined;
                };
                choices: string[];
                from: {
                    name: string;
                    module: string;
                    person: boolean;
                    session: string | null;
                    place: {
                        epic: string | null;
                        parts: string[];
                        kehikko: string | null;
                        space?: string[] | null | undefined;
                    };
                };
                replyTo: number | null;
                once: boolean;
                answers: string | null;
                answerItem?: {
                    id: string;
                    module: string;
                } | undefined;
            };
            code: (id: string) => Promise<string>;
            item: (id: string) => string;
            both(): Promise<void>;
            savedChoice(): Promise<{
                answers: string;
                answerItem: {
                    module: string;
                    id: string;
                };
                body: string;
                at: string;
                id: number;
                kind: "note" | "report" | "question";
                thread: string | null;
                to: {
                    module?: string | undefined;
                    session?: {
                        module: string;
                        session: string;
                    } | undefined;
                    project?: true | undefined;
                    place?: {
                        space?: string[] | undefined;
                        epic?: string | undefined;
                        parts?: string[] | undefined;
                        kehikko?: string | undefined;
                    } | undefined;
                };
                choices: string[];
                from: {
                    name: string;
                    module: string;
                    person: boolean;
                    session: string | null;
                    place: {
                        epic: string | null;
                        parts: string[];
                        kehikko: string | null;
                        space?: string[] | null | undefined;
                    };
                };
                replyTo: number | null;
                once: boolean;
            }>;
            answered(rows: readonly DecisionRow[], outcomes: unknown[], time: number): void;
        };
        first: string;
        second: string;
        chat: (text: string) => unknown;
        pending: () => Promise<(DecisionRow & {
            event?: string | null;
        })[]>;
        history: () => Decision[];
        branch: () => Promise<{
            status: number;
        } | null>;
        rows: () => Promise<readonly (DecisionRow & {
            event?: string | null;
        })[]>;
        now: () => number;
        advance: (ms: number) => void;
        restart(recover: boolean): Promise<void>;
        deliver(): Promise<void>;
        receive: (reply: Message) => void;
    };
    unrelated: (includeReport?: boolean) => Promise<void>;
    first: string;
    second: string;
    pending: () => Promise<(DecisionRow & {
        event?: string | null;
    })[]>;
    message: {
        at: string;
        id: number;
        kind: "note" | "report" | "question";
        body: string;
        thread: string | null;
        to: {
            module?: string | undefined;
            session?: {
                module: string;
                session: string;
            } | undefined;
            project?: true | undefined;
            place?: {
                space?: string[] | undefined;
                epic?: string | undefined;
                parts?: string[] | undefined;
                kehikko?: string | undefined;
            } | undefined;
        };
        choices: string[];
        from: {
            name: string;
            module: string;
            person: boolean;
            session: string | null;
            place: {
                epic: string | null;
                parts: string[];
                kehikko: string | null;
                space?: string[] | null | undefined;
            };
        };
        replyTo: number | null;
        once: boolean;
        answers: string | null;
        answerItem?: {
            id: string;
            module: string;
        } | undefined;
    };
    code: (id: string) => Promise<string>;
    item: (id: string) => string;
    chat: (text: string) => unknown;
};
export declare function prepareContextHook(project: string, token: string, source: string, tools: {
    join(...paths: string[]): string;
    copyFileSync(from: string, to: string): void;
    mkdirSync(path: string): unknown;
    writeFileSync(path: string, value: string): void;
}): {
    hook: string;
    prepare(origin: string): void;
};
/** Recreating the server must preserve the test clock and reopen only when recovery is requested. */
export declare function openQuestions<R extends {
    open: Parameters<ReturnType<typeof decisionSession>['open']>[0];
}>(session: ReturnType<typeof decisionSession>, create: (now: () => number) => R): Promise<{
    clock: {
        time: number;
    };
    make: () => R;
    initial: R;
    live: Awaited<Exclude<Awaited<ReturnType<R["open"]>>, {
        code: unknown;
    }>>;
    session: string;
    project: string;
    history: () => Decision[];
    open: <R_1 extends object>(start: (request: {
        what: "session";
        projectPath: string;
        place: ReturnType<typeof decisionPlace>;
        session: string;
        cols: number;
        rows: number;
    }, viewer: {
        output(): void;
        say(): void;
        close(): void;
    }) => Promise<R_1>) => Promise<Exclude<R_1, {
        code: unknown;
    }>>;
}>;
export declare function promptHook(session: string, project: string, second: string, execute: (input: string) => Promise<number>): {
    invoke(prompt: string): Promise<number>;
    expected: {
        session_id: string;
        prompt: string;
    };
};
/** A prompt addressed to the second of two identical questions goes through the real shell and HTTP door. */
export declare function replyThroughShell(options: {
    expect: Assertions;
    token: string;
    project: string;
    session: string;
    second: string;
    source: string;
    code(id: string): Promise<string>;
    rememberPlaced(token: string, project: string): unknown;
    decisionDoor(): Parameters<typeof checkContextHook>[1];
    execute(hook: string, input: string): Promise<number>;
} & Parameters<typeof prepareContextHook>[3]): Promise<void>;
export {};
