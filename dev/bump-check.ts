#!/usr/bin/env bun
/**
 * What `dev/bump.ts` must never do, checked against bare repositories in a scratch folder (CI runs it):
 *
 *   bun dev/bump-check.ts
 *
 * - it refuses a tag that is not a release: none, a lightweight one, one off main, one whose package.json says
 *   another version, a word that is not vX.Y.Z;
 * - it never pushes over a branch of its name that holds something else, and never touches a main;
 * - it changes the pin, the version, the lock and the note, and no other file; an install that moved anything
 *   else is refused; `--dry-run` pushes and opens nothing.
 *
 * git speaks only the file protocol here (`GIT_ALLOW_PROTOCOL=file`), and `gh` and the installer are stand-ins,
 * so nothing here can reach a real repository. Each line it prints is `ok` or `FAIL`; it exits 1 on a FAIL.
 * It replaces the unit test that held these (test/bump.test.ts, removed in #56).
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { MODULES, bump, type Ask, type Outcome, type World } from './bump.ts'

const SCRATCH = mkdtempSync(join(tmpdir(), 'agent-kit-bump-check-'))
const env: Record<string, string> = {
  GIT_ALLOW_PROTOCOL: 'file',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Check',
  GIT_AUTHOR_EMAIL: 'check@example.invalid',
  GIT_COMMITTER_NAME: 'Check',
  GIT_COMMITTER_EMAIL: 'check@example.invalid',
}
Object.assign(process.env, env)

let base = ''
const sh = (dir: string, ...args: string[]) => {
  const done = Bun.spawnSync(['git', '-C', dir, ...args], { env: process.env })
  if (done.exitCode !== 0) throw new Error(`git ${args.join(' ')}: ${done.stderr}`)
  return done.stdout.toString().trim()
}
const bare = (repo: string) => join(base, `${repo}.git`)
const KIT = 'kehikko-agent-kit'

/** A commit on a repository's branch (main unless named), tagged when asked. */
function commit(repo: string, files: Record<string, string>, tag?: { name: string; light?: boolean }, branch = 'main') {
  const dir = join(base, 'work', repo)
  if (!Bun.file(join(bare(repo), 'HEAD')).size) {
    mkdirSync(dir, { recursive: true })
    sh(base, 'init', '-q', '--bare', '-b', 'main', bare(repo))
    sh(dir, 'init', '-q', '-b', 'main')
    sh(dir, 'remote', 'add', 'origin', bare(repo))
  }
  if (branch !== 'main') sh(dir, 'switch', '-q', '-c', branch)
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
  sh(dir, 'add', '-A')
  sh(dir, 'commit', '-q', '--allow-empty', '-m', 'x')
  if (tag) sh(dir, 'tag', ...(tag.light ? [tag.name] : ['-a', tag.name, '-m', tag.name]))
  sh(dir, 'push', '-q', 'origin', branch, '--tags')
  const head = sh(dir, 'rev-parse', 'HEAD')
  if (branch !== 'main') sh(dir, 'switch', '-q', 'main')
  return head
}

const pinned = (tag: string) => `git+https://github.com/Jalez/kehikko-agent-kit.git#${tag}`
const manifest = (version: string, tag: string) =>
  `${JSON.stringify({ name: 'x', version, dependencies: { other: '^1.0.0', 'kehikot-agent-kit': pinned(tag) } }, null, 2)}\n`
const lockOf = (tag: string, hash: string, other = '1.0.0') =>
  `{\n  "deps": {\n    "kehikot-agent-kit": "${pinned(tag)}",\n    "other": "^1.0.0",\n  },\n  "packages": {\n    "kehikot-agent-kit": ["kehikot-agent-kit@github:Jalez/kehikko-agent-kit#${hash.slice(0, 7)}"],\n    "other": ["other@${other}"],\n  }\n}\n`
const tagged = (tag: string) => sh(bare(KIT), 'rev-parse', `refs/tags/${tag}`)
const heads = () => MODULES.map((one) => sh(bare(`kehikko-${one}`), 'for-each-ref'))

/** A fresh scratch world: the kit at v0.1.0 and v0.1.1, every module released and pinned to v0.1.0. */
function fresh(): void {
  base = mkdtempSync(join(SCRATCH, 'w-'))
  for (const version of ['0.1.0', '0.1.1']) commit(KIT, { 'package.json': JSON.stringify({ version }) }, { name: `v${version}` })
  for (const one of MODULES) commit(`kehikko-${one}`, { 'package.json': manifest('0.3.9', 'v0.1.0'), 'bun.lock': lockOf('v0.1.0', tagged('v0.1.0')) }, { name: 'v0.3.9' })
}

function world(over: Partial<World> = {}): World & { opened: string[] } {
  const opened: string[] = []
  return {
    opened,
    url: (repo) => bare(repo),
    install: async (dir) => {
      const tag = /#(v[\d.]+)"/.exec(readFileSync(join(dir, 'package.json'), 'utf8'))![1]!
      writeFileSync(join(dir, 'bun.lock'), lockOf(tag, tagged(tag)))
    },
    frozen: async () => {},
    pull: async () => null,
    open: async (repo) => {
      opened.push(repo)
      return `pr:${repo}`
    },
    say: () => {},
    ...over,
  }
}

const NOTE = '- **Internal: nothing looks or works differently.** A shared part was updated.\n'
const ask = (over: Partial<Ask> = {}): Ask => ({ tag: 'v0.1.1', modules: ['vibe'], note: NOTE, dryRun: false, ...over })
const refusal = (over: Partial<Ask>, at = world()) =>
  bump(ask(over), at).then(
    (done: Outcome[]) => (done[0]?.how === 'refused' ? done[0].said : `not refused: ${done[0]?.how}`),
    (error: unknown) => (error instanceof Error ? error.message : String(error)),
  )

let failed = 0
async function check(name: string, body: () => Promise<string | null>) {
  fresh()
  const wrong = await body().catch((error: unknown) => `threw: ${error instanceof Error ? error.message : String(error)}`)
  if (wrong) failed += 1
  console.log(wrong ? `FAIL  ${name}: ${wrong}` : `ok    ${name}`)
}
const expectSaid = (said: string, wanted: string) => (said.includes(wanted) ? null : `said "${said}", wanted "${wanted}"`)

await check('a word that is not vX.Y.Z is refused', async () => expectSaid(await refusal({ tag: 'latest' }), 'a tag is vX.Y.Z'))
await check('a tag that does not exist is refused', async () => expectSaid(await refusal({ tag: 'v0.1.7' }), 'there is no tag v0.1.7'))
await check('a lightweight tag is refused', async () => {
  commit(KIT, { 'package.json': JSON.stringify({ version: '0.1.2' }) }, { name: 'v0.1.2', light: true })
  return expectSaid(await refusal({ tag: 'v0.1.2' }), 'v0.1.2 is not an annotated tag')
})
await check('a tag off main is refused', async () => {
  commit(KIT, { 'package.json': JSON.stringify({ version: '0.1.3' }) }, { name: 'v0.1.3' }, 'side')
  return expectSaid(await refusal({ tag: 'v0.1.3' }), 'v0.1.3 is not on main')
})
await check('a tag whose package.json says another version is refused', async () => {
  commit(KIT, { 'package.json': JSON.stringify({ version: '0.1.9' }) }, { name: 'v0.1.4' })
  return expectSaid(await refusal({ tag: 'v0.1.4' }), "v0.1.4's package.json says 0.1.9")
})
await check('a branch of its name holding something else is never pushed over', async () => {
  const theirs = commit('kehikko-vibe', { 'other.txt': 'mine\n' }, undefined, 'agent-kit-v0.1.1')
  const said = await refusal({})
  const after = sh(bare('kehikko-vibe'), 'rev-parse', 'agent-kit-v0.1.1')
  return expectSaid(said, 'is already there with something else on it') ?? (after === theirs ? null : `the branch moved from ${theirs} to ${after}`)
})
await check('only the pin, the version, the lock and the note change, in one commit off main, and main stays', async () => {
  const before = sh(bare('kehikko-vibe'), 'rev-parse', 'main')
  const done = await bump(ask(), world())
  if (done[0]?.how !== 'opened') return `it ${done[0]?.how}: ${done[0]?.said}`
  const changed = sh(bare('kehikko-vibe'), 'diff', '--name-only', 'main', 'agent-kit-v0.1.1').split('\n').sort().join(', ')
  const commits = sh(bare('kehikko-vibe'), 'rev-list', '--count', 'main..agent-kit-v0.1.1')
  const main = sh(bare('kehikko-vibe'), 'rev-parse', 'main')
  if (changed !== 'bun.lock, notes/0.3.10.md, package.json') return `it changed ${changed}`
  if (commits !== '1') return `${commits} commits`
  return main === before ? null : 'main moved'
})
await check('an install that writes another file is refused, and nothing is pushed', async () => {
  const before = heads()
  const at = world({
    install: async (dir) => {
      await world().install(dir)
      writeFileSync(join(dir, 'stray.txt'), 'x\n')
    },
  })
  const said = await refusal({}, at)
  return expectSaid(said, 'the install changed other files') ?? (JSON.stringify(heads()) === JSON.stringify(before) ? null : 'a branch was pushed')
})
await check('an install that moves another package in the lock is refused', async () => {
  const at = world({ install: async (dir) => writeFileSync(join(dir, 'bun.lock'), lockOf('v0.1.1', tagged('v0.1.1'), '1.0.1')) })
  return expectSaid(await refusal({}, at), 'the install moved something else in bun.lock')
})
await check('--dry-run pushes nothing and opens nothing', async () => {
  const before = heads()
  const at = world()
  const done = await bump(ask({ dryRun: true, modules: [...MODULES] }), at)
  if (done.some((one) => one.how !== 'would open')) return done.map((one) => `${one.module}: ${one.how}`).join(', ')
  if (at.opened.length) return `opened ${at.opened.join(', ')}`
  return JSON.stringify(heads()) === JSON.stringify(before) ? null : 'a branch was pushed'
})

rmSync(SCRATCH, { recursive: true, force: true })
if (failed) {
  console.error(`${failed} of what dev/bump.ts must never do, it did.`)
  process.exit(1)
}
