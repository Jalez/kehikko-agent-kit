import type { SettingField } from 'kehikot-module-protocol';
import { type AgentSettings } from './settings.js';
/** Use the same declaration and folder policy when checking a change and reading a file. */
export declare function settingsReader<T extends AgentSettings>(fields: readonly SettingField[], defaults: T, foldersIssue: (value: unknown) => string | null, foldersOf: (raw: unknown) => string[]): {
    settingIssue: (key: string, value: unknown) => string | null;
    settingsOf: (raw: unknown) => T;
};
/** Only the person may choose the permission mode for unattended runs. */
export declare function spaceRunField(options: {
    description: string;
    choices: {
        value: string;
        label: string;
    }[];
    default: string;
}): {
    key: string;
    label: string;
    description: string;
    type: "choice";
    choices: {
        value: string;
        label: string;
    }[];
    default: string;
    personOnly: boolean;
};
