import { followNews } from 'kehikot-module-protocol/serve';
/** How often one session is told, at most. */
export declare const FACTS_PUSH_EVERY_MS = 1000;
export interface FactsPushOptions {
    /** Tell the host the session moved. Resolves true when the host took it; false or a throw is a push lost. */
    tell(token: string): Promise<boolean>;
    /** What the host would be answered about the session now, as one string; null when it is not known. Optional. */
    digest?(token: string): string | null;
    everyMs?: number;
    /**
     * Follow the host's news feed and tell every live session again when the host started again. `module` is this
     * module's id; `live()` the tokens of its live sessions now.
     */
    host?: {
        module: string;
        live(): Iterable<string>;
        follow?: typeof followNews;
    };
    /** Injected by the tests. */
    now?: () => number;
    setTimer?: (run: () => void, ms: number) => unknown;
    clearTimer?: (timer: unknown) => void;
    log?: (line: string) => void;
}
/** What a pusher did, for a module's diagnostics and the tests. */
export interface FactsPushState {
    /** Pushes the host took. */
    told: number;
    /** Pushes that failed or the host did not take. */
    lost: number;
    /** Moves skipped: nothing the host would be answered had changed. */
    same: number;
    /** Sessions with a push waiting for its second. */
    waiting: number;
    /** Times the host started again (or its feed missed what it could not replay) and every live session was told. */
    reboots: number;
}
export declare class FactsPush {
    #private;
    private readonly options;
    constructor(options: FactsPushOptions);
    /** The place or facts of this session may have moved: tell the host, at most once a second. */
    moved(token: string | null | undefined, force?: boolean): void;
    /** Tell every one of these sessions once, whatever was told before: at the module's start, or the host's. */
    all(tokens: Iterable<string>): void;
    /** The session ended for good: its last move is told, and nothing is kept of it afterwards. */
    ended(token: string | null | undefined): void;
    state(): FactsPushState;
    stop(): void;
}
