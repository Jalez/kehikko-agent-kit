import type { Before, RunOptions } from 'kehikot-module-protocol/run';
import { registerAt } from 'kehikot-module-protocol/serve';
type Log = (line: string) => void;
type Module = {
    ID: string;
    PREFERRED_PORT: number;
};
/** Registration is an explicit action, separate from starting the server. */
export declare function registerModule({ ID, PREFERRED_PORT }: Module, dir: string, port?: string, write?: typeof registerAt, log?: Log): void;
type Options = RunOptions;
interface Doors extends Pick<Options, 'answer' | 'stream' | 'ours'> {
    MANIFEST: Options['manifest'];
    BUILD: Options['build'];
    TICKET: Options['ticket'];
    MOST_READ: Options['maxBodyBytes'];
    servingAt(origin: string): void;
}
/** Keep the host-only handler ahead of ordinary doors. Session callbacks follow
 * the bound port even when the preferred port was occupied. */
export declare function serveModule<T>(run: (options: RunOptions<T>) => Promise<{
    port: number;
}>, dir: string, { ID, PREFERRED_PORT }: Module, doors: Doors, live: {
    sessionSockets(port: () => number, log: Log): {
        sockets: NonNullable<RunOptions<T>['sockets']>;
        listening(port: number): void;
    };
    theRuns(log: Log): {
        endAll(): void;
    };
}, host: (log: Log) => Before, start?: (log: Log) => void): Promise<void>;
export {};
