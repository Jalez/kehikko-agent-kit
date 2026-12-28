import { folderRules } from './folders.js';
/** Standard per-user directories, including their environment overrides. */
const roots = [
    ['.config', 'XDG_CONFIG_HOME'],
    ['.local/share', 'XDG_DATA_HOME'],
    ['.local/state', 'XDG_STATE_HOME'],
    ['.cache', 'XDG_CACHE_HOME'],
];
/** Account directories under home, and programs that also use the standard directory layout. */
export function workspaceRules(home, env, accounts, variables, relocated) {
    return folderRules({
        home, env,
        accounts: accounts.flatMap(entry => typeof entry === 'string' ? [entry] : roots.map(([dir]) => `${dir}/${entry.xdg}`)),
        moved: [
            ...variables.map(key => [key, '']),
            ...relocated.flatMap(name => roots.map(([, key]) => [key, name])),
        ],
    });
}
export const folderFlags = (folders) => folders.flatMap((one) => ['--add-dir', one]);
