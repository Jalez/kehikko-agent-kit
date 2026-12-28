import { folderRules, type FolderMachine } from './folders.js'

/** Standard per-user directories, including their environment overrides. */
const roots = [
  ['.config', 'XDG_CONFIG_HOME'],
  ['.local/share', 'XDG_DATA_HOME'],
  ['.local/state', 'XDG_STATE_HOME'],
  ['.cache', 'XDG_CACHE_HOME'],
] as const

/** Account directories under home, and programs that also use the standard directory layout. */
export function workspaceRules(
  home: () => string,
  env: FolderMachine['env'],
  accounts: readonly (string | { xdg: string })[],
  variables: readonly string[],
  relocated: readonly string[],
) {
  return folderRules({
    home, env,
    accounts: accounts.flatMap(entry => typeof entry === 'string' ? [entry] : roots.map(([dir]) => `${dir}/${entry.xdg}`)),
    moved: [
      ...variables.map(key => [key, ''] as const),
      ...relocated.flatMap(name => roots.map(([, key]) => [key, name] as const)),
    ],
  })
}

export const folderFlags = (folders: readonly string[]): string[] => folders.flatMap((one) => ['--add-dir', one])
