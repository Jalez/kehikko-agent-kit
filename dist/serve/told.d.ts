import { type TurnKind } from 'kehikot-module-protocol';
/** Where what was told stands: in the person's Inbox now, kept until a page of the project is next open in Kehikot, or recorded nowhere. */
export type Standing = 'now' | 'kept' | 'nowhere';
/**
 * Where a conversation is, for what the person does with its question (`answerWay` in live.ts). Since
 * protocol 2.120.0 the Inbox notifies and the person answers in the conversation itself; nothing is
 * typed in for them. Which of these it is only changes where "here" is:
 *
 *  - `typed`, `copy`, `waits`: it is open in Kehikot's terminal (or a copy of it is).
 *  - `elsewhere`, `elsewhere-waits`: it runs in a process this module does not run.
 *  - `unreachable`: it belongs to no place, so the Inbox cannot point at it.
 */
export type AnswerWay = 'typed' | 'copy' | 'waits' | 'elsewhere' | 'elsewhere-waits' | 'unreachable';
/** A decision the person is notified of: `turn-end`, when this turn ends; otherwise as it stands already. */
export declare function decisionReply(question: string, told: Standing | 'turn-end', way: AnswerWay): string;
/**
 * Done, or research, from a conversation whose turns' ends are not heard here. `state`: the Inbox shows
 * the conversation by what it is doing, and that line stands instead of the words said.
 */
export declare function endReply(kind: TurnKind, told: Standing | 'state'): string;
