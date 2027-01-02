import { type SpaceHerePrefix } from '../../page/space-here.js';
/** Check the shared declarations and served text with the provider's invocation and transport. */
export declare function checkSpaceHereSkills(names: readonly string[] | undefined, skillAt: (path: string) => {
    name: string;
    text: string;
} | null, prefix: SpaceHerePrefix, transport: string): void;
/** Check the installed commands' invocation policy and release the isolated session kit. */
export declare function checkSpaceHereInstallation<Kit extends {
    skills: readonly {
        name: string;
        implicit?: boolean;
    }[];
}>(open: (base: string) => Promise<Kit>, close: (kit: Kit, base: string) => void): Promise<void>;
