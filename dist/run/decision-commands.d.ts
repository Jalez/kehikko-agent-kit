import { type DecisionRecord } from './decisions.js';
import { type ActivityRow } from './rows.js';
import { type AgentMessage } from 'kehikot-module-protocol';
/** Protocol 2.214 adds the optional item stamp. Older messages cannot close a question. */
type Delivery = AgentMessage & {
    answerItem?: {
        module: string;
        id: string;
    };
};
export declare function chatDecision(record: DecisionRecord, prompt: string, at: number): string | null;
/** Only the host can stamp a person's reply. Never interpret a rendered message or quoted command. */
export declare function inboxDecisions(moduleId: string, record: DecisionRecord, session: string, messages: readonly Delivery[], at: number): boolean;
/** The host needs affirmative evidence to reject a stale snapshot after a reply.
 * Report recent closures without answer text. Never crowd a pending question out. */
export declare function decisionRows(moduleId: string, entry: DecisionRecord, project: string, session: string, place: ActivityRow['place'], now: number): ActivityRow[];
export declare function decisionPriority(row: ActivityRow): number;
export {};
