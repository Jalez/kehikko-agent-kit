import { type Places as ProjectPlaces, type Result } from './model.js';
/** One module's synchronous record and settings. Only an explicit ENOENT counts
 * as missing for modules using strict reads, including directory checks. */
export declare function recordStorage<Places extends ProjectPlaces, Settings extends object>({ ID, IGNORE, empty, tidy, DEFAULTS, settingsOf, refusedFolders, strict, }: {
    ID: string;
    IGNORE: string;
    empty: () => Places;
    tidy: (raw: unknown) => Places;
    DEFAULTS: Settings;
    settingsOf: (raw: unknown) => Settings;
    refusedFolders: (raw: unknown) => string[];
    strict?: {
        blocked: string;
        check: string;
        create: string;
        save: string;
    };
}): {
    readPlaces: (projectPath: string | null | undefined) => Result<Places>;
    readSettings: (projectPath: string | null | undefined) => Settings;
    readRefusedFolders: (projectPath: string | null | undefined) => string[];
    writeSettings: (projectPath: string | null | undefined, settings: Partial<Settings>) => Result<Settings>;
    flushRecord: () => void;
    recordParses: {
        readonly count: number;
    };
    change: (projectPath: string | null | undefined, edit: (places: Places) => void | boolean, durable?: boolean) => Result<Places>;
    projectRoot: (projectPath: string | null | undefined) => Result<string>;
};
/** The default project-local ignore file. Keep the module's explanation and line breaks verbatim. */
export declare function recordIgnore(program: string, description: string): string;
/** Fail closed when the attachment record cannot be read or saved. */
export declare function strictRecord(program: string): {
    blocked: string;
    check: string;
    create: string;
    save: string;
};
