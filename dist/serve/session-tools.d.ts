import type { CutKind } from '../record/model.js';
import { type sessionListing, type SessionRun, type Transcript, type MeterReading, type Registry, type Source } from './session-listing.js';
import type { AgentMessage, DoorPlace } from 'kehikot-module-protocol';
import { type Reply } from 'kehikot-module-protocol/serve';
export interface Rpc {
    id?: number | string;
    method?: string;
    params?: {
        name?: string;
        arguments?: Record<string, unknown>;
    };
}
type Tell = (token: string, kind: string, label: string, choices?: string[]) => string | null;
interface ConversationTools {
    tellFinished: Tell;
    tellAdopted: Tell;
    tellVouched(token: string, kind: string, label: string, place: DoorPlace, choices?: string[]): string | null;
    toldNothing(token: string | null, vouched: 'no' | 'another module’s' | 'this module’s'): void;
    actsOnMessages(token: string): boolean;
    received(token: string, messages: readonly AgentMessage[]): void;
}
export declare function sessionTools<R extends SessionRun, D extends Transcript, C extends MeterReading, Runs extends Registry<R, C> & ConversationTools, Program extends Source<D>, K extends CutKind>(view: ReturnType<typeof sessionListing<R, D, C, Runs, Program, K>>, theRuns: () => Runs, { ID, VERSION }: {
    ID: string;
    VERSION: string;
}, { ok, MANIFEST }: {
    ok(body: unknown): Reply;
    MANIFEST: {
        mcp?: {
            about?: string;
        };
    };
}, WHERE: string, policy: {
    /** Discovery is delegated only when both origins match. */
    messaging?: {
        host: string | undefined;
        door: string | undefined;
    };
    adopt: string;
    details: string;
    reportsWaiting?: boolean;
    moduleName?: string;
    command?: string;
    opens?: string;
    /** Checks calls only, both tool methods, or every request after initialization and notifications.
     * A null guard means the provider does not implement a switched-terminal check here. */
    guard: {
        scope: 'call' | 'tools' | 'all';
        blocked(token: string): boolean;
        message: string;
    } | null;
    note?: (token: string | null, success: boolean) => string | null | undefined;
}): (rpc: Rpc, token?: string | null) => Promise<Reply>;
export {};
