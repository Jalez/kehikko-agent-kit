import type { ToolPhase } from 'kehikot-module-protocol';
import type { ToolReporter } from 'kehikot-module-protocol/serve';
/**
 * When each session last called a tool, for the host (protocol 2.192.0, `sessions.tools`): how it tells a quiet turn from a
 * stalled one. Said from the hooks the module already has; none is added for it, and how often it is sent is the protocol's
 * (`toolReporter`). Only guarded tools are heard before they run, so `post` does not say that nothing runs.
 *
 * No call ids: a call that was refused or failed may never be said to be over, and an id kept for it would leave the
 * session in that call. The latest word counts.
 */
export declare class ToolCalls {
    private readonly reporter;
    /** Sessions whose last word is that a call is about to run. */
    private readonly open;
    /** `reporter` is null with no host to tell. */
    constructor(reporter: ToolReporter | null);
    note(token: string, phase: ToolPhase): void;
    /** The turn is over, and with it a call nobody said the end of. With none open nothing is said: the last call stands. */
    turnOver(token: string): void;
    stop(): void;
}
