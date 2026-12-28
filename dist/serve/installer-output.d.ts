export declare function installerOutput(escapes: RegExp): {
    plain: (output: string) => string;
    deniedWrite: (output: string) => boolean;
};
export declare function installLine<T extends {
    line: string;
}>(line: string | undefined, chosen: T): T;
export declare function installer<T extends {
    line: string;
}>(defaults: () => NodeJS.ProcessEnv, override: string, choose: (env: NodeJS.ProcessEnv) => T, path: (env: NodeJS.ProcessEnv) => string): {
    install(env?: NodeJS.ProcessEnv): T;
    installEnvironment(env?: NodeJS.ProcessEnv): {
        PATH: string;
        NODE_ENV?: string;
        TZ?: string;
    };
};
