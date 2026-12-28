/** Resolve the installed packages from the consuming module, never from this package.
 * The consumer independently checks the exact tag, peer range and absence of nested dependencies. */
export function installedPackages(root, join, read, exists) {
    function manifest(name) {
        const dir = name ? join(root, 'node_modules', name) : root;
        return JSON.parse(read(join(dir, 'package.json'), 'utf8'));
    }
    const kit = manifest('kehikot-agent-kit');
    return {
        pin: manifest().dependencies['kehikot-agent-kit'],
        version: kit.version,
        compatibility(satisfies) {
            const range = kit.peerDependencies['kehikot-module-protocol'];
            const installed = manifest('kehikot-module-protocol').version;
            return [range, installed, satisfies(installed, range)];
        },
        nested: () => exists(join(root, 'node_modules', 'kehikot-agent-kit', 'node_modules')),
    };
}
export const packageCases = {
    pin: 'is pinned to an exact tag, and that is what is installed',
    peer: 'runs on the protocol this module pins',
    nested: 'brings no copy of anything of its own',
};
/** Compare the JSON representation (omitting undefined properties) and identify advice by row name. */
export function declaredRows(test, equal, file, rows, advice) {
    test('kehikot.rows.json is what the functions declare now (bun dev/rows.ts writes it)', () => {
        equal(JSON.parse(file()), JSON.parse(JSON.stringify(rows)));
    });
    test('the rule has no advice about any of them', () => {
        equal(rows.flatMap(one => advice(one.header, one.footer, { state: one.state }).map(line => `${one.name}: ${line}`)), []);
    });
}
/** Only a stand-in installed by a scenario may be discovered. Port 9 refuses host requests. */
export function isolatedMachine(scratch, env, join, mkdir, prefix, runtime) {
    const machine = join(scratch, 'machine');
    mkdir(machine, { recursive: true });
    if (runtime)
        env.KEHIKOT_TEST_BUN = runtime;
    env.KEHIKOT_MODULES_DIR = join(scratch, 'modules');
    env.PATH = '/usr/bin:/bin';
    env[prefix + '_ROOT'] = machine;
    env.KEHIKOT_ORIGINS = 'http://127.0.0.1:9';
    delete env[prefix + '_INSTALL_LINE'];
    delete env[prefix + '_QUIET_MS'];
}
/** A private home and a separate store for programs with a configurable session directory. */
export function isolatedHome(scratch, env, join, mkdir, key, directory) {
    const home = join(scratch, 'home');
    const config = join(scratch, directory);
    mkdir(home, { recursive: true });
    mkdir(config, { recursive: true });
    env.HOME = home;
    env[key] = config;
}
