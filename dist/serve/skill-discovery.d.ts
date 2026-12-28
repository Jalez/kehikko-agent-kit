import { type ProvidingManifest, type EverywhereSkill, type KehikkoSkill } from 'kehikot-module-protocol';
export interface GatherOptions {
    base?: string;
    fetch?: typeof fetch;
    log?: (line: string) => void;
    timeoutMs?: number;
    /** The session's place token: given, the folder also holds `context.sh` and what it needs beside it. */
    token?: string | null;
    registration?: string;
    /** The modules on the session's kehikko by id, as the host lists them: those with no MCP door meet a skill's needs too. */
    present?: readonly string[];
    /** The skills the host keeps for every conversation (`everywhere`, protocol 2.23.0), or null when it did not say. */
    everywhere?: readonly EverywhereSkill[] | null;
    /**
     * The skills the person wrote for the session's kehikko (protocol 2.53.0), as the host handed them:
     * each written as it is, before any module's, so a name the person chose is theirs.
     */
    kehikkoSkills?: readonly KehikkoSkill[] | null;
    /** What `guard.sh` prints when Kehikot does not answer (`unguardedHook`): written beside the token. Absent: the script's own words. */
    unguarded?: string | null;
}
export declare function getText(origin: string, path: string, options: GatherOptions): Promise<{
    status: number;
    body: string;
} | null>;
export declare function moduleSkills(doors: readonly {
    module: string;
    url: string;
}[], options: GatherOptions, log: (line: string) => void, self: ProvidingManifest, name: string, prefix: string): Promise<{
    gathered: (never[] | {
        module: string;
        skill: {
            name: string;
            summary: string;
            version: string;
            needs?: import("kehikot-module-protocol").SkillNeed[] | undefined;
            starts?: true | undefined;
        };
        text: string;
    }[])[];
    nameOf: (id: string) => string;
    unmet: string[];
}>;
export interface SkillSource {
    name: string;
    description: string;
    implicit: boolean;
    module: string;
    by: string;
}
export interface GatheredSkill<S> {
    skill: S;
    module: string;
    by: string;
}
/** A saved remote skill may only be read from a local module. */
export declare function savedSkill(one: EverywhereSkill, options: GatherOptions, log: (line: string) => void, prefix: string, failure: string): Promise<{
    one: {
        name: string;
        module: string;
        version: string;
        origin: string;
    };
    text: null;
} | {
    one: {
        name: string;
        module: string;
        version: string;
        origin: string;
    };
    text: string;
}>;
export declare function includeSavedSkills(texts: readonly {
    one: EverywhereSkill;
    text: string | null;
}[], take: (name: string, skill: {
    text: string;
    module: string;
    by: string;
}) => void, nameOf: (module: string) => string): void;
