import { isPersonMessage, type AgentMessage, type DeliveryState } from 'kehikot-module-protocol';
import type { LiveState } from './live.js';
/** Where a program's process is: `idle` at its prompt, `waiting` on a question on screen, `busy`, or in a `shell`. */
export type JobStatus = 'idle' | 'busy' | 'waiting' | 'shell';
/** What the program says of a background job no run of the module holds: its state, and its process's status. */
export interface JobSaid {
    state: LiveState | null;
    status?: JobStatus | null;
}
/**
 * Where a conversation no run holds stands for a message (protocol `DeliveryState`): working is `busy`; waiting for
 * the person is `asks`, unless it waits at its prompt on a question it asked in its reply that it was not woken for
 * yet (`decision`, the open question's `at`; `woken`, the `at` it was last woken for); anything else `asleep`.
 */
export declare function asleepState(job: JobSaid | undefined, decision: number | null, woken: number | undefined): DeliveryState;
/** Who a message is from and who it is to: all `answersQuestion` reads of it. */
export type Addressed = Pick<AgentMessage, 'to'> & Parameters<typeof isPersonMessage>[0];
/**
 * Whether a message waiting for a conversation listed only for its question (`answersOnly`: asleep longer than a day,
 * kept for its question alone) may wake it: one to it alone, from the person — or from another conversation, a placed
 * one or one outside Kehikot, while it was not woken for this question yet (`once`). Never a module's notice.
 */
export declare function answersQuestion(message: Addressed, once: boolean): boolean;
/**
 * The one wake per question, in memory, by the conversation's key (its session id). The module's delivery listing
 * calls `relist` when it starts and `state` for each asleep conversation it lists; its `resumeFor` calls `woke` once it
 * has opened one for a message; its `deliveryOf` asks `mayWakeFor` before `answersQuestion`.
 */
export declare class QuestionWakes {
    /** The asleep conversations last listed that keep a question open, by key: their token and the question's `at`. */
    private readonly open;
    /** The question's `at` each conversation was last woken for by a message, by key. */
    private readonly woken;
    /** A new delivery listing: what was listed before is not asleep any more until it is listed again. */
    relist(): void;
    /** List an asleep conversation, with the `at` of the question it keeps open (null for none): its delivery state. */
    state(key: string, token: string, decision: number | null, job: JobSaid | undefined): DeliveryState;
    /** It was opened for a message: woken for the question it keeps open, and not again for the same one. */
    woke(key: string): void;
    /** Whether another conversation's message may still wake the asleep conversation behind `token`: it keeps a question open, and was not woken for it yet. */
    mayWakeFor(token: string): boolean;
}
