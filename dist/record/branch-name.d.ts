import { saidName as kitSaidName } from '../serve/names.js';
/** The branch a folder is on, as its `.git` says (a worktree's is a file naming another folder); '' for none, or a detached one. */
export declare function branchAt(folder: string): string;
export declare function saidName(one: Parameters<typeof kitSaidName>[0]): string;
