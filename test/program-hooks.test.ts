import { expect, test } from 'bun:test'
import { sessionAliases, SIGNALS, sessionIdentity } from '../src/serve/program-hooks.ts'
import { StatusStream } from '../src/serve/status-stream.ts'
import { installerOutput, installer, installLine } from '../src/serve/installer-output.ts'
import { spellings } from '../src/record/session-paths.ts'
import { RESEARCH_WORDS } from '../src/serve/research.ts'

test('aliases validate both ids, notify, and refresh before eviction', () => {
  const seen = new Set<string>()
  const { learnSession, learnedSession } = sessionAliases(/^\d+$/, id => seen.add(id))
  learnSession('x', '9')
  learnSession('0', 'x')
  expect(seen.size).toBe(0)
  for (let i = 0; i < 1024; i++) learnSession(String(i), '2')
  learnSession('0', '3')
  learnSession('1024', '4')
  expect(learnedSession('0')).toBe('3')
  expect(learnedSession('1')).toBeNull()
  expect(seen.has('3')).toBe(true)
})

test('status bodies survive every split and either terminator', () => {
  const input = 'abc\x1b]7501;?\x07\x1b]7501;state=done\x1b\\'
  for (let i = 0; i <= input.length; i++) {
    const reader = new StatusStream(100)
    expect([...reader.feed(input.slice(0, i)), ...reader.feed(input.slice(i))]).toEqual(['?', 'state=done'])
  }
  const short = new StatusStream(8)
  short.feed('\x1b]7501;long')
  expect(short.feed('\x07')).toEqual([])
})

test('installer output and override', () => {
  const setup = installer(() => ({ LINE: 'custom' }), 'LINE', () => ({ line: 'default' }), () => 'bin')
  expect(setup.install().line).toBe('custom')
  expect(setup.install({}).line).toBe('default')
  expect(setup.installEnvironment({}).PATH).toBe('bin')
  const output = installerOutput(/\x1b\[0m/g)
  expect(output.deniedWrite('EA\x1b[0mCCES\r')).toBe(true)
  expect(installLine('new', { line: 'old', source: 'source' })).toEqual({ line: 'new', source: 'source' })
})

test('session rules and research words', () => {
  expect(sessionIdentity(/^a$/, async () => null, async () => null, async () => []).isId('b')).toBe(false)
  expect(SIGNALS.AskUser).toBe('needs-you')
  expect(RESEARCH_WORDS.test('Investigate this')).toBe(true)
  expect([...spellings('missing-folder-for-test')]).toEqual(['missing-folder-for-test'])
})
