import { type SettingField } from 'kehikot-module-protocol';
/**
 * The settings every agent module has, declared the same way and in the same order (protocol 2.15.0,
 * `declares.settings`), so a host draws them the same for every program: resume after a restart, the
 * model, the program's own switches, other folders, then the protocol's three about turns and
 * messages. What a program words for itself is passed in; what it cannot do it does not declare
 * extras for, and never leaves out one of these.
 *
 * Each is the person's (`personOnly`): an agent is refused. Kept in the project's
 * `.kehikot/<module>/settings.json`, which the module reads and writes; this file reads nothing.
 */
/** The settings every agent module has. */
export interface AgentSettings {
    /** Resume a conversation a restart cut off mid-turn, with the protocol's line (default on). */
    resumeCutOff: boolean;
    /** The model a session started or resumed here asks for; '' is the program's own default. */
    model: string;
    /** Absolute folders beside the project that its sessions may also work in (the module checks each). */
    folders: string[];
    /** Type one line into an idle session's prompt when a message comes for it (protocol 2.43.0, default on). */
    wakeOnMessages: boolean;
    /** Sessions here may act on requests from other agent sessions in the project (protocol 2.43.0, default on). */
    actOnMessages: boolean;
    /** A turn that ends without saying how is reminded once (protocol 2.56.0, default on). */
    remindTurnEnd: boolean;
}
export declare const AGENT_DEFAULTS: AgentSettings;
/**
 * A model as a program takes one: one name, no quotes or control characters, never starting with a dash —
 * `provider/model`, `name[1m]`, `name@version`, and a name with spaces and brackets ("Flash 3 (High)"),
 * which a program is passed as one argument.
 */
export declare const MODEL: RegExp;
/** The words a program gives its common settings. */
export interface AgentSettingWords {
    /** What resuming a cut-off conversation means for this program, in one sentence or two. */
    resume: string;
    /** How the program names a model, and its default: "as <program> names it (for example <model>). Empty: what your <program> config says." */
    model: string;
    /** What another folder means for this program's sessions. */
    folders: string;
}
/** The declarations, in their one order: `extras` (a program's own switches) after the model, `after` at the end. */
export declare function agentSettingFields(words: AgentSettingWords, extras?: readonly SettingField[], after?: readonly SettingField[]): SettingField[];
/** Why a model cannot be the setting, or null. */
export declare function modelIssue(value: unknown): string | null;
/**
 * Why `value` cannot be setting `key`, or null: unknown keys, the protocol's type check, and a model's
 * spelling. `folderIssue` is the module's check of a folder list (on disk, near its keys).
 */
export declare function agentSettingIssue(fields: readonly SettingField[], key: string, value: unknown, folderIssue: (value: unknown) => string | null): string | null;
/**
 * Settings off a file: each declared key the file says something it could be, else its default.
 * `foldersOf` reads the folder list by spelling (a folder away for now stays on the person's list).
 */
export declare function agentSettingsOf<T extends AgentSettings = AgentSettings>(raw: unknown, fields: readonly SettingField[], foldersOf: (raw: unknown) => string[], defaults?: T): T;
