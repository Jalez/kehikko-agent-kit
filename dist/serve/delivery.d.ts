import { type AgentMessage } from 'kehikot-module-protocol';
import { askHost, type DeliverySession } from 'kehikot-module-protocol/serve';
export type Submission = 'submitted' | 'unknown';
export type ReportSubmission = (result: Submission) => void;
/** False means refused before writing. An exception cannot prove that nothing was typed. */
export declare function submission(start: (report: ReportSubmission) => boolean | Promise<boolean>): Promise<Submission | 'rejected'>;
type Writer = (key: string, text: string, messages: readonly AgentMessage[]) => boolean | Promise<boolean>;
type DurableWriter = (...args: [...Parameters<Writer>, ReportSubmission]) => ReturnType<Writer>;
export type DeliveryRuns = {
    deliverySessions(): DeliverySession[];
    answersOnly: ReadonlySet<string>;
    wakes: {
        mayWakeFor(token: string): boolean;
    };
} & ({
    durable: true;
    deliver: DurableWriter;
    resumeFor: DurableWriter;
} | {
    durable: false;
    deliver: Writer;
    resumeFor: Writer;
});
export declare function deliveryOf(module: string, runs: DeliveryRuns, log?: (line: string) => void, sessions?: () => DeliverySession[], asker?: typeof askHost, now?: () => number): import("kehikot-module-protocol/serve").MessageDelivery;
/** How long one listing of the sessions serves every project's delivery: the looks of one moment read the files once. */
export declare const LISTED_FOR_MS = 250;
/** One project's delivery, as `deliveriesOf` drives it. */
export interface ProjectDelivery {
    tick(sessions?: readonly string[]): Promise<number>;
    look(): Promise<number>;
}
/**
 * Delivery, one loop per project (#548). The host knocks with the project whose messages changed
 * (`agent.delivery`, `{ project }`); one loop for every session made each knock ask the host about
 * every session in every project (`messages.read`, and the host's check of this server behind each),
 * and nearly every answer was the one before. Now a knock looks at that project's sessions only; each
 * loop keeps its own safety interval, and one timer looks at every project together, so the looks of
 * one moment share one listing of the sessions. A project's loop may resume up to its own limit of
 * conversations a minute. `make` builds a project's loop from the
 * sessions it is to look at (`deliveryOf` with those).
 */
export declare function deliveriesOf(list: () => DeliverySession[], projectOf: (key: string) => string | undefined, make: (sessions: () => DeliverySession[]) => ProjectDelivery, options?: {
    now?: () => number;
    rootOf?: (path: string) => string;
}): {
    /**
     * A knock: the project's sessions are asked about now — only those it names (`sessions`, protocol 2.162.0), else
     * every one. Without a project (an older host): every project's.
     */
    tick(project?: string, sessions?: readonly string[]): Promise<number>;
    look: () => Promise<number>;
    start(): void;
    stop(): void;
    /** The projects that have a loop, for tests. */
    projects: () => string[];
};
import type { QuestionWakes, JobSaid } from './answer-wake.js';
import type { DeliveryState } from 'kehikot-module-protocol';
interface DeliveryRun {
    what: string;
    ended: boolean;
    rested: boolean;
    id: string;
    settled: string | null;
    projectPath: string;
    token: string | null;
    joined: unknown;
    owned: boolean;
}
interface RecordedSession {
    token?: string;
    ignored?: unknown;
    added: string;
    lastActive?: string | null;
    decision?: {
        at: number;
    };
    background?: boolean;
}
/** Reserve every live identity before testing eligibility. A refused run must never
 * reappear as an asleep conversation under an alias. */
export declare function deliverySessions<R extends DeliveryRun, P extends {
    sessions: Record<string, RecordedSession>;
}, A>(port: {
    runs: Iterable<R>;
    held: Set<string>;
    reserve?(run: R, held: Set<string>): void;
    eligible(run: R, key: string): boolean;
    listed?(key: string, project: string): void;
    state(run: R): DeliveryState;
    wakeHeld?(run: R): boolean;
    settings(project: string): {
        wakeOnMessages: boolean;
        actOnMessages: boolean;
    };
    projects: Iterable<string>;
    read(project: string): {
        ok: true;
        value: P;
    } | {
        ok: false;
    };
    place(record: P, id: string): A | null;
    asleep: {
        clear(): void;
    };
    remember(id: string, project: string, at: A, entry: RecordedSession): void;
    answersOnly: Set<string>;
    wakes: QuestionWakes;
    unviewed: ReadonlyMap<string, JobSaid>;
    since(): number;
}): DeliverySession[];
export {};
