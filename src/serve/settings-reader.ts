import type { SettingField } from 'kehikot-module-protocol'
import { agentSettingIssue, agentSettingsOf, type AgentSettings } from './settings.js'

/** Use the same declaration and folder policy when checking a change and reading a file. */
export function settingsReader<T extends AgentSettings>(
  fields: readonly SettingField[],
  defaults: T,
  foldersIssue: (value: unknown) => string | null,
  foldersOf: (raw: unknown) => string[],
) {
  return {
    settingIssue: (key: string, value: unknown) => agentSettingIssue(fields, key, value, foldersIssue),
    settingsOf: (raw: unknown) => agentSettingsOf(raw, fields, foldersOf, defaults),
  }
}

/** Only the person may choose the permission mode for unattended runs. */
export function spaceRunField(options: {
  description: string
  choices: { value: string; label: string }[]
  default: string
}) {
  return {
    key: 'spaceRunMode',
    label: 'Permission mode for runs that spaces start',
    description: options.description,
    type: 'choice' as const,
    choices: options.choices,
    default: options.default,
    personOnly: true,
  }
}
