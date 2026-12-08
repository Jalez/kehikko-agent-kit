import { afterAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { MODULES, bump, noteIssue, read, type Ask, type World } from '../dev/bump.ts'

/*
 * `dev/bump.ts` against bare repositories in a scratch folder. git may speak only the file protocol here,
 * so no test can reach a real repository whatever it is told; `gh` and the installer are stand-ins.
 */

/* Many small git processes, on a machine that may be busy. */
setDefaultTimeout(60_000)

const SCRATCH = mkdtempSync(join(tmpdir(), 'agent-kit-bump-test-'))
const SAVED: Record<string, string | undefined> = {}
const set = (name: string, value: string) => {
  SAVED[name] = process.env[name]
  process.env[name] = value
}
/*
 * bump's own scratch clones go in a temp folder of this file's: counting them in the shared one
 * would count another test file's, or another run's, made at the same time.
 */
const TEMP = join(SCRATCH, 'tmp')
mkdirSync(TEMP)
set('TMPDIR', TEMP)
set('GIT_ALLOW_PROTOCOL', 'file')
set('GIT_CONFIG_GLOBAL', '/dev/null')
set('GIT_CONFIG_NOSYSTEM', '1')
for (const who of ['AUTHOR', 'COMMITTER']) {
  set(`GIT_${who}_NAME`, 'Test')
  set(`GIT_${who}_EMAIL`, 'test@example.invalid')
}
afterAll(() => {
  for (const [name, value] of Object.entries(SAVED)) {
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
  }
  rmSync(SCRATCH, { recursive: true, force: true })
})

let base = ''
let count = 0
const sh = (dir: string, ...args: string[]) => {
  const done = Bun.spawnSync(['git', '-C', dir, ...args], { env: process.env })
  if (done.exitCode !== 0) throw new Error(`git ${args.join(' ')}: ${done.stderr}`)
  return done.stdout.toString().trim()
}
const bare = (repo: string) => join(base, `${repo}.git`)
/** A commit on a repository's main, tagged when asked. */
function commit(repo: string, files: Record<string, string>, tag?: { name: string; light?: boolean }, branch = 'main') {
  const dir = join(base, 'work', repo)
  if (!existsSync(bare(repo))) {
    mkdirSync(dir, { recursive: true })
    sh(base, 'init', '-q', '--bare', '-b', 'main', bare(repo))
    sh(dir, 'init', '-q', '-b', 'main')
    sh(dir, 'remote', 'add', 'origin', bare(repo))
  }
  if (branch !== 'main') sh(dir, 'switch', '-q', '-c', branch)
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  sh(dir, 'add', '-A')
  sh(dir, 'commit', '-q', '--allow-empty', '-m', 'x')
  if (tag) sh(dir, 'tag', ...(tag.light ? [tag.name] : ['-a', tag.name, '-m', tag.name]))
  sh(dir, 'push', '-q', 'origin', branch, '--tags')
  if (branch !== 'main') sh(dir, 'switch', '-q', 'main')
  return sh(dir, 'rev-parse', 'HEAD')
}

const KIT = 'kehikko-agent-kit'
const pinned = (tag: string) => `git+https://github.com/Jalez/kehikko-agent-kit.git#${tag}`
const manifest = (version: string, tag: string | null) =>
  `${JSON.stringify({ name: 'x', version, dependencies: { other: '^1.0.0', ...(tag ? { 'kehikot-agent-kit': pinned(tag) } : {}) } }, null, 2)}\n`
const lockOf = (tag: string, hash: string, other = '1.0.0') =>
  `{\n  "deps": {\n    "kehikot-agent-kit": "${pinned(tag)}",\n    "other": "^1.0.0",\n  },\n  "packages": {\n    "kehikot-agent-kit": ["kehikot-agent-kit@github:Jalez/kehikko-agent-kit#${hash.slice(0, 7)}"],\n    "other": ["other@${other}"],\n  }\n}\n`
const tagged = (tag: string) => sh(bare(KIT), 'rev-parse', `refs/tags/${tag}`)

interface Pull { repo: string; branch: string; title: string; body: string; state: string }
function world(over: Partial<World> = {}) {
  const pulls: Pull[] = []
  const said: string[] = []
  const its: World & { pulls: Pull[]; said: string[] } = {
    pulls,
    said,
    url: (repo) => bare(repo),
    install: async (dir) => {
      const tag = /#(v[\d.]+)"/.exec(readFileSync(join(dir, 'package.json'), 'utf8'))![1]!
      writeFileSync(join(dir, 'bun.lock'), lockOf(tag, tagged(tag)))
    },
    frozen: async () => {},
    pull: async (repo, branch) => {
      const one = pulls.find((it) => it.repo === repo && it.branch === branch)
      return one ? { url: `pr:${repo}`, state: one.state } : null
    },
    open: async (repo, branch, title, body) => {
      pulls.push({ repo, branch, title, body, state: 'OPEN' })
      return `pr:${repo}`
    },
    say: (line) => void said.push(line),
    ...over,
  }
  return its
}

const NOTE = '- **Internal: nothing looks or works differently.** A shared part was updated.\n'
const asks = (over: Partial<Ask> = {}): Ask => ({ tag: 'v0.1.1', modules: ['vibe', 'opencode'], note: NOTE, dryRun: false, ...over })
const branches = (repo: string) => sh(bare(repo), 'for-each-ref', '--format=%(refname:short)', 'refs/heads').split('\n').sort()
const show = (repo: string, file: string) => sh(bare(repo), 'show', `agent-kit-v0.1.1:${file}`)
const heads = () => MODULES.map((one) => sh(bare(`kehikko-${one}`), 'for-each-ref'))

beforeEach(() => {
  count += 1
  base = join(SCRATCH, String(count))
  mkdirSync(base)
  for (const version of ['0.1.0', '0.1.1']) commit(KIT, { 'package.json': JSON.stringify({ version }) }, { name: `v${version}` })
  /* Every agent module, at versions of their own; one past 1.0. */
  MODULES.forEach((one, index) => {
    const version = `${index === 0 ? 1 : 0}.${index + 9}.9`
    commit(`kehikko-${one}`, { 'package.json': manifest(version, 'v0.1.0'), 'bun.lock': lockOf('v0.1.0', tagged('v0.1.0')), '.gitignore': 'node_modules\n' }, { name: `v${version}` })
  })
})

describe('a pin moved', () => {
  test('in all five modules: one branch and one pull request each, and main untouched', async () => {
    const before = MODULES.map((one) => sh(bare(`kehikko-${one}`), 'rev-parse', 'main'))
    const at = world()
    const done = await bump(asks({ modules: [...MODULES] }), at)
    expect(done.map((one) => [one.module, one.how])).toEqual(MODULES.map((one) => [one, 'opened']))
    expect(at.pulls.map((one) => [one.repo, one.branch])).toEqual(MODULES.map((one) => [`kehikko-${one}`, 'agent-kit-v0.1.1']))
    for (const one of MODULES) expect(branches(`kehikko-${one}`)).toEqual(['agent-kit-v0.1.1', 'main'])
    expect(MODULES.map((one) => sh(bare(`kehikko-${one}`), 'rev-parse', 'main'))).toEqual(before)
  })

  test('the pin, the next patch version, the lock and the note, and no other file', async () => {
    const at = world()
    await bump(asks({ modules: ['vibe'], commitEnd: 'Signed: me', prEnd: 'From: me' }), at)
    const pkg = JSON.parse(show('kehikko-vibe', 'package.json'))
    expect(pkg.version).toBe('0.12.10')
    expect(pkg.dependencies).toEqual({ other: '^1.0.0', 'kehikot-agent-kit': pinned('v0.1.1') })
    expect(show('kehikko-vibe', 'notes/0.12.10.md')).toBe(`Kind: fix\n\n${NOTE.trim()}`)
    expect(sh(bare('kehikko-vibe'), 'diff', '--name-only', 'main', 'agent-kit-v0.1.1').split('\n').sort()).toEqual(['bun.lock', 'notes/0.12.10.md', 'package.json'])
    expect(sh(bare('kehikko-vibe'), 'rev-list', '--count', 'main..agent-kit-v0.1.1')).toBe('1')
    expect(sh(bare('kehikko-vibe'), 'log', '-1', '--format=%B', 'agent-kit-v0.1.1')).toBe('chore: kehikot-agent-kit v0.1.1 (0.12.10)\n\nSigned: me')
    expect(at.pulls[0]!.body).toEndWith('From: me\n')
  })

  test('dry: everything is worked out and printed, and nothing is pushed or opened', async () => {
    const before = heads()
    const at = world()
    const done = await bump(asks({ dryRun: true }), at)
    expect(done.map((one) => one.how)).toEqual(['would open', 'would open'])
    expect(done[0]!.said).toBe('agent-kit-v0.1.1: v0.1.0 → v0.1.1, 0.12.9 → 0.12.10')
    expect(at.said.join('\n')).toContain('+  "version": "0.12.10"')
    expect(at.pulls).toEqual([])
    expect(heads()).toEqual(before)
  })

  test('the scratch clones are gone afterwards, however it ended', async () => {
    expect(tmpdir()).toBe(TEMP)
    const clones = () => readdirSync(TEMP).filter((one) => one.startsWith('agent-kit-bump-')).length
    await bump(asks({ dryRun: true }), world())
    await bump(asks({ tag: 'v9.9.9' }), world()).catch(() => {})
    expect(clones()).toBe(0)
  })
})

describe('run again', () => {
  test('an open, merged or closed pull request is left alone', async () => {
    for (const state of ['OPEN', 'MERGED', 'CLOSED']) {
      const at = world()
      at.pulls.push({ repo: 'kehikko-vibe', branch: 'agent-kit-v0.1.1', title: '', body: '', state })
      expect(await bump(asks({ modules: ['vibe'] }), at)).toEqual([{ module: 'vibe', how: 'nothing to do', said: `pr:kehikko-vibe (${state.toLowerCase()})` }])
      expect(branches('kehikko-vibe')).toEqual(['main'])
    }
  })

  test('a module already on the version has nothing to do', async () => {
    commit('kehikko-vibe', { 'package.json': manifest('0.12.9', 'v0.1.1') })
    expect((await bump(asks({ modules: ['vibe'] }), world()))[0]).toMatchObject({ how: 'nothing to do', said: 'already on v0.1.1' })
  })

  test('a push whose pull request did not open is picked up, and not pushed over', async () => {
    let refuse = true
    const at = world()
    const open = at.open
    at.open = async (...args) => {
      if (refuse) throw new Error('GitHub is down')
      return open(...args)
    }
    expect((await bump(asks({ modules: ['vibe'] }), at))[0]).toMatchObject({ how: 'refused', said: 'GitHub is down' })
    const pushed = sh(bare('kehikko-vibe'), 'rev-parse', 'agent-kit-v0.1.1')
    refuse = false
    expect((await bump(asks({ modules: ['vibe'] }), at))[0]!.how).toBe('opened')
    expect(sh(bare('kehikko-vibe'), 'rev-parse', 'agent-kit-v0.1.1')).toBe(pushed)
  })

  test('a branch of that name with something else on it is never pushed over', async () => {
    commit('kehikko-vibe', { 'mine.txt': 'work' }, undefined, 'agent-kit-v0.1.1')
    const mine = sh(bare('kehikko-vibe'), 'rev-parse', 'agent-kit-v0.1.1')
    expect((await bump(asks({ modules: ['vibe'] }), world()))[0]!.how).toBe('refused')
    expect(sh(bare('kehikko-vibe'), 'rev-parse', 'agent-kit-v0.1.1')).toBe(mine)
  })
})

describe('what is refused', () => {
  const refusal = async (ask: Partial<Ask>, over: Partial<World> = {}) => {
    const before = heads()
    const said = await bump(asks({ modules: ['vibe'], ...ask }), world(over)).then((done) => done[0]!.said, (error: Error) => error.message)
    expect(heads()).toEqual(before)
    return said
  }

  test('a tag that is not a release: missing, lightweight, off main, or saying another version', async () => {
    expect(await refusal({ tag: 'v0.1.7' })).toBe('there is no tag v0.1.7')
    expect(await refusal({ tag: 'main' })).toContain('a tag is vX.Y.Z')
    commit(KIT, { 'package.json': JSON.stringify({ version: '0.1.2' }) }, { name: 'v0.1.2', light: true })
    expect(await refusal({ tag: 'v0.1.2' })).toBe('v0.1.2 is not an annotated tag')
    commit(KIT, { 'package.json': JSON.stringify({ version: '0.1.3' }) }, { name: 'v0.1.4' })
    expect(await refusal({ tag: 'v0.1.4' })).toBe("v0.1.4's package.json says 0.1.3")
    commit(KIT, { 'package.json': JSON.stringify({ version: '0.1.5' }) }, { name: 'v0.1.5' }, 'elsewhere')
    expect(await refusal({ tag: 'v0.1.5' })).toBe('v0.1.5 is not on main')
  })

  test('a module that is not one, has not adopted the kit, is pinned to no tag, or is ahead', async () => {
    expect(await refusal({ modules: ['vibe', 'kanban'] })).toContain('no such module: kanban')
    expect(await refusal({ modules: [] })).toContain('name the modules')
    commit('kehikko-vibe', { 'package.json': manifest('0.12.9', null) })
    expect(await refusal({})).toContain('does not depend on')
    commit('kehikko-vibe', { 'package.json': manifest('0.12.9', 'main') })
    expect(await refusal({})).toContain('not an exact tag')
    commit('kehikko-vibe', { 'package.json': manifest('0.12.9', 'v0.2.0') })
    expect(await refusal({})).toContain('newer than v0.1.1')
  })

  test('a module whose own version is not released yet', async () => {
    commit('kehikko-vibe', { 'package.json': manifest('0.12.10', 'v0.1.0') })
    expect(await refusal({})).toContain('0.12.10 is not released yet')
  })

  test('an install that moved anything else, in the lock or out of it', async () => {
    const tag = () => tagged('v0.1.1')
    expect(await refusal({}, { install: async (dir) => writeFileSync(join(dir, 'bun.lock'), lockOf('v0.1.1', tag(), '1.0.1')) })).toContain('moved something else in bun.lock')
    expect(await refusal({}, { install: async (dir) => { writeFileSync(join(dir, 'bun.lock'), lockOf('v0.1.1', tag())); writeFileSync(join(dir, 'stray'), '') } })).toContain('changed other files')
    expect(await refusal({}, { install: async () => {} })).toContain('changed other files')
  })

  test('a lock that resolves the kit to something that is not the tag', async () => {
    expect(await refusal({}, { install: async (dir) => writeFileSync(join(dir, 'bun.lock'), lockOf('v0.1.1', 'deadbeefdeadbeef')) })).toContain('which is not v0.1.1')
  })

  test('a lock that does not install as it is', async () => {
    expect(await refusal({}, { frozen: async () => { throw new Error('lockfile had changes') } })).toBe('lockfile had changes')
  })

  test('a note the release would refuse, or that says its own kind', () => {
    expect(noteIssue(NOTE)).toBeNull()
    expect(noteIssue('nothing')).toBe('the note has no bullets')
    expect(noteIssue('- TODO write it')).toContain('placeholder')
    expect(noteIssue('- Bug fixes and improvements')).toContain('generic')
    expect(noteIssue(`Kind: feature\n\n${NOTE}`)).toContain('Kind')
  })

  test('one refused module does not stop the next', async () => {
    commit('kehikko-vibe', { 'package.json': manifest('0.12.9', null) })
    expect((await bump(asks(), world())).map((one) => one.how)).toEqual(['refused', 'opened'])
  })

  test('a word on the command line nobody knows, or a flag without its value', () => {
    expect(read(['v0.1.1', '--modules', 'vibe, opencode', '--dry-run'])).toEqual({ tag: 'v0.1.1', modules: ['vibe', 'opencode'], note: '', dryRun: true })
    for (const words of [['v0.1.1', '--dryrun'], ['v0.1.1', 'v0.1.2'], ['v0.1.1', '--modules', '--dry-run']]) expect(() => read(words)).toThrow()
  })
})

test('no test here can reach a real repository', () => {
  const done = Bun.spawnSync(['git', 'ls-remote', 'https://github.com/Jalez/kehikko-agent-kit.git'], { env: process.env })
  expect(done.exitCode).not.toBe(0)
  expect(done.stderr.toString()).toContain("transport 'https' not allowed")
})
