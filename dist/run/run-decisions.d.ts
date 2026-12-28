import type { AgentMessage, TurnEnd } from 'kehikot-module-protocol';
import type { DecisionRecord } from './decisions.js';
type Question = TurnEnd & {
    at: number;
    id: string;
};
export interface DecisionRun {
    projectPath: string;
    settled: string | null;
    decision: Question | null;
    unfiled?: Question[];
}
export interface DecisionPort {
    module: string;
    now(): number;
    changed(): void;
    /** Only a verified owner. Return nothing for a switched terminal. */
    owner(token: string): {
        project: string;
        session: string;
    } | undefined;
    resolve(project: string, session: string, edit: (entry: DecisionRecord) => boolean): void;
    keepDecision(project: string, session: string, question: Question): void;
}
export declare class RunDecisions {
    private readonly port;
    constructor(port: DecisionPort);
    received(token: string, messages: readonly AgentMessage[]): void;
    command(project: string, session: string, command: string): void;
    askDecision(run: DecisionRun, end: TurnEnd): string;
    fileQuestions(run: DecisionRun): void;
}
export {};
