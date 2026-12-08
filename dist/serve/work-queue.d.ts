import { type ServiceProvider, type WorkQueue } from 'kehikot-module-protocol';
/**
 * The work queue on this computer, as the host names it (protocol 2.81.0, `services.find` for
 * `work.queue`): whichever module provides it, by the words of its own descriptor. This module never
 * names a queue of its own accord — with none provided, nothing it says mentions one.
 *
 * Asked again when what was found is older than `WORK_QUEUE_FRESH_MS`, never twice at once. No answer
 * keeps what was found before; an answer of none forgets it. The last one found is kept on disk too,
 * so a process that starts while the host is still away still knows it for the note after a restart.
 * Where it is kept is the module's (`KeptWorkQueue`): this file reads and writes nothing itself.
 */
/** Where the module keeps the last work queue found: read once at start, written when it changes. Never throws. */
export interface KeptWorkQueue {
    read(): WorkQueue | null;
    write(queue: WorkQueue | null): void;
}
/** Asks the host who provides `work.queue`: the providers, `[]` for none, null when no host answered. The module asks (`services.find`). */
export type FindProviders = () => Promise<readonly ServiceProvider[] | null>;
/** How long a work queue found is used before the host is asked again. */
export declare const WORK_QUEUE_FRESH_MS: number;
export declare class WorkQueueLookup {
    private readonly find;
    private readonly kept;
    private readonly now;
    private queue;
    private at;
    private asking;
    private readonly listeners;
    constructor(find: FindProviders, kept?: KeptWorkQueue | null, now?: () => number);
    /** The work queue as last found, without waiting; asked again in the background when that is old. */
    current(): WorkQueue | null;
    /** The work queue, asked again first when what was found is old. Never throws. */
    fresh(): Promise<WorkQueue | null>;
    /** Called when the work queue found changes. */
    onChange(listener: (queue: WorkQueue | null) => void): () => void;
    private stale;
    private ask;
}
/** A kept work queue as read back (JSON already parsed), or null for anything that is not one. */
export declare function readWorkQueue(raw: unknown): WorkQueue | null;
/** Where a command goes in what an agent is told. */
export declare const SOME_COMMAND = "<command>";
/** The queue's line for heavy work, a placeholder where the command goes: its test line, else the first kind it takes. */
export declare function heavyRunLine(queue: WorkQueue): string;
/** How to run heavy work through the queue from the shell, in one sentence from its descriptor. */
export declare function shellQueueSaid(queue: WorkQueue): string;
/**
 * The one note a session is told at its first prompt after a restart: the tools may be gone, the
 * shell path for heavy work when a work queue is provided, and `reconnect` — how the person brings
 * the tools back in this agent's CLI, or null where it has no way.
 */
export declare function restartNote(queue: WorkQueue | null, reconnect: string | null): string;
/** What an agent is told when Kehikot did not answer its guard hook and the call ran unguarded. */
export declare function unguardedSaid(queue: WorkQueue | null, what?: string): string;
