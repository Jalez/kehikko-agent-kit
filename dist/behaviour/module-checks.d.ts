/** Resolve the installed packages from the consuming module, never from this package.
 * The consumer independently checks the exact tag, peer range and absence of nested dependencies. */
export declare function installedPackages(root: string, join: (...paths: string[]) => string, read: (path: string, encoding: 'utf8') => string, exists: (path: string) => boolean): {
    pin: string | undefined;
    version: string;
    compatibility(satisfies: (version: string, range: string) => boolean): readonly [string, string, boolean];
    nested: () => boolean;
};
type Check = () => void;
type Test = (name: string, run: Check) => unknown;
export declare const packageCases: {
    pin: string;
    peer: string;
    nested: string;
};
/** Compare the JSON representation (omitting undefined properties) and identify advice by row name. */
export declare function declaredRows<H, F, S>(test: Test, equal: (actual: unknown, expected: unknown) => void, file: () => string, rows: readonly {
    name: string;
    header: H;
    footer: F;
    state: S;
}[], advice: (header: H, footer: F, options: {
    state: S;
}) => readonly string[]): void;
/** Only a stand-in installed by a scenario may be discovered. Port 9 refuses host requests. */
export declare function isolatedMachine(scratch: string, env: Record<string, string | undefined>, join: (...paths: string[]) => string, mkdir: (path: string, options: {
    recursive: true;
}) => unknown, prefix: string, runtime?: string): void;
/** A private home and a separate store for programs with a configurable session directory. */
export declare function isolatedHome(scratch: string, env: Record<string, string | undefined>, join: (...paths: string[]) => string, mkdir: (path: string, options: {
    recursive: true;
}) => unknown, key: string, directory: string): void;
export {};
