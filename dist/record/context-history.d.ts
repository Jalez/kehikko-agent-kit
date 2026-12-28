import { conversationNotes } from './context-place.js';
import type { BetweenTools } from '../serve/between-tools.js';
import { type WorkQueue, type BoardTold, type NotesTold, type SpaceNode, type PlacedGuard } from 'kehikot-module-protocol';
import type { NamedPlace } from '../run/place.js';
export interface Started {
    projectPath: string;
    projectId: string | null;
    place: NamedPlace;
    /** A task the host started with no place (Jalez/kehikko#827): filed as listed there, never as its home or own. */
    placeless?: true;
}
export interface HistoryNeeds<Program, Request, Answer> {
    program: Program;
    startedOf(token: string): Started | null;
    host(asked: Request): Promise<Answer | null>;
    doorsOf(token: string): string[] | null;
    toldFile(token: string): string;
    told(projectPath: string, assigned?: {
        key: string;
        session: string;
    }): void;
    log(line: string): void;
    spacesTree?(projectPath: string): Promise<readonly SpaceNode[] | null>;
    kitOf?(token: string): string | null;
    later?(run: () => void, ms: number): void;
    keepGuards?(token: string, guards: PlacedGuard[]): void;
}
export interface PromptNeeds<Program, Request, Answer> extends HistoryNeeds<Program, Request, Answer> {
    current?(): boolean;
    keptGuards?(token: string): {
        at: number;
        guards: PlacedGuard[];
    } | null;
    workQueue?(): Promise<WorkQueue | null>;
    boot?: string;
    between?: BetweenTools;
}
export type ContextEvent = 'SessionStart' | 'UserPromptSubmit' | 'SubagentStart' | 'PostToolUse';
export declare const EVENTS: readonly ContextEvent[];
export interface HookAnswer {
    hookSpecificOutput: {
        hookEventName: ContextEvent;
        additionalContext: string;
    };
}
export declare const FILE_TRIES = 10;
export declare const FILE_EVERY = 500;
export interface Told extends NotesTold {
    said?: Said;
}
/** The words a conversation was told: the last full notes, and each change told at a prompt after them. */
export interface Said {
    start: {
        at: number;
        text: string;
    };
    changes: {
        at: number;
        text: string;
    }[];
}
/** How many changes after the last full notes are kept to show. */
export declare const SAID_CHANGES = 20;
export declare function readTold(file: string): Told | null;
/** A provider may keep the most recent text in memory until its pending write completes. */
export declare function readHistory(read: () => string): Told | null;
/** What a conversation was told of the notice board (the protocol's `BoardTold`): each notice's `rev` by id, the overlaps, the notices it was warned of. Null when none was kept. */
export declare function boardToldOf(raw: unknown): BoardTold | null;
/** What the conversation behind a token was last told, in words, to show the person; null when nothing is kept. */
export declare function toldWords(file: string): Said | null;
export declare function writeTold(file: string, told: Told): void;
/** Only the conversation's own notes enter history. A restart warning is delivered once, separately. */
export declare function deliverContext(input: {
    event: ContextEvent;
    notes: {
        kind: string | null;
        told: NotesTold;
    };
    file: string;
    told: Told | null;
    text: string;
    note: string | null;
    catalog(): string | null;
    current?(): boolean;
}): HookAnswer | null;
/** Read the history and skill list for this token only, then mark the restart for this same session. */
export declare function promptNotes<L>(input: Omit<Parameters<typeof conversationNotes>[0], 'told' | 'held'> & {
    needs: {
        toldFile(token: string): string;
        kitOf?(token: string): string | null;
        boot?: string;
    };
    kitSkills(dir: string): L[];
    held(listed: L[]): string[];
    restartedSince(file: string, boot: string): boolean;
    boot: string;
}): {
    file: string;
    told: Told | null;
    listed: L[] | null;
    notes: {
        text: string | null;
        kind: "start" | "change" | null;
        told: NotesTold;
    };
    restarted: boolean;
};
