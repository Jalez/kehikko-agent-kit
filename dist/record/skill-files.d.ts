/**
 * Write what `context.sh` tells the agent after a call ran unguarded into a session's folder, 0600,
 * beside its token — at its start and again whenever the work queue the host names changes. A folder
 * without its `kehikot/` is not a session's and is left alone. Never throws: false says it was not written.
 */
export declare function writeUnguarded(file: string, dir: string, line: string): boolean;
export declare function writeContextHook(context: string, guard: string, served: string, dir: string, token: string, registration: string, stable: string | null): void;
interface SkillEntry<S extends string> {
    name: string;
    description: string;
    implicit: boolean;
    module: string;
    by: string;
    state: S | 'callable';
    kehikko?: true;
}
export declare function readSkills<S extends string>(dir: string | null, states: ReadonlySet<S>, includeKehikko?: boolean): SkillEntry<S>[];
/** Whether a process by this id is running (and is this user's to ask about). */
declare function alive(pid: number): boolean;
export declare function sweepSessionFolders(root: string, prefix: string, removeKit: (dir: string) => void, directoriesOnly?: boolean, running?: typeof alive): number;
/** Read a shipped skill from the provider's plugin directory. */
export declare function readSkillTemplate(pluginDir: string, name: string): string;
/** Give a skill installation check its own folder under the supplied test root. */
export declare function withSkillTestFolder(root: string, check: (base: string) => Promise<void>): Promise<void>;
export declare function sessionFolder(base: string): string;
export declare function removeKit(dir: string | null): void;
/** Bind each provider's accepted states once. Unknown states fall back to callable. */
export declare function skillReader<S extends string>(states: readonly S[], includeKehikko?: boolean): (dir: string | null) => SkillEntry<S>[];
export {};
