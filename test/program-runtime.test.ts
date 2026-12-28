import { expect, test } from 'bun:test'
import { bunPty, nodePty } from '../src/run/pty.ts'
import { findProgram, helpProbe, npmPrefixLookup, capabilityCache, packagePaths, machinePath, sessionEnvironment } from '../src/record/program-discovery.ts'

test('the terminal preserves argv, early split output, pid and shutdown order', async () => {
  for (const expose of [false, true]) {
    const calls: unknown[] = []
    const terminal = {
      closed: false,
      close() { calls.push('close'); this.closed = true },
      write(text: string) { calls.push(text) },
      resize(cols: number, rows: number) { calls.push([cols, rows]) },
    }
    const exit = Promise.withResolvers<number>()
    const pty = bunPty((argv, options) => {
      expect(argv).toEqual(['fixture', 'one two'])
      expect(options.env).toEqual({ KEEP: '' })
      expect(options.cwd).toBe('/fixture')
      const bytes = new TextEncoder().encode('ä')
      options.terminal.data(null, bytes.slice(0, 1))
      options.terminal.data(null, bytes.slice(1))
      return { pid: 73, terminal, exited: exit.promise, kill(signal) { calls.push(signal) } }
    }, expose, 'fixture', ['one two'], { name: 'term', cols: 40, rows: 20, cwd: '/fixture', env: { KEEP: '', OMIT: undefined } }, 'missing terminal')
    expect(pty.pid).toBe(73)
    expect('closed' in pty).toBe(expose)
    pty.onData(text => calls.push(text))
    pty.onData(() => calls.push('replayed twice'))
    pty.onExit(({ exitCode }) => calls.push(exitCode))
    pty.write('input')
    pty.resize(80, 24)
    pty.kill()
    pty.write('ignored')
    expect(pty.closed).toBe(expose ? true : undefined)
    exit.resolve(7)
    await exit.promise
    expect(calls).toEqual(['ä', 'input', [80, 24], 'SIGHUP', 'close', 7, 'close'])
  }
})

test('native terminal forwards the explicit signal and exposes only the exit code', () => {
  const calls: unknown[] = []
  const pty = nodePty({
    pid: 11, write() {}, resize() {}, onData() {},
    kill(signal) { calls.push(signal) },
    onExit(listener) { const result = { exitCode: 2, signal: 5 }; listener(result) },
  })
  pty.kill('SIGTERM')
  pty.onExit(result => calls.push(result))
  expect(calls).toEqual(['SIGTERM', { exitCode: 2 }])
})

test('search deduplicates PATH before a lazy prefix fallback and caches misses per provider', () => {
  let answer = 'relative'
  const provider = () => npmPrefixLookup(() => '/fixture', () => '/tools', env => env, (args, options) => {
    expect(args).toEqual(['prefix', '-g'])
    expect(options.env.PATH).toBe('/tools')
    return answer
  })
  const cache = provider()
  expect(cache({})).toBeNull()
  answer = '/other\n'
  expect(cache({})).toBeNull()
  expect(provider()({})).toBe('/other')
  expect(cache({ PATH: '/changed' })).toBe('/other')
  const found = findProgram('no-such-fixture', { PATH: '/a:/a' }, ['/a', '/b'], {
    prefix: () => '/fixture', native: file => file,
  })
  expect(found).toEqual({ file: null, looked: ['/a', '/b', '/fixture/bin'], usual: ['/a', '/b', '/fixture/bin'] })
})

test('probes keep arguments separate and capture stderr only when requested', async () => {
  for (const stderr of [true, false]) {
    const answer = helpProbe((args, options, done) => {
      expect(args[1]?.includes('2>&1')).toBe(stderr)
      expect(args.slice(2)).toEqual(['fixture', 'one two'])
      expect(options.timeout).toBe(8000)
      done(null, 'help')
      return { on() {} }
    }, stderr)
    expect(await answer('fixture', ['one two'])).toBe('help')
  }
})

test('session variables and executable caches stay isolated', () => {
  const env = { HOME: '/fixture', KEHIKOT_ORIGINS: 'https://fixture.invalid', FIXTURE_NESTED: 'nested', FIXTURE_KEEP: 'ok' }
  const clean = sessionEnvironment(env, ['FIXTURE_NESTED'])
  expect(clean.FIXTURE_KEEP).toBe('ok')
  expect(clean.FIXTURE_NESTED).toBeUndefined()
  expect(env.FIXTURE_NESTED).toBe('nested')
  const cache = capabilityCache<boolean>()
  cache('/missing-fixture').remember(true)
  expect(cache('/missing-fixture').known).toBe(true)
  expect(capabilityCache<boolean>()('/missing-fixture').known).toBeUndefined()
})

test('tool path distinguishes empty override from absent and keeps PATH first', () => {
  const paths = packagePaths('TOOLS', (env, path) => machinePath(env.ROOT, path))
  expect(paths.toolDirs({ ROOT: '/fixture' })).toEqual(['/fixture/opt/homebrew/bin', '/fixture/usr/local/bin'])
  expect(paths.toolDirs({ TOOLS: '' })).toEqual([])
  expect(paths.installPath({ PATH: '/a:/b', TOOLS: '/b:/c' })).toBe('/a:/b:/c:/usr/bin:/bin')
})
