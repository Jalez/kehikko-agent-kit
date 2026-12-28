export function installerOutput(escapes: RegExp) {
  function plain(output: string): string {
    return output.replace(escapes, '').replace(/\r/g, '')
  }

  function deniedWrite(output: string): boolean {
    return /\bEACCES\b|permission denied/i.test(plain(output))
  }

  return { plain, deniedWrite }
}

export function installLine<T extends { line: string }>(line: string | undefined, chosen: T): T {
  return line ? { ...chosen, line } : chosen
}

export function installer<T extends { line: string }>(
  defaults: () => NodeJS.ProcessEnv,
  override: string,
  choose: (env: NodeJS.ProcessEnv) => T,
  path: (env: NodeJS.ProcessEnv) => string,
) {
  return {
    install(env = defaults()) {
      return installLine(env[override], choose(env))
    },
    installEnvironment(env = defaults()) {
      return { ...env, PATH: path(env) }
    },
  }
}
