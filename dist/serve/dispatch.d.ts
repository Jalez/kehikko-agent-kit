import { type Manifest, type ModuleSkill } from 'kehikot-module-protocol';
import { deliveryReply, settingsDoor, type Answer, type Reply, type Stream } from 'kehikot-module-protocol/serve';
import { type SessionDoors } from './session-doors.js';
import { type DeletePort } from './delete-extra.js';
type Body = Record<string, unknown> | null;
type Result<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    error: string;
};
type Root = (project: string | null) => Result<string>;
type Hook = (query: URLSearchParams, body: Body, ticket: string | null) => Promise<Reply>;
interface Feed {
    project: string | null;
    notices: boolean;
    state(value: unknown): void;
    notice(value: unknown): void;
    activity(items: unknown): void;
    sessions(project: string, assigned?: object | null): void;
    context(value: unknown): void;
}
interface Dispatch extends SessionDoors {
    ID: string;
    VERSION: string;
    WHERE: unknown;
    TICKET: string;
    PLACE_TOKEN: RegExp;
    DELIVER_PATH: string;
    projectRoot: Root;
    skillAt(path: string): {
        text: string;
    } | null | undefined;
    mcp(request: {
        method: string;
    }, token: string | null): Promise<Reply>;
    settings: Answer;
    primePlaces?(project: string): Promise<unknown>;
    state(report: {
        query: URLSearchParams;
        body: Body;
        ticket: string | null;
        session: string;
        event: string;
        thread: string | null;
        agent: {
            id: string;
            type: string | null;
        } | null;
    }): boolean | 'send-back';
    here: Hook;
    context(query: URLSearchParams, body: Body, ticket: string | null): Promise<unknown>;
    deliver: Parameters<typeof deliveryReply>[2];
    /** Only independently authenticated provider hooks belong here. */
    programDoor?: Answer;
    /** Provider controls behind the page ticket. */
    pageDoor: Answer;
    saidVars(query: URLSearchParams): Record<string, string>;
    listing(project: string, key: string, runs: undefined, program: undefined, id: string | null): Promise<{
        ok: true;
    } | {
        ok: false;
        error: string;
    }>;
    isKehikkoKey(key: unknown): key is string;
    rekey(project: string | null, place: {
        key: string;
        name: string;
        id?: number;
    }): Result<{
        moved: number;
    }>;
    readSettings(project: string): unknown;
    deleteConversation(project: string, key: string, id: string, confirm: boolean, reviewed?: string): Promise<{
        outcome: string;
    }>;
    theRuns(): ReturnType<SessionDoors['theRuns']> & {
        restartEnds(): object;
        recordedPlace(token: string, project: string | null, facts: boolean): Promise<unknown>;
        guard(id: string, ticket: string | null, body: Body, direct: boolean, posts: {
            sure: boolean;
            vars: Record<string, string>;
        }): Promise<unknown>;
        toldFor(project: string | null, session: string): unknown;
        told(project: string): void;
        feeds(page: string): () => void;
        subscribe(feed: Feed): () => void;
    };
}
declare const ok: (body: unknown) => Reply;
declare const bad: (error: string, status?: number) => Reply;
export declare function deleteOther(deletePort: () => DeletePort): Dispatch['deleteConversation'];
type Assigned = {
    key: string;
    session: string;
};
/** Resolve only the provider's own claim. Each provider's here() verifies the conversation and folder. */
export declare function hereDoor<P, S>({ program, here, theRuns, hostCheck, fromRun, vouch, folder }: {
    program: P;
    here(id: string, say: string, needs: {
        program: P;
        showingIn(project: string): S[];
        knownProjects(): string[];
        hostHas(folder: string): Promise<boolean | null>;
        told(project: string, assigned?: Assigned): void;
        vouched?: string | null;
    }, folder?: string): Promise<string>;
    theRuns(): {
        showingIn(project: string): S[];
        knownProjects(): string[];
        told(project: string, assigned?: Assigned): void;
    };
    hostCheck: {
        says(folder: string): Promise<boolean | null>;
    };
    fromRun?(run: string): string | null;
    vouch?(session: string, ticket: string | null): string | null;
    folder?: boolean;
}): Hook;
/** Public metadata, independently vouched host and session calls, then ticketed page controls. */
export declare function dispatch(port: Dispatch): {
    answer: (method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null, ticket: string | null) => Promise<Reply | null>;
    stream: Stream;
};
export declare function projectSettings<S extends object>({ ID, TICKET, SETTINGS, SETTINGS_FILE, projectRoot, hostCheck, readSettings, writeSettings, settingIssue, theRuns, empty, vouch, }: {
    ID: string;
    TICKET: string;
    SETTINGS: Parameters<typeof settingsDoor>[0]['fields'];
    SETTINGS_FILE: string;
    projectRoot: Root;
    hostCheck: {
        has(project: string): Promise<boolean>;
    };
    readSettings(project: string | null): S;
    writeSettings(project: string | null, values: S): Result<S>;
    settingIssue(key: string, value: unknown): string | null;
    theRuns(): {
        settingsSaved(project: string): void;
    };
    empty: string;
    vouch: Parameters<typeof settingsDoor>[0]['vouch'];
}): {
    settings: Answer;
    save: Answer;
};
/** Each server owns its manifest, skill origin and replaceable host checks. */
export declare function doorProtocol(DECLARED: Manifest, { serveFrom, skillDeclarations, isSkillPath }: {
    serveFrom(origin: string): void;
    skillDeclarations(): ModuleSkill[];
    isSkillPath(path: string): boolean;
}): {
    MANIFEST: Manifest;
    servingAt(origin: string): void;
    ours(path: string): boolean;
    MOST_READ: number;
    hostCheck: {
        has(folder: string): Promise<boolean>;
        says(folder: string): Promise<boolean | null>;
    };
    ok: typeof ok;
    bad: typeof bad;
};
export {};
