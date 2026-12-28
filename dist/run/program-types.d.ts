import type { Top } from '../serve/top.js';
/** Common program contract. Providers extend the capabilities and recorded metadata they actually support. */
export interface Found {
    file: string | null;
    looked: string[];
    usual: string[];
}
export interface Able {
    ok: boolean;
    missing: string | null;
    tells: boolean;
    lists: boolean;
    names?: boolean;
    configures?: boolean;
    plugins?: boolean;
    backgrounds?: boolean;
    reads?: boolean;
}
export interface Active {
    session: string;
    kind: 'background' | 'interactive' | 'other';
    called: string;
    handle: string | null;
    pid: number | null;
    cwd: string;
    startedAt: number | null;
    name: string;
    state?: State | null;
    status?: ActiveStatus | null;
}
export interface Recorded {
    id: string;
    label: string;
    firstPrompt?: string;
    lastPrompt?: string;
    prs?: {
        number: number;
        url: string;
    }[];
    next?: string[];
    lastActive: number;
}
export interface Install {
    line: string;
    lands: string;
    source: string;
    checked: string;
}
export interface Program<Able, Recorded> {
    name: string;
    binary: string;
    supports(file: string): Promise<Able>;
    newId(): string;
    isId(id: string): boolean;
    readOnly?(): string[];
    settled(projectPath: string, id: string, since: number): Promise<string | null>;
    topOf(projectPath: string, id: string): Promise<Top | null>;
    sessions(projectPath: string, also?: readonly string[]): Promise<Recorded[]>;
    install(env?: NodeJS.ProcessEnv): Install;
    environment(env?: NodeJS.ProcessEnv): NodeJS.ProcessEnv;
    signal(event: string): State | null;
    escapedEnter?: true;
    active(file: string, env?: NodeJS.ProcessEnv): Promise<Running>;
}
export type Backgrounded = {
    ok: true;
    handle: string;
    active: Active;
} | {
    ok: false;
    why: string;
};
export type ActiveStatus = 'idle' | 'busy' | 'waiting' | 'shell';
export type Running = {
    known: true;
    active: Active[];
} | {
    known: false;
    why: 'too-old' | 'failed';
};
export type State = 'working' | 'needs-you' | 'finished';
export interface HookGroup<HookEvent> {
    event: HookEvent;
    matcher?: string;
    commands: {
        command: string;
        timeout: number;
    }[];
}
