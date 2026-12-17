/**
 * What a shell command is about to make public, and whether it may: a pull request, an issue, a
 * release, a comment or a review through `gh`, a write through `gh api`, and what a `git push` sends
 * (commit messages and added lines). Asked by a module's hook before its agent's command runs.
 *
 * The host judges (`POST /host/public-text`): it alone knows the names of the person's projects, and it
 * answers with fields and lines, never a name. This file reads the text and puts the answer in words.
 *
 * A command is read, never run, so some posts cannot be seen: a script that calls `gh`, a text a
 * substitution makes (`--body "$(…)"`). A FILE whose text cannot be read is refused instead, because
 * writing it in a call of its own is always possible.
 */
/** What the module does for this file, on its own computer. */
export interface PostingPort {
    /** A file's text; null when it is not there or cannot be read. */
    read(file: string): Promise<string | null>;
    /** What `git <args>` prints in a folder; null when it fails. */
    git(folder: string, args: readonly string[]): Promise<string | null>;
    /** The host's answer to `POST /host/public-text`; null when nothing answered. */
    judge(body: {
        target: string | null;
        fields: {
            field: string;
            text: string;
        }[];
    }): Promise<{
        status: number;
        body: unknown;
    } | null>;
    /** The person's home folder, for `~` and `$HOME`. */
    home: string;
    /** Variables of the agent's environment that its commands name files by, such as `TMPDIR`. */
    vars?: Readonly<Record<string, string>>;
}
/** `judge`, asked of the host the module names, with the headers its doors ask of a program (the launch secret). */
export declare const judgeAt: (host: () => string | null, headers: () => Record<string, string>, ask?: typeof fetch) => PostingPort["judge"];
/** What a module's hook script says of a command that may post, beside the command. */
export interface PostingAsked {
    /** The script runs it only on an answer that says it was checked: one that says nothing is no clearance. */
    sure: boolean;
    /** The agent's own variables (`PostingPort.vars`). */
    vars?: Readonly<Record<string, string>>;
}
/** `none`: the command posts nothing. `unknown`: Kehikot did not answer; ask again. */
export type Posting = {
    action: 'none' | 'clear' | 'unknown';
} | {
    action: 'refuse';
    why: string;
};
/** A piece of text about to be posted. `lines`: the number each line has where it comes from, when not 1, 2, 3… */
interface Piece {
    field: string;
    text: string;
    lines?: number[];
}
/** The bodies of a command's here-documents, with what ends each and whether its line writes to `file`. */
export declare function hereDocuments(command: string): {
    end: string;
    body: string;
    opened: string;
}[];
/** `owner/name` of a github.com address, through an ssh alias (`github.com-work:`) too. */
export declare function slugOf(url: string): string | null;
/** The lines a unified diff adds, by file, each with its number there; and the files' names. Counted by its hunks. */
export declare function addedIn(diff: string, of: string): Piece[];
/** Cheap, and wide: whether a command may post at all. A module's hook script asks the same of the raw text. */
export declare const mayPost: (command: string) => boolean;
/** What an agent is told when its post names a project. It says where, and never what: the name would be in one more text. */
export declare function namesSaid(target: string | null, where: readonly string[]): string;
/** What an agent is told when what it posts cannot be read before it is posted. */
export declare const unreadableSaid: (what: string, how?: string) => string;
/** What an agent is told when Kehikot did not answer, so nothing was checked. A module's hook script says the same. */
export declare const UNCHECKED_SAID = "Kehikot did not answer, so this was not posted: it could not be checked for the names of the person's other projects. Kehikot may be restarting; try again in a minute. Everything that posts nothing still runs.";
/** THE RULE: what becomes of a command before it runs. Never throws. */
export declare function checkPosting(command: string, cwd: string | null, port: PostingPort): Promise<Posting>;
export {};
