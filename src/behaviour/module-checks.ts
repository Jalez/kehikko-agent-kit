/** Resolve the installed packages from the consuming module, never from this package.
 * The consumer independently checks the exact tag, peer range and absence of nested dependencies. */
export function installedPackages(
  root: string, join: (...paths: string[]) => string,
  read: (path: string, encoding: 'utf8') => string, exists: (path: string) => boolean,
) {
  function manifest(name?: string) {
    const dir = name ? join(root, 'node_modules', name) : root
    return JSON.parse(read(join(dir, 'package.json'), 'utf8')) as {
      version: string
      dependencies: Record<string, string>
      peerDependencies: Record<string, string>
    }
  }
  const kit = manifest('kehikot-agent-kit')
  return {
    pin: manifest().dependencies['kehikot-agent-kit'],
    version: kit.version,
    compatibility(satisfies: (version: string, range: string) => boolean) {
      const range = kit.peerDependencies['kehikot-module-protocol']!
      const installed = manifest('kehikot-module-protocol').version
      return [range, installed, satisfies(installed, range)] as const
    },
    nested: () => exists(join(root, 'node_modules', 'kehikot-agent-kit', 'node_modules')),
  }
}

type Check = () => void
type Test = (name: string, run: Check) => unknown

export const packageCases = {
  pin: 'is pinned to an exact tag, and that is what is installed',
  peer: 'runs on the protocol this module pins',
  nested: 'brings no copy of anything of its own',
}

/** Compare the JSON representation (omitting undefined properties) and identify advice by row name. */
export function declaredRows<H, F, S>(
  test: Test, equal: (actual: unknown, expected: unknown) => void,
  file: () => string,
  rows: readonly { name: string; header: H; footer: F; state: S }[],
  advice: (header: H, footer: F, options: { state: S }) => readonly string[],
) {
  test('kehikot.rows.json is what the functions declare now (bun dev/rows.ts writes it)', () => {
    equal(JSON.parse(file()), JSON.parse(JSON.stringify(rows)))
  })
  test('the rule has no advice about any of them', () => {
    equal(rows.flatMap(one => advice(one.header, one.footer, { state: one.state }).map(line => `${one.name}: ${line}`)), [])
  })
}

/** Only a stand-in installed by a scenario may be discovered. Port 9 refuses host requests. */
export function isolatedMachine(
  scratch: string, env: Record<string, string | undefined>, join: (...paths: string[]) => string,
  mkdir: (path: string, options: { recursive: true }) => unknown, prefix: string, runtime?: string,
) {
  const machine = join(scratch, 'machine')
  mkdir(machine, { recursive: true })
  if (runtime) env.KEHIKOT_TEST_BUN = runtime
  env.KEHIKOT_MODULES_DIR = join(scratch, 'modules')
  env.PATH = '/usr/bin:/bin'
  env[prefix + '_ROOT'] = machine
  env.KEHIKOT_ORIGINS = 'http://127.0.0.1:9'
  delete env[prefix + '_INSTALL_LINE']
  delete env[prefix + '_QUIET_MS']
}

/** A private home and a separate store for programs with a configurable session directory. */
export function isolatedHome(
  scratch: string, env: Record<string, string | undefined>, join: (...paths: string[]) => string,
  mkdir: (path: string, options: { recursive: true }) => unknown, key: string, directory: string,
) {
  const home = join(scratch, 'home')
  const config = join(scratch, directory)
  mkdir(home, { recursive: true })
  mkdir(config, { recursive: true })
  env.HOME = home
  env[key] = config
}
