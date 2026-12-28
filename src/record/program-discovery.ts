import { askedHosts, LAUNCH_SECRET_ENV, launchKeyOf, personEnv } from 'kehikot-module-protocol/serve'
import { accessSync, constants, statSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import type { Found } from '../run/program-types.js'

export function runnable(file: string): boolean {
  try {
    if (!statSync(file).isFile()) return false
    accessSync(file, constants.X_OK)
    return true
  } catch {
    return false
  }
}

export function findProgram(binary: string, env: NodeJS.ProcessEnv, usual: string[], npm?: { prefix(env: NodeJS.ProcessEnv): string | null; native(file: string): string }): Found {
  const looked: string[] = []
  const dirs = [...(env.PATH ?? '').split(delimiter).filter(Boolean), ...usual]
  for (const dir of dirs) {
    if (looked.includes(dir)) continue
    looked.push(dir)
    const file = join(dir, binary)
    if (runnable(file)) return { file: npm ? npm.native(file) : file, looked, usual }
  }
  /* Last, because it costs a process: where npm itself puts a global install, which is not
     always a folder anyone listed (a prefix the person set, or a version manager's). */
  const prefix = npm?.prefix(env)
  if (npm && prefix) {
    const dir = join(prefix, 'bin')
    if (!looked.includes(dir)) {
      looked.push(dir)
      usual.push(dir)
      const file = join(dir, binary)
      if (runnable(file)) return { file: npm.native(file), looked, usual }
    }
  }
  return { file: null, looked, usual }
}

/** One cache per provider. A failed lookup is cached for the same five seconds. */
export function npmPrefixLookup(
  home: (env: NodeJS.ProcessEnv) => string,
  installPath: (env: NodeJS.ProcessEnv) => string,
  personEnv: (env: NodeJS.ProcessEnv) => NodeJS.ProcessEnv,
  run: (args: string[], options: { env: NodeJS.ProcessEnv; timeout: number; encoding: 'utf8'; stdio: ['ignore', 'pipe', 'ignore'] }) => string,
) {
  const prefixes = new Map<string, { at: number; prefix: string | null }>()
  return (env: NodeJS.ProcessEnv): string | null => {
    const key = `${home(env)}\0${env.PATH ?? ''}`
    const known = prefixes.get(key)
    if (known && Date.now() - known.at < 5_000) return known.prefix
    let prefix: string | null = null
    try {
      // Use the person's runtime for the package manager, without any host shim.
      const said = run(['prefix', '-g'], {
        env: { ...personEnv(env), PATH: installPath(personEnv(env)) },
        timeout: 3000,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim()
      if (said.startsWith('/')) prefix = said
    } catch {
      // The package manager may be absent.
    }
    prefixes.set(key, { at: Date.now(), prefix })
    return prefix
  }
}

/** The module supplies the process launcher. Only a successful probe yields an answer. */
export function helpProbe(
  run: (args: string[], options: { timeout: number; maxBuffer: number; env?: NodeJS.ProcessEnv; cwd?: string },
    done: (error: unknown, stdout: string) => void) => { on(event: 'error', listener: () => void): unknown },
  stderr: boolean,
) {
  const line = stderr ? '"$0" "$@" </dev/null 2>&1 | /bin/cat' : '"$0" "$@" </dev/null | /bin/cat'
  return (file: string, args: readonly string[], env?: NodeJS.ProcessEnv, more: { cwd?: string; timeout?: number } = {}): Promise<string> =>
    new Promise((done) => {
      const child = run(['-c', line, file, ...args], {
        timeout: more.timeout ?? 8000, maxBuffer: 16 * 1024 * 1024,
        ...(env ? { env } : {}), ...(more.cwd ? { cwd: more.cwd } : {}),
      }, (error, stdout) => done(error ? '' : String(stdout ?? '')))
      child.on('error', () => done(''))
    })
}

/** Drop nested session markers before restoring the module's or first host's launch key. */
export function sessionEnvironment(env: NodeJS.ProcessEnv, nested: readonly string[]): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = personEnv(env)
  for (const name of nested) delete out[name]
  const key = launchKeyOf(askedHosts(env)[0], env)
  if (key) out[LAUNCH_SECRET_ENV] = key
  return out
}

export function machinePath(root: string | undefined, path: string): string {
  return root ? join(root, path) : path
}

export function installerPath(env: NodeJS.ProcessEnv, tools: string[]): string {
  const dirs = [...(env.PATH ?? '').split(delimiter).filter(Boolean), ...tools, '/usr/bin', '/bin']
  return [...new Set(dirs)].join(delimiter)
}

/** A replaced executable must be probed again. It may vanish between lookup and probe. */
function binaryStamp(file: string): string {
  try {
    return `${file}@${statSync(file).mtimeMs}`
  } catch {
    return file
  }
}

/** Fall back to the package manager only after trying all ordinary locations. */
export function npmDiscovery(
  binary: string, usualDirs: (env: NodeJS.ProcessEnv) => string[], native: (file: string) => string,
  home: (env: NodeJS.ProcessEnv) => string, installPath: (env: NodeJS.ProcessEnv) => string,
  run: Parameters<typeof npmPrefixLookup>[3], current: () => NodeJS.ProcessEnv,
) {
  const prefix = npmPrefixLookup(home, installPath, personEnv, run)
  return {
    npmPrefix: (env = current()) => prefix(env),
    find: (env = current()) => findProgram(binary, env, usualDirs(env), { prefix, native }),
  }
}

/** Only finished probes are cached. Concurrent requests each run their own probe. */
export function capabilityCache<A>() {
  const values = new Map<string, A>()
  return (file: string) => {
    const stamp = binaryStamp(file)
    return { known: values.get(stamp), remember: (answer: A) => values.set(stamp, answer) }
  }
}

export function packagePaths(override: string, resolve: (env: NodeJS.ProcessEnv, path: string) => string) {
  function toolDirs(env: NodeJS.ProcessEnv): string[] {
    const said = env[override]
    return said === undefined ? [resolve(env, '/opt/homebrew/bin'), resolve(env, '/usr/local/bin')] : said.split(delimiter).filter(Boolean)
  }
  return { toolDirs, installPath: (env: NodeJS.ProcessEnv) => installerPath(env, toolDirs(env)) }
}
