import { type PostingPort } from './posting.js';
type Env = Record<string, string | undefined>;
interface Computer {
    home(): string;
    env(): Env;
    stat(file: string): Promise<{
        isFile(): boolean;
        size: number;
    }>;
    readFile(file: string, encoding: 'utf8'): Promise<string>;
    execFile(command: string, args: string[], options: {
        cwd: string;
        timeout: number;
        maxBuffer: number;
        env: Env;
    }, done: (error: unknown, stdout: string) => void): unknown;
    hostOrigins(env: Env): string[];
    launchKey(env: Env): string | null;
}
/** The module supplies all local I/O. Resolve the host and secret on each judgment. */
export declare function postingFor(io: Computer): (vars: PostingPort["vars"], env?: Env, ask?: typeof fetch) => PostingPort;
export declare function saidVars(query: URLSearchParams): Record<string, string>;
export declare function folderResolver(join: (base: string, path: string) => string): (args: Record<string, unknown>, cwd: string | null) => string | null;
export {};
