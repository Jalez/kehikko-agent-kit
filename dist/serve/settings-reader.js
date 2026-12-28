import { agentSettingIssue, agentSettingsOf } from './settings.js';
/** Use the same declaration and folder policy when checking a change and reading a file. */
export function settingsReader(fields, defaults, foldersIssue, foldersOf) {
    return {
        settingIssue: (key, value) => agentSettingIssue(fields, key, value, foldersIssue),
        settingsOf: (raw) => agentSettingsOf(raw, fields, foldersOf, defaults),
    };
}
/** Only the person may choose the permission mode for unattended runs. */
export function spaceRunField(options) {
    return {
        key: 'spaceRunMode',
        label: 'Permission mode for runs that spaces start',
        description: options.description,
        type: 'choice',
        choices: options.choices,
        default: options.default,
        personOnly: true,
    };
}
