import { type SpaceHerePrefix } from '../../page/space-here.js';
type Expect = (value: unknown) => {
    toEqual(expected: unknown): void;
    toBe(expected: unknown): void;
    toContain(expected: string): void;
    not: {
        toContain(expected: string): void;
    };
};
/** Check the shared declarations and served text with the provider's invocation and transport. */
export declare function checkSpaceHereSkills(expect: Expect, names: readonly string[] | undefined, skillAt: (path: string) => {
    name: string;
    text: string;
} | null, prefix: SpaceHerePrefix, transport: string): void;
/** Check the installed commands' invocation policy and release the isolated session kit. */
export declare function checkSpaceHereInstallation<Kit extends {
    skills: readonly {
        name: string;
        implicit?: boolean;
    }[];
}>(expect: Expect, root: string, open: (base: string) => Promise<Kit>, close: (kit: Kit, base: string) => void): Promise<void>;
export {};
