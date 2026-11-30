#!/usr/bin/env bun
/**
 * Open the pull requests that move modules to a released version of this package.
 *
 *   bun dev/bump.ts v0.1.1 --modules vibe,opencode --note note.md --dry-run
 *   bun dev/bump.ts v0.1.1 --modules vibe,opencode --note note.md
 *
 * Run by hand (by a person or an agent) with the `gh` and git login that is already there: no token of
 * its own, no workflow, nothing stored. For each module, in a fresh clone in a temporary folder: the pin
 * in package.json, the lock, the next patch version and notes/<version>.md; then a branch
 * `agent-kit-<tag>` and one pull request. It never merges, tags, force-pushes, writes to a main branch or
 * touches a checkout. `--dry-run` does everything but push and open, and prints the change.
 *
 * `--note` is the release note every named module gets: the bullets a person reads, true of each of
 * them, and nothing else (the `Kind: fix` line is written here; a change that is not a fix is made by
 * hand). `--commit-end` and `--pr-end` name files whose text ends the commit message and the pull
 * request (attribution lines).
 *
 * Running it again is safe: a module already on the version, or whose pull request was opened before
 * (closed ones too: somebody said no), is left alone. A push whose pull request did not open is picked
 * up, if what is on the branch is what would be pushed now.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PACKAGE = 'kehikot-agent-kit'
const OWNER = 'Jalez'
export const KIT = 'kehikko-agent-kit'
/** The modules that share this package. A module is adopted by hand; this only moves a pin that is there. */
export const MODULES = ['claude', 'codex', 'antigravity', 'vibe', 'opencode'] as const

export interface World {
  /** Where a repository is cloned from and pushed to. */
  url(repo: string): string
  /** Bring bun.lock level with package.json. */
  install(dir: string): Promise<void>
  /** Fail unless the lock installs as it is. */
  frozen(dir: string): Promise<void>
  /** The state of the pull request that branch ever had, or null. */
  pull(repo: string, branch: string): Promise<{ url: string; state: string } | null>
  open(repo: string, branch: string, title: string, body: string): Promise<string>
  say(line: string): void
}

export interface Ask {
  tag: string
  modules: string[]
  note: string
  dryRun: boolean
  commitEnd?: string
  prEnd?: string
}

export interface Outcome {
  module: string
  how: 'opened' | 'would open' | 'nothing to do' | 'refused'
  said: string
}

class Refused extends Error {}

async function run(cmd: string[], cwd?: string): Promise<string> {
  const child = Bun.spawn(cmd, { cwd, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } })
  const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited])
  if (code !== 0) throw new Refused(`${cmd.slice(0, 3).join(' ')} failed: ${(err || out).trim().split('\n').slice(-3).join(' ')}`)
  return out
}
const git = (dir: string, ...args: string[]) => run(['git', '-C', dir, ...args])

const VERSION = /^(\d+)\.(\d+)\.(\d+)$/
const order = (a: string, b: string) => Bun.semver.order(a, b)

/** What is wrong with a release note, or null. The release gate's own rules, and one line of our own. */
export function noteIssue(note: string): string | null {
  if (/^\s*[`*_]*kind[`*_]*\s*:/im.test(note)) return 'the note says a Kind; that line is written here (fix). Make any other kind of change by hand'
  if (!/^[-*] .*[A-Za-z]{3}/m.test(note)) return 'the note has no bullets'
  if (/\b(TODO|TBD|FIXME|lorem ipsum|placeholder|write (this|here))\b|bug fixes and (performance )?improvements/i.test(note)) return 'the note holds placeholder or generic text'
  return null
}

/** The released tag: annotated, on main, and the version its package.json says. Its two hashes. */
async function released(tag: string, world: World, scratch: string): Promise<{ object: string; commit: string }> {
  const dir = join(scratch, 'kit')
  await run(['git', 'clone', '-q', '--bare', world.url(KIT), dir])
  const type = (await git(dir, 'cat-file', '-t', `refs/tags/${tag}`).catch(() => '')).trim()
  if (type !== 'tag') throw new Refused(type ? `${tag} is not an annotated tag` : `there is no tag ${tag}`)
  const object = (await git(dir, 'rev-parse', `refs/tags/${tag}`)).trim()
  const commit = (await git(dir, 'rev-parse', `refs/tags/${tag}^{commit}`)).trim()
  const onMain = await git(dir, 'merge-base', '--is-ancestor', commit, 'refs/heads/main').then(() => true, () => false)
  if (!onMain) throw new Refused(`${tag} is not on main`)
  const says = JSON.parse(await git(dir, 'show', `${commit}:package.json`)).version
  if (`v${says}` !== tag) throw new Refused(`${tag}'s package.json says ${says}`)
  return { object, commit }
}

async function one(module: string, ask: Ask, kit: { object: string; commit: string }, world: World, scratch: string): Promise<Outcome> {
  const repo = `kehikko-${module}`
  const branch = `agent-kit-${ask.tag}`
  const dir = join(scratch, module)
  const out = (how: Outcome['how'], said: string): Outcome => ({ module, how, said })

  await run(['git', 'clone', '-q', world.url(repo), dir])
  const main = (await git(dir, 'rev-parse', 'refs/remotes/origin/main')).trim()
  await git(dir, 'switch', '-q', '-c', branch, main)

  const file = join(dir, 'package.json')
  const before = readFileSync(file, 'utf8')
  const pkg = JSON.parse(before) as { version: string; dependencies?: Record<string, string> }
  const pin = pkg.dependencies?.[PACKAGE]
  if (!pin) return out('refused', `it does not depend on ${PACKAGE} yet; adopting it is a pull request of its own`)
  const at = /^(.*#)v(\d+\.\d+\.\d+)$/.exec(pin)
  if (!at) return out('refused', `its pin is not an exact tag: ${pin}`)
  const turn = order(at[2]!, ask.tag.slice(1))
  if (turn === 0) return out('nothing to do', `already on ${ask.tag}`)
  if (turn > 0) return out('refused', `it is on v${at[2]}, newer than ${ask.tag}; go back by hand`)

  const had = await world.pull(repo, branch)
  if (had) return out('nothing to do', `${had.url} (${had.state.toLowerCase()})`)

  const version = VERSION.exec(pkg.version)
  if (!version) return out('refused', `its version is ${pkg.version}`)
  if (!(await git(dir, 'tag', '--list', `v${pkg.version}`)).trim()) return out('refused', `its ${pkg.version} is not released yet; run this again when it is`)
  const next = `${version[1]}.${version[2]}.${Number(version[3]) + 1}`
  const notes = `notes/${next}.md`
  if (existsSync(join(dir, notes))) return out('refused', `${notes} is already there`)

  /* Two values in the text, so that nothing else in the file moves. */
  const spots = [[`"${PACKAGE}": "${pin}"`, `"${PACKAGE}": "${at[1]}${ask.tag}"`], [`"version": "${pkg.version}"`, `"version": "${next}"`]] as const
  let after = before
  for (const [old, now] of spots) {
    if (after.split(old).length !== 2) return out('refused', `package.json does not say ${old} exactly once`)
    after = after.replace(old, () => now)
  }
  writeFileSync(file, after)
  mkdirSync(join(dir, 'notes'), { recursive: true })
  writeFileSync(join(dir, notes), `Kind: fix\n\n${ask.note.trim()}\n`)
  await world.install(dir)
  await world.frozen(dir)

  await git(dir, 'add', '-A')
  const changed = (await git(dir, 'diff', '--cached', '--name-only')).trim().split('\n').sort()
  const want = ['bun.lock', notes, 'package.json'].sort()
  if (changed.join() !== want.join()) return out('refused', `the install changed other files: ${changed.join(', ')}`)
  const lock = (await git(dir, 'diff', '--cached', '-U0', '--no-ext-diff', '--no-color', '--', 'bun.lock')).split('\n').filter((line) => /^[+-](?![+-]{2} )/.test(line))
  const other = lock.find((line) => line.slice(1).trim() && !line.includes(`"${PACKAGE}`))
  if (other) return out('refused', `the install moved something else in bun.lock: ${other.slice(0, 120)}`)
  /* By commit or by the tag object, whichever the installer wrote; never anything else. */
  const resolved = new RegExp(`"${PACKAGE}@[^"]*#([0-9a-f]{7,40})"`).exec(readFileSync(join(dir, 'bun.lock'), 'utf8'))?.[1]
  if (!resolved || ![kit.object, kit.commit].some((hash) => hash.startsWith(resolved))) return out('refused', `bun.lock resolves ${PACKAGE} to ${resolved ?? 'nothing'}, which is not ${ask.tag}`)

  const title = `chore: ${PACKAGE} ${ask.tag} (${next})`
  const end = (text?: string) => (text?.trim() ? `\n\n${text.trim()}\n` : '\n')
  await git(dir, 'commit', '-q', '-m', `${title}${end(ask.commitEnd)}`)

  if (ask.dryRun) {
    world.say(await git(dir, 'show', '--stat', '--patch', '--no-ext-diff', '--no-color', 'HEAD'))
    return out('would open', `${branch}: v${at[2]} → ${ask.tag}, ${pkg.version} → ${next}`)
  }

  const there = (await git(dir, 'ls-remote', 'origin', `refs/heads/${branch}`)).split('\t')[0]!.trim()
  if (there) {
    await git(dir, 'fetch', '-q', 'origin', `refs/heads/${branch}`)
    const same = (await git(dir, 'rev-parse', 'FETCH_HEAD^{tree}')).trim() === (await git(dir, 'rev-parse', 'HEAD^{tree}')).trim()
    if (!same) return out('refused', `${branch} is already there with something else on it, and no pull request`)
  } else {
    await git(dir, 'push', '-q', 'origin', `HEAD:refs/heads/${branch}`)
  }
  const body = `Moves \`${PACKAGE}\` from v${at[2]} to [${ask.tag}](https://github.com/${OWNER}/${KIT}/blob/${ask.tag}/CHANGELOG.md). Only the pin, the lock, the version and its note change; \`bun install --frozen-lockfile\` was run on it, and this pull request's checks are its tests.\n\nOpened by \`dev/bump.ts\` in ${KIT}.${end(ask.prEnd)}`
  return out('opened', await world.open(repo, branch, title, body))
}

/** Every named module, each on its own: one that is refused does not stop the next. */
export async function bump(ask: Ask, world: World): Promise<Outcome[]> {
  if (!/^v\d+\.\d+\.\d+$/.test(ask.tag)) throw new Refused(`a tag is vX.Y.Z, not ${ask.tag}`)
  const unknown = ask.modules.filter((name) => !(MODULES as readonly string[]).includes(name))
  if (unknown.length) throw new Refused(`no such module: ${unknown.join(', ')} (${MODULES.join(', ')})`)
  if (!ask.modules.length) throw new Refused('name the modules: --modules a,b')
  const issue = noteIssue(ask.note)
  if (issue) throw new Refused(issue)
  const scratch = mkdtempSync(join(tmpdir(), 'agent-kit-bump-'))
  try {
    const kit = await released(ask.tag, world, scratch)
    const outcomes: Outcome[] = []
    for (const module of new Set(ask.modules)) {
      const done = await one(module, ask, kit, world, scratch).catch((error: unknown): Outcome => ({ module, how: 'refused', said: error instanceof Error ? error.message : String(error) }))
      world.say(`${module}: ${done.how}: ${done.said}`)
      outcomes.push(done)
    }
    return outcomes
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

/** GitHub, over https, as whoever is logged in. Installing runs no package's scripts. */
const real: World = {
  url: (repo) => `https://github.com/${OWNER}/${repo}.git`,
  install: async (dir) => void (await run(['bun', 'install', '--ignore-scripts'], dir)),
  frozen: async (dir) => void (await run(['bun', 'install', '--frozen-lockfile', '--ignore-scripts'], dir)),
  pull: async (repo, branch) => JSON.parse(await run(['gh', 'pr', 'list', '-R', `${OWNER}/${repo}`, '--head', branch, '--state', 'all', '--json', 'url,state', '--limit', '1']))[0] ?? null,
  open: async (repo, branch, title, body) => (await run(['gh', 'pr', 'create', '-R', `${OWNER}/${repo}`, '--base', 'main', '--head', branch, '--title', title, '--body', body])).trim(),
  say: (line) => console.log(line),
}

/** What was asked for on the command line; an unknown word is refused rather than ignored. */
export function read(argv: string[]): Ask {
  const ask: Ask = { tag: '', modules: [], note: '', dryRun: false }
  const words = [...argv]
  const value = (name: string) => {
    const next = words.shift()
    if (!next || next.startsWith('--')) throw new Refused(`${name} needs a value`)
    return next
  }
  for (let word = words.shift(); word !== undefined; word = words.shift()) {
    if (word === '--dry-run') ask.dryRun = true
    else if (word === '--modules') ask.modules = value(word).split(',').map((name) => name.trim()).filter(Boolean)
    else if (word === '--note') ask.note = readFileSync(value(word), 'utf8')
    else if (word === '--commit-end') ask.commitEnd = readFileSync(value(word), 'utf8')
    else if (word === '--pr-end') ask.prEnd = readFileSync(value(word), 'utf8')
    else if (!word.startsWith('--') && !ask.tag) ask.tag = word
    else throw new Refused(`what is ${word}?`)
  }
  return ask
}

if (import.meta.main) {
  try {
    const outcomes = await bump(read(process.argv.slice(2)), real)
    if (outcomes.some((one) => one.how === 'refused')) process.exitCode = 1
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
