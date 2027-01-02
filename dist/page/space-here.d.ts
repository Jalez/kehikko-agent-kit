export declare const SPACE_HERE = "space-here";
export declare const LEGACY_SPACE_HERE = "kehikot-here";
export type SpaceHerePrefix = '/' | '$';
/** What the person types or copies in this program. */
export declare function spaceHereCommand(prefix: SpaceHerePrefix): string;
/** Empty-state text for both the module's own footer and the host-drawn footer. */
export declare function spaceHereEmpty(program: string, prefix: SpaceHerePrefix): string;
