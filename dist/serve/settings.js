import { ACT_ON_MESSAGES_SETTING, REMIND_TURN_SETTING, WAKE_ON_MESSAGES_SETTING, settingValueIssue, settingsDeclarationSchema } from 'kehikot-module-protocol';
export const AGENT_DEFAULTS = { resumeCutOff: true, model: '', folders: [], wakeOnMessages: true, actOnMessages: true, remindTurnEnd: true };
/**
 * A model as a program takes one: one name, no quotes or control characters, never starting with a dash —
 * `provider/model`, `name[1m]`, `name@version`, and a name with spaces and brackets ("Flash 3 (High)"),
 * which a program is passed as one argument.
 */
export const MODEL = /^[A-Za-z0-9][A-Za-z0-9 ._:/@()[\]-]{0,79}$/;
/** The declarations, in their one order: `extras` (a program's own switches) after the model, `after` at the end. */
export function agentSettingFields(words, extras = [], after = []) {
    return settingsDeclarationSchema.parse([
        { key: 'resumeCutOff', label: 'Resume conversations cut off by a restart', description: words.resume, type: 'boolean', default: true, personOnly: true },
        { key: 'model', label: 'Model for new sessions', description: `The model a session started or resumed here asks for, ${words.model}`, type: 'string', default: '', personOnly: true },
        ...extras,
        { key: 'folders', label: 'Other folders sessions may work in', description: words.folders, type: 'list', default: [], personOnly: true },
        REMIND_TURN_SETTING,
        WAKE_ON_MESSAGES_SETTING,
        ACT_ON_MESSAGES_SETTING,
        ...after,
    ]);
}
/** Why a model cannot be the setting, or null. */
export function modelIssue(value) {
    if (value === '')
        return null;
    return typeof value === 'string' && MODEL.test(value) ? null : 'A model is one name, as the program names it.';
}
/**
 * Why `value` cannot be setting `key`, or null: unknown keys, the protocol's type check, and a model's
 * spelling. `folderIssue` is the module's check of a folder list (on disk, near its keys).
 */
export function agentSettingIssue(fields, key, value, folderIssue) {
    const field = fields.find((one) => one.key === key);
    if (!field)
        return `There is no setting called "${key.slice(0, 64)}".`;
    const wrong = settingValueIssue(field, value);
    if (wrong)
        return `${field.label}: ${wrong}.`;
    if (key === 'model')
        return modelIssue(value);
    if (key === 'folders')
        return folderIssue(value);
    return null;
}
/**
 * Settings off a file: each declared key the file says something it could be, else its default.
 * `foldersOf` reads the folder list by spelling (a folder away for now stays on the person's list).
 */
export function agentSettingsOf(raw, fields, foldersOf, defaults = AGENT_DEFAULTS) {
    const said = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const out = { ...defaults, folders: [] };
    for (const key of Object.keys(defaults)) {
        if (key === 'folders' || !Object.hasOwn(said, key))
            continue;
        const field = fields.find((one) => one.key === key);
        if (field && settingValueIssue(field, said[key]) === null && (key !== 'model' || modelIssue(said[key]) === null))
            out[key] = said[key];
    }
    out.folders = foldersOf(said.folders);
    return out;
}
