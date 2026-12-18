import { describe, expect, test } from 'bun:test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

/*
 * The rules in CLAUDE.md that a machine can hold, over every file this package ships.
 */

const ROOT = join(import.meta.dir, '..')
const files = (dir: string): string[] =>
  readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((one) => one.isFile())
    .map((one) => relative(ROOT, join(one.parentPath, one.name)))
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8')
const json = (file: string) => JSON.parse(read(file))

const pkg = json('package.json')
const source = files('src')
const shipped = [...source, ...files('dist')]
/* Comments may say why a thing is not used; only code is held to the code rules. */
const code = (file: string) => read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
/* Every specifier a file imports, whatever way it spells it. */
const imports = (file: string) =>
  [...code(file).matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([^'"]+)['"]/g)].map((one) => one[1]!)

test('there is something to check', () => {
  expect(source.length).toBeGreaterThan(0)
  expect(imports('src/page/keep-last.ts').sort()).toEqual(['kehikot-module-protocol/client', 'react'])
})

describe('what may not be in the kit', () => {
  test('the folder a file is in: once bundled it is the module’s, not this package’s', () => {
    for (const file of shipped) expect([file, /import\.meta\.(dir|dirname|path|file|filename|url)\b|__dirname|__filename/.test(code(file))]).toEqual([file, false])
  })

  test('a program, a vendor or a module, in code or in a comment', () => {
    const named = /claude|anthropic|codex|openai|antigravity|gemini|\bvibe\b|mistral|opencode|copilot|kehikot\.[a-z]+['"`]/i
    for (const file of shipped) expect([file, read(file).match(named)?.[0] ?? null]).toEqual([file, null])
  })

  test('somewhere on the machine: no home folder, no environment, no process of its own', () => {
    for (const file of shipped) expect([file, /process\.env|homedir\s*\(|Bun\.spawn|child_process/.test(code(file))]).toEqual([file, false])
  })

  test('a file only in the record, at a path the module passes in', () => {
    /* `src/record/x.ts` and `dist/record/x.js` alike: the folder under the top one. */
    const files = /Bun\.(file|write)\s*\(|['"](node:)?fs(\/promises)?['"]/
    for (const file of shipped) expect([file, file.split('/')[1] !== 'record' && files.test(code(file))]).toEqual([file, false])
  })
})

describe('page code', () => {
  const page = shipped.filter((file) => file.split('/')[1] === 'page')

  test('imports nothing a browser does not have, and nothing outside page/', () => {
    /* Beyond React and the protocol's client: its find bar over an emulator (`client/find`), and the emulator
       itself, which every agent module's page already has and which is nothing but browser code. `page/terminal-view`
       alone imports these four; its stylesheet stays the module's import. Nothing else is let in. */
    const allowed = new Set(['react', 'kehikot-module-protocol/client', 'kehikot-module-protocol/client/find', '@xterm/xterm', '@xterm/addon-fit', '@xterm/addon-search'])
    const emulator = (from: string) => from.startsWith('@xterm/') || from === 'kehikot-module-protocol/client/find'
    for (const file of page) {
      for (const from of imports(file)) {
        const within = from.startsWith('./')
        expect([file, from, within || allowed.has(from)]).toEqual([file, from, true])
        expect([file, from, emulator(from) && !/\/page\/terminal-view\.(d\.ts|js|ts)$/.test(file)]).toEqual([file, from, false])
      }
    }
  })

  test('builds for a browser, with what it shares left to the module', async () => {
    for (const [name, at] of Object.entries(pkg.exports as Record<string, { default: string }>)) {
      if (!name.startsWith('./page/')) continue
      const built = await Bun.build({ entrypoints: [join(ROOT, at.default)], target: 'browser', external: ['react', 'kehikot-module-protocol', '@xterm/*'] })
      expect([name, built.success]).toEqual([name, true])
    }
  })
})

describe('what a module installs', () => {
  test('every source file is exported, and every export is there and typed', () => {
    const exported = Object.entries(pkg.exports as Record<string, string | { types: string; default: string }>).filter(([name]) => name !== './package.json')
    expect(exported.map(([name]) => name).sort()).toEqual(source.map((file) => file.replace(/^src/, '.').replace(/\.tsx?$/, '')).sort())
    for (const [name, at] of exported) {
      if (typeof at === 'string') throw new Error(name)
      expect([name, at.types, at.default]).toEqual([name, `./dist/${name.slice(2)}.d.ts`, `./dist/${name.slice(2)}.js`])
      expect(existsSync(join(ROOT, at.types)) && existsSync(join(ROOT, at.default))).toBe(true)
    }
  })

  test('no copy of anything of its own: whatever it imports is a peer, and nothing is a dependency', () => {
    expect(pkg.dependencies).toBeUndefined()
    const peers = Object.keys(pkg.peerDependencies)
    /* The runtime's own modules (`node:…`) are no package, and are imported only by the record, which alone reads files. */
    for (const file of shipped) {
      const own = imports(file).filter((one) => one.startsWith('node:'))
      expect([file, file.split('/')[1] !== 'record' ? own : []]).toEqual([file, []])
      expect([file, own.filter((one) => !['node:fs', 'node:path'].includes(one))]).toEqual([file, []])
    }
    const used = new Set(shipped.flatMap(imports).filter((one) => !one.startsWith('.') && !one.startsWith('node:')).map((one) => one.split('/').slice(0, one.startsWith('@') ? 2 : 1).join('/')))
    expect([...used].sort()).toEqual(peers.sort())
    /* Optional, so an install without one never fetches a package of that name from a registry: the
       protocol is not on npm, and its name there is nobody's. */
    for (const peer of peers) expect(pkg.peerDependenciesMeta[peer]).toEqual({ optional: true })
  })

  test('nothing runs when it is installed', () => {
    for (const hook of ['preinstall', 'install', 'postinstall', 'prepare']) expect(pkg.scripts[hook]).toBeUndefined()
  })
})

describe('the copies the agent modules hold (`kehikot-check-copies`, in the protocol)', () => {
  const copies = json('copies.json')

  test('copies.json names each module once, records a whole count and copied lines, and gives a reason for every allowance', () => {
    expect(Object.keys(copies).sort()).toEqual(['allow', 'copied', 'count', 'modules'])
    expect(Number.isInteger(copies.copied) && copies.copied >= 0).toBe(true)
    expect(copies.modules.every((one: unknown) => typeof one === 'string' && /^[\w.-]+\/[\w.-]+$/.test(one))).toBe(true)
    expect(new Set(copies.modules).size).toBe(copies.modules.length)
    expect(Number.isInteger(copies.count) && copies.count >= 0).toBe(true)
    for (const one of copies.allow) {
      const keyed = typeof one.hash === 'string' || typeof one.name === 'string'
      expect([one, keyed && typeof one.reason === 'string' && one.reason.trim().length > 0]).toEqual([one, true])
    }
  })

  test('is shipped, for a module’s check to read', () => {
    expect(pkg.files).toContain('copies.json')
  })
})

describe('the oldest protocol it runs on', () => {
  const floor = /^>=(\d+\.\d+\.\d+) <3$/.exec(pkg.peerDependencies['kehikot-module-protocol'])?.[1]

  test('is stated once, and is the one these tests are typed against in the lock', () => {
    expect(floor).toBeDefined()
    expect(pkg.devDependencies['kehikot-module-protocol']).toBe(`git+https://github.com/Jalez/kehikko-protocol.git#v${floor}`)
  })

  test('is not newer than the protocol installed here', () => {
    /* The floor itself, except in CI's second run, which installs the newest. */
    expect(Bun.semver.satisfies(json('node_modules/kehikot-module-protocol/package.json').version, pkg.peerDependencies['kehikot-module-protocol'])).toBe(true)
  })
})

describe('what the kit says the protocol says', () => {
  /* The footer's limits are the protocol's, said here so the page need not import them at load (was footer.test). */
  test('FOOTER_LIMITS are the protocol’s LIMITS', async () => {
    const { LIMITS } = await import('kehikot-module-protocol')
    const { FOOTER_LIMITS } = await import('../src/page/footer.ts')
    for (const [name, most] of Object.entries(FOOTER_LIMITS) as [string, number][]) expect([name, most]).toEqual([name, LIMITS[name as keyof typeof LIMITS]])
  })
})

/* The preload (test/setup.ts) leaves no variable a running Kehikot app hands the programs it starts: a check that
   read one would talk to the person's app (was no-app-environment.test). */
test('no variable of a running app reaches a check', () => {
  expect(Object.keys(process.env).filter((name) => name.startsWith('KEHIKOT_') || name.startsWith('KEHIKKO_'))).toEqual([])
})
