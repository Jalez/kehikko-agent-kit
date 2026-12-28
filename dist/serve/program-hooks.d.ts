import type { Program, State } from '../run/program-types.js';
import { type Lineage } from './top.js';
export declare const SIGNALS: Record<string, State>;
export declare function sessionIdentity<RecordType>(pattern: RegExp, lineage: (path: string, id: string) => Promise<Lineage | null | undefined>, settled: Program<unknown, RecordType>['settled'], sessions: Program<unknown, RecordType>['sessions']): {
    settled: (projectPath: string, id: string, since: number) => Promise<string | null>;
    sessions: (projectPath: string, also?: readonly string[]) => Promise<RecordType[]>;
    isId: (id: string) => boolean;
    topOf: (path: string, id: string) => Promise<import("./top.js").Top | null>;
};
export declare function sessionAliases(pattern: RegExp, onLearn?: (session: string) => void): {
    learnSession(opened: string, session: string): void;
    learnedSession: (opened: string) => string | null;
};
