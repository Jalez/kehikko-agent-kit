import { sessionNotes, subagentNotes, type PlacedGuard, type NotesPlace } from 'kehikot-module-protocol';
import type { NamedPlace } from '../run/place.js';
import type { Places, Result } from './model.js';
import type { DoorsAsked, HostPlace } from '../serve/host-place.js';
/** Only names belonging to the same place can be inherited from the launch. */
export declare function named<P extends Places>(key: string, places: P, started: NamedPlace, placeAt: (places: P, key: string) => NamedPlace | null, placeKey: (place: NamedPlace) => string): NamedPlace | null;
export declare function notesPlace(projectPath: string, place: NamedPlace): NotesPlace;
/** Resolve the issued token before consulting the provider's current filing policy. */
export declare function whereNow<Started extends {
    projectPath: string;
}>(session: string, token: string, needs: {
    startedOf(token: string): Started | null;
}, projectRoot: (path: string) => Result<string>, currentPlace: (path: string, session: string, started: Started) => NamedPlace | null): {
    projectPath: string;
    started: Started;
    place: NamedPlace;
    kehikko: string | null;
} | null;
/** The main conversation alone receives messages and notices. */
export declare function conversationNotes(input: {
    projectPath: string;
    session: string;
    token: string;
    needs: {
        doorsOf(token: string): string[] | null;
    };
    SELF: Parameters<typeof sessionNotes>[0]['self'];
    place: NamedPlace | null;
    key: string | null;
    kehikko: string | null;
    answer: HostPlace | null;
    hostDoor: string | null;
    readSettings: (path: string) => {
        actOnMessages: boolean;
    };
    held: () => string[] | null;
    event: string;
    told: Parameters<typeof sessionNotes>[2];
}): {
    text: string | null;
    kind: "start" | "change" | null;
    told: import("kehikot-module-protocol").NotesTold;
};
interface Host {
    host(asked: DoorsAsked): Promise<HostPlace | null>;
}
export declare function checkedEvent<E extends string>(asked: {
    event: string;
    session: string;
    token: string | null;
}, events: readonly E[], program: {
    isId(id: string): boolean;
}, pattern: RegExp): {
    event: E;
    session: string;
    token: string;
} | null;
export declare function mainContext(projectPath: string, projectId: string | null, token: string, needs: Host, place: NamedPlace | null, placeKey: (place: NamedPlace) => string): Promise<{
    place: NamedPlace | null;
    key: string | null;
    kehikko: string | null;
    answer: HostPlace | null;
    hostDoor: string | null;
}>;
export declare function childNotes(projectPath: string, place: NamedPlace, unread: boolean, answer: HostPlace | null, SELF: Parameters<typeof subagentNotes>[0]['self'], held: () => string[] | null, history: () => Parameters<typeof subagentNotes>[2]): string | null;
export interface EditFiles {
    home: string | null;
    checkoutOf(path: string): 'main' | 'linked' | null;
}
export interface GuardCache {
    keptGuards(token: string): {
        at: number;
        guards: PlacedGuard[];
    } | null;
    keepGuards(token: string, guards: PlacedGuard[]): void;
    now?(): number;
}
/** A guard lookup never consumes the session's unread messages. Null means no reliable decision. */
export declare function sessionGuards(token: string, needs: GuardCache & Host, freshMs: number, locate: () => {
    projectPath: string;
    started: {
        projectId: string | null;
    };
    kehikko: string | null;
} | null): Promise<{
    name: string;
    module: string;
    guard: {
        id: string;
        why: string;
        action: "rewrite" | "deny";
        tool: "shell" | "edit";
        match: {
            commands: string[];
            scripts?: string[] | undefined;
            paths?: string[] | undefined;
            checkouts?: "main"[] | undefined;
        };
        rewrite?: string | undefined;
        allow?: string[] | undefined;
        allowPaths?: string[] | undefined;
    };
}[] | null>;
export declare function launchOf<S extends {
    projectPath: string;
}>(token: string, needs: {
    startedOf(token: string): S | null;
}, projectRoot: (path: string) => Result<string>): {
    started: S;
    projectPath: string;
} | null;
export declare function childContext(needs: Host, token: string, where: {
    projectPath: string;
    started: {
        projectId: string | null;
    };
    kehikko: string | null;
}): Promise<HostPlace | null>;
export declare function filedPlace<P extends Places>(places: P | null, session: string, started: NamedPlace, homeOf: (places: P, session: string) => string | null, named: (key: string, places: P, started: NamedPlace) => NamedPlace | null): NamedPlace | null;
export declare function retryFiling<P extends Places>(read: Result<P>, session: string, left: number, needs: {
    later?(run: () => void, ms: number): void;
}, homeOf: (places: P, session: string) => string | null, again: () => Promise<void>, delay: number): void;
/** A token already assigned to a conversation is never handed to its replacement. */
export declare function fileConversation<P extends Places>(input: {
    projectPath: string;
    place: NamedPlace;
    said: string;
    token: string;
    read: Result<P>;
    settled(): Promise<string | null>;
    current(): boolean;
    homeOf(places: P, session: string): string | null;
    isPlaceless(places: P, session: string): boolean;
    needs: {
        log(line: string): void;
        told(path: string, assigned: {
            key: string;
            session: string;
        }): void;
    };
    byToken(places: P, token: string): unknown;
    placeKey(place: NamedPlace): string;
    born(path: string, place: NamedPlace, session: string, token: string | null, about: {
        placeless?: true;
    }): Result<unknown>;
    placeless(): boolean;
    prefix: string;
    command: string;
}): Promise<boolean>;
export declare function contextRequest<E extends string, S extends {
    projectPath: string;
}>(asked: {
    event: string;
    session: string;
    token: string | null;
}, events: readonly E[], needs: {
    program: {
        isId(id: string): boolean;
    };
    startedOf(token: string): S | null;
    between?: {
        due(token: string, projectPath: string): boolean;
    };
}, pattern: RegExp, projectRoot: (path: string) => Result<string>): {
    child: true;
    event: E;
    session: string;
    token: string;
} | {
    child: false;
    started: S;
    projectPath: string;
    event: E;
    session: string;
    token: string;
} | null;
export {};
