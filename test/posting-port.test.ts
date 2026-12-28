import { expect, test } from 'bun:test'
import { folderResolver, postingFor, saidVars } from '../src/serve/posting-port.ts'

test('file and git reads stay bounded and failures yield null', async () => {
  const limit = 20 * 1024 * 1024
  const reads: string[] = []
  const port = postingFor({
    home: () => '/home', env: () => ({ PATH: '/bin', GIT_OPTIONAL_LOCKS: '1' }),
    stat: async file => ({ isFile: () => file !== 'pipe', size: file === 'large' ? limit + 1 : limit }),
    readFile: async file => {
      reads.push(file)
      if (file === 'missing') throw Error()
      return 'body'
    },
    execFile(command, args, options, done) {
      expect(command).toBe('git')
      expect(options).toEqual({
        cwd: '/repo', timeout: 10000, maxBuffer: limit,
        env: { PATH: '/bin', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
      })
      done(args[0] === 'fail' ? Error() : null, 'output')
    },
    hostOrigins: () => [], launchKey: () => null,
  })({ TMPDIR: '/tmp' })
  expect(port.home).toBe('/home')
  expect(port.vars).toEqual({ TMPDIR: '/tmp' })
  for (const file of ['pipe', 'large', 'missing']) expect(await port.read(file)).toBeNull()
  expect(await port.read('ok')).toBe('body')
  expect(reads).toEqual(['missing', 'ok'])
  expect(await port.git('/repo', ['show'])).toBe('output')
  expect(await port.git('/repo', ['fail'])).toBeNull()
  expect(await port.judge({ target: null, fields: [] })).toBeNull()
})

test('command folder precedence and absolute temporary paths', () => {
  const folder = folderResolver((a, b) => a + '/' + b)
  expect(folder({ Cwd: 'first', cwd: '/second' }, '/base')).toBe('/base/first')
  expect(folder({ cwd: '', workdir: '/third' }, null)).toBe('/third')
  expect(folder({ cwd: 'relative' }, null)).toBeNull()
  expect(folder({}, '/base')).toBe('/base')
  for (const tmpdir of ['relative', '/'.repeat(1025)]) expect(saidVars(new URLSearchParams({ tmpdir }))).toEqual({})
  expect(saidVars(new URLSearchParams({ tmpdir: '/tmp' }))).toEqual({ TMPDIR: '/tmp' })
})
