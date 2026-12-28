import { launchHeaders } from 'kehikot-module-protocol/serve';
import { judgeAt } from './posting.js';
const READ_MOST = 20 * 1024 * 1024;
/** The module supplies all local I/O. Resolve the host and secret on each judgment. */
export function postingFor(io) {
    return (vars, env = io.env(), ask = fetch) => ({
        home: io.home(),
        vars,
        read: async (file) => {
            try {
                // Never wait on a pipe or device.
                const there = await io.stat(file);
                return there.isFile() && there.size <= READ_MOST ? await io.readFile(file, 'utf8') : null;
            }
            catch {
                return null;
            }
        },
        git: (folder, args) => new Promise(done => {
            io.execFile('git', [...args], {
                cwd: folder, timeout: 10_000, maxBuffer: READ_MOST,
                env: { ...env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
            }, (error, stdout) => done(error ? null : stdout));
        }),
        judge: judgeAt(() => io.hostOrigins(env)[0] ?? null, () => ({ ...launchHeaders(io.launchKey(env)) }), ask),
    });
}
export function saidVars(query) {
    const said = query.get('tmpdir');
    return said?.startsWith('/') && said.length <= 1024 ? { TMPDIR: said } : {};
}
export function folderResolver(join) {
    return (args, cwd) => {
        const own = [args.Cwd, args.cwd, args.workdir].find((one) => typeof one === 'string' && one !== '');
        return own === undefined ? cwd : own.startsWith('/') ? own : cwd === null ? null : join(cwd, own);
    };
}
