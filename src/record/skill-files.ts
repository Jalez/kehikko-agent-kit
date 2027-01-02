import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { writeWhenChanged, type TextFiles } from './quiet.js'

/** How that line is written: to a temporary file and renamed, as a hook may be reading it; not at all when it says the same (`writeWhenChanged`). */
const UNGUARDED_FILES: TextFiles = {
  read: (file) => {
    try {
      return readFileSync(file, 'utf8')
    } catch {
      return null
    }
  },
  write: (file, text) => {
    const temporary = `${file}.${process.pid}.tmp`
    writeFileSync(temporary, text, { mode: 0o600 })
    renameSync(temporary, file)
  },
}

/**
 * Write what `context.sh` tells the agent after a call ran unguarded into a session's folder, 0600,
 * beside its token — at its start and again whenever the work queue the host names changes. A folder
 * without its `kehikot/` is not a session's and is left alone. Never throws: false says it was not written.
 */
export function writeUnguarded(file: string, dir: string, line: string): boolean {
  try {
    writeWhenChanged(UNGUARDED_FILES, join(dir, file), line)
    return true
  } catch {
    return false
  }
}

export function writeContextHook(context: string, guard: string, served: string, dir: string, token: string, registration: string, stable: string | null): void {
  writeFileSync(join(dir, 'context.sh'), readFileSync(context), { mode: 0o700 })
  writeFileSync(join(dir, 'guard.sh'), readFileSync(guard), { mode: 0o700 })
  writeFileSync(join(dir, 'kehikot', 'token'), token, { mode: 0o600 })
  writeFileSync(join(dir, 'kehikot', 'origin'), served, { mode: 0o600 })
  writeFileSync(join(dir, 'kehikot', 'registration'), registration, { mode: 0o600 })
  /* Kehikot's stable address for this module (restarted.ts): asked first by the hooks, so a module that came back on another port is found through the host. */
  if (stable) writeFileSync(join(dir, 'kehikot', 'stable'), stable, { mode: 0o600 })
  else rmSync(join(dir, 'kehikot', 'stable'), { force: true })
}

interface SkillEntry<S extends string> {
  name: string
  description: string
  implicit: boolean
  module: string
  by: string
  state: S | 'callable'
  kehikko?: true
}

export function readSkills<S extends string>(dir: string | null, states: ReadonlySet<S>, includeKehikko = false): SkillEntry<S>[] {
  if (!dir) return []
  try {
    const said = JSON.parse(readFileSync(join(dir, 'kehikot', 'skills.json'), 'utf8')) as unknown
    if (!Array.isArray(said)) return []
    return said.flatMap((one): SkillEntry<S>[] => {
      if (!one || typeof one !== 'object') return []
      const it = one as Record<string, unknown>
      return typeof it.name === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(it.name) && typeof it.description === 'string'
        ? [{
            name: it.name,
            description: it.description.slice(0, 1000),
            implicit: it.implicit !== false,
            module: typeof it.module === 'string' ? it.module : '',
            by: typeof it.by === 'string' ? it.by.slice(0, 80) : '',
            state: typeof it.state === 'string' && states.has(it.state as S) ? (it.state as S) : 'callable',
            ...(includeKehikko && it.kehikko === true ? { kehikko: true } : {}),
          }]
        : []
    })
  } catch {
    return []
  }
}

/** Whether a process by this id is running (and is this user's to ask about). */
function alive(pid: number): boolean {
  if (!Number.isSafeInteger(pid) || pid <= 1) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as { code?: string }).code === 'EPERM'
  }
}

/** How old a session folder with no process named in it must be before it is taken for left behind. */
const UNCLAIMED = 60 * 60_000

export function sweepSessionFolders(root: string, prefix: string, removeKit: (dir: string) => void, directoriesOnly = false, running = alive): number {
  let names: string[] = []
  try {
    names = directoriesOnly
      ? readdirSync(root, { withFileTypes: true }).flatMap((one) => (one.isDirectory() && one.name.startsWith(prefix) ? [one.name] : []))
      : readdirSync(root).filter((one) => one.startsWith(prefix))
  } catch {
    return 0
  }
  let gone = 0
  for (const name of names) {
    const dir = join(root, name)
    let pid = NaN
    try {
      pid = Number(readFileSync(join(dir, 'kehikot', 'pid'), 'utf8').trim())
    } catch {
      /* None written. */
    }
    if (Number.isSafeInteger(pid) && pid > 1) {
      if (running(pid)) continue
    } else {
      try {
        if (Date.now() - statSync(dir).mtimeMs < UNCLAIMED) continue
      } catch {
        continue
      }
    }
    removeKit(dir)
    gone += 1
  }
  return gone
}


/** Read a shipped skill from the provider's plugin directory. */
export function readSkillTemplate(pluginDir: string, name: string): string {
  return readFileSync(join(pluginDir, 'skills', name, 'SKILL.md'), 'utf8')
}

/** Give a skill installation check its own folder under the supplied test root. */
export async function withSkillTestFolder(root: string, check: (base: string) => Promise<void>): Promise<void> {
  const base = mkdtempSync(join(root, 'connection-skills-'))
  try {
    await check(base)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
}

export function sessionFolder(base: string): string {
  mkdirSync(base, { recursive: true, mode: 0o700 })
  chmodSync(base, 0o700)
  const dir = mkdtempSync(join(base, 'session-'))
  chmodSync(dir, 0o700)
  return dir
}

export function removeKit(dir: string | null): void {
  if (!dir) return
  try {
    rmSync(dir, { recursive: true, force: true })
  } catch {
    /* Gone already. */
  }
}


/** Bind each provider's accepted states once. Unknown states fall back to callable. */
export function skillReader<S extends string>(states: readonly S[], includeKehikko = false) {
  const accepted = new Set(states)
  return (dir: string | null) => readSkills(dir, accepted, includeKehikko)
}
