import { type SpaceHerePrefix } from '../page/space-here.js';
import { type ModuleSkill } from 'kehikot-module-protocol';
export declare const ORIGIN_SLOT = "{{origin}}";
export declare const VERSION_SLOT = "{{version}}";
/**
 * Where the host's launch key file goes (protocol 2.152.0, `launchSecretFile`): curl
 * reads the key from it into its `Authorization` header (`--variable`/`--expand-header`), so a
 * conversation Kehikot did not start can still reach this module's doors, and the key is never in the
 * skill, in argv, or printed. The file is the host's, 0600; nothing here reads or copies it.
 */
export declare const LAUNCH_KEY_SLOT = "{{launchKey}}";
/** The launch key file of the host this module answers to: the one that started it, else the first it would ask. */
export declare function launchKeyFile(env: Record<string, string | undefined>): string;
export declare function loopbackOrigin(origin: string): string;
interface Templates {
    port: number;
    onOrigin: (origin: string) => void;
    offered: readonly {
        name: string;
        summary: string;
    }[];
    read: (name: string) => string;
    sha256: (text: string) => string;
    launchKey?: () => string;
}
export declare function hereSkill(port: number, summary: string, options: Omit<Templates, 'offered' | 'port'>): {
    servedOrigin: () => string;
    serveFrom: (origin: string) => void;
    skillTemplate: (name: string) => string | null;
    fill: (template: string, origin: string, key?: string | undefined) => {
        text: string;
        version: string;
    };
    skillText: (name: string, origin?: string) => string | null;
    skillDeclarations: (origin?: string) => ModuleSkill[];
    skillAt: (path: string) => {
        name: string;
        text: string;
    } | null;
    isSkillPath: (path: string) => boolean;
};
/**
 * Offer a person-invoked command and its old name using the same provider template.
 * Provider adapters apply their existing invocation policy to both names.
 */
export declare function spaceHereSkill(port: number, prefix: SpaceHerePrefix, options: Omit<Templates, 'offered' | 'port'>): {
    servedOrigin: () => string;
    serveFrom: (origin: string) => void;
    skillTemplate: (name: string) => string | null;
    fill: (template: string, origin: string, key?: string | undefined) => {
        text: string;
        version: string;
    };
    skillText: (name: string, origin?: string) => string | null;
    skillDeclarations: (origin?: string) => ModuleSkill[];
    skillAt: (path: string) => {
        name: string;
        text: string;
    } | null;
    isSkillPath: (path: string) => boolean;
};
/** Serve space-here commands from the provider's plugin skill directory. */
export declare function fileSpaceHereSkill(port: number, prefix: SpaceHerePrefix, pluginDir: string, options: Pick<Templates, 'onOrigin' | 'launchKey'>): {
    servedOrigin: () => string;
    serveFrom: (origin: string) => void;
    skillTemplate: (name: string) => string | null;
    fill: (template: string, origin: string, key?: string | undefined) => {
        text: string;
        version: string;
    };
    skillText: (name: string, origin?: string) => string | null;
    skillDeclarations: (origin?: string) => ModuleSkill[];
    skillAt: (path: string) => {
        name: string;
        text: string;
    } | null;
    isSkillPath: (path: string) => boolean;
};
export declare function skillTemplates({ port, onOrigin, offered, read, sha256, launchKey }: Templates): {
    servedOrigin: () => string;
    serveFrom: (origin: string) => void;
    skillTemplate: (name: string) => string | null;
    fill: (template: string, origin: string, key?: string | undefined) => {
        text: string;
        version: string;
    };
    skillText: (name: string, origin?: string) => string | null;
    skillDeclarations: (origin?: string) => ModuleSkill[];
    skillAt: (path: string) => {
        name: string;
        text: string;
    } | null;
    isSkillPath: (path: string) => boolean;
};
export interface ConvertedSkill {
    name: string;
    description: string;
    implicit: boolean;
    text: string;
}
export declare const FRONT: RegExp;
/** The front matter's simple `key: value` lines; a quoted value is unquoted. */
export declare function frontOf(text: string): {
    fields: Map<string, string>;
    body: string;
};
interface Guidance {
    provider: string;
    source: string;
    sessionSlot: string;
    session: string;
    command: string;
    invocation?: string;
    rewrite?: (text: string) => string;
    missingSession?: string;
    disableInFront?: boolean;
    personOnly?: boolean;
}
export declare function convertSkill(text: string, name: string, guidance: Guidance): ConvertedSkill;
export declare function formatSkill({ name, description, implicit }: Omit<ConvertedSkill, 'text'>, provider: string, said: string, notes: string[], disableInFront?: boolean): ConvertedSkill;
export {};
