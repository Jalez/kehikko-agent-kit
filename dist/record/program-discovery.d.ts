import type { Found } from '../run/program-types.js';
export declare function runnable(file: string): boolean;
export declare function findProgram(binary: string, env: NodeJS.ProcessEnv, usual: string[], npm?: {
    prefix(env: NodeJS.ProcessEnv): string | null;
    native(file: string): string;
}): Found;
/** One cache per provider. A failed lookup is cached for the same five seconds. */
export declare function npmPrefixLookup(home: (env: NodeJS.ProcessEnv) => string, installPath: (env: NodeJS.ProcessEnv) => string, personEnv: (env: NodeJS.ProcessEnv) => NodeJS.ProcessEnv, run: (args: string[], options: {
    env: NodeJS.ProcessEnv;
    timeout: number;
    encoding: 'utf8';
    stdio: ['ignore', 'pipe', 'ignore'];
}) => string): (env: NodeJS.ProcessEnv) => string | null;
/** The module supplies the process launcher. Only a successful probe yields an answer. */
export declare function helpProbe(run: (args: string[], options: {
    timeout: number;
    maxBuffer: number;
    env?: NodeJS.ProcessEnv;
    cwd?: string;
}, done: (error: unknown, stdout: string) => void) => {
    on(event: 'error', listener: () => void): unknown;
}, stderr: boolean): (file: string, args: readonly string[], env?: NodeJS.ProcessEnv, more?: {
    cwd?: string;
    timeout?: number;
}) => Promise<string>;
/** Drop nested session markers before restoring the module's or first host's launch key. */
export declare function sessionEnvironment(env: NodeJS.ProcessEnv, nested: readonly string[]): NodeJS.ProcessEnv;
export declare function machinePath(root: string | undefined, path: string): string;
export declare function installerPath(env: NodeJS.ProcessEnv, tools: string[]): string;
/** Fall back to the package manager only after trying all ordinary locations. */
export declare function npmDiscovery(binary: string, usualDirs: (env: NodeJS.ProcessEnv) => string[], native: (file: string) => string, home: (env: NodeJS.ProcessEnv) => string, installPath: (env: NodeJS.ProcessEnv) => string, run: Parameters<typeof npmPrefixLookup>[3], current: () => NodeJS.ProcessEnv): {
    npmPrefix: (env?: NodeJS.ProcessEnv) => string | null;
    find: (env?: NodeJS.ProcessEnv) => Found;
};
/** Only finished probes are cached. Concurrent requests each run their own probe. */
export declare function capabilityCache<A>(): (file: string) => {
    known: A | undefined;
    remember: (answer: A) => Map<string, A>;
};
export declare function packagePaths(override: string, resolve: (env: NodeJS.ProcessEnv, path: string) => string): {
    toolDirs: (env: NodeJS.ProcessEnv) => string[];
    installPath: (env: NodeJS.ProcessEnv) => string;
};
