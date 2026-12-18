/**
 * "Other folders sessions may work in": the folders beside a project that its sessions are given as
 * more of their workspace. A session runs in its project's folder, and the program asks before it reads
 * a file outside its workspace; a folder listed here is read as the project is. Edits and commands there
 * ask as they do in the project. How a folder is handed to the program (a flag, say) is the module's.
 *
 * The person's own list (the setting is `personOnly`), kept in the project's settings file and
 * checked folder by folder (`folderIssue`): an existing directory, never `/`, the home folder or a
 * folder holding it, a wide root, a system folder, or where the person's agents and shell keep
 * their accounts and keys. Pure but for reading whether a folder is there and where it leads; the
 * same in every agent module, so that what one refuses, all refuse.
 *
 * What is the machine's comes from the module (`FolderMachine`): the home folder, the environment, and
 * where the agent programs keep their accounts, which this package does not name.
 */
/** What the rules need from the machine, handed in by the module. */
export interface FolderMachine {
    /** The person's home folder, asked at each check. */
    home(): string;
    /** The environment the agent programs' own variables are read from, at each check. */
    env: Readonly<Record<string, string | undefined>>;
    /**
     * The agent programs' folders in the home folder, with everything inside them: each one's home,
     * configuration, data, state and cache, whichever module is asked. A session of one is no reason to
     * read another's account.
     */
    accounts: readonly string[];
    /** Where those programs keep the same when an environment variable moves it, and the folder in it that is theirs ('' for all of it). */
    moved: readonly (readonly [variable: string, inside: string])[];
}
/** The rules, bound to one machine. */
export interface FolderRules {
    folderIssue(path: string, options?: {
        exists?: boolean;
        home?: string;
    }): string | null;
    foldersIssue(value: unknown): string | null;
    foldersOf(raw: unknown): string[];
    refusedFolders(raw: unknown): string[];
    extraFolders(folders: readonly string[], projectPath: string): string[];
}
/** What a session's terminal says when folders on its project's list were not given to it. */
export declare function refusedLine(refused: readonly string[]): string;
/** Whether two lists of folders are the same, in order. */
export declare const sameFolders: (a: readonly string[], b: readonly string[]) => boolean;
/** The rules for the list, on the machine the module describes. */
export declare function folderRules(machine: FolderMachine): FolderRules;
