import { type FolderMachine } from './folders.js';
/** Account directories under home, and programs that also use the standard directory layout. */
export declare function workspaceRules(home: () => string, env: FolderMachine['env'], accounts: readonly (string | {
    xdg: string;
})[], variables: readonly string[], relocated: readonly string[]): import("./folders.js").FolderRules;
export declare const folderFlags: (folders: readonly string[]) => string[];
