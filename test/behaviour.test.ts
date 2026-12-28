import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { installedPackages } from '../src/behaviour/module-checks.ts'
import { terminalInput, terminalReports, trustLine } from '../src/behaviour/stand-in.ts'

test('the consumer pin, installed version, peer range and nested dependencies are independent observations', () => {
  const root = '/consumer'
  const kit = '/consumer/node_modules/kehikot-agent-kit'
  const manifests = new Map([
    [root + '/package.json', JSON.stringify({ dependencies: { 'kehikot-agent-kit': 'wrong-tag' } })],
    [kit + '/package.json', JSON.stringify({ version: '2.0.0', peerDependencies: { 'kehikot-module-protocol': '^3.0.0' } })],
    ['/consumer/node_modules/kehikot-module-protocol/package.json', JSON.stringify({ version: '2.9.9' })],
  ])
  const observed = installedPackages(root, join, path => manifests.get(path)!, path => path === kit + '/node_modules')
  expect(observed.pin).toBe('wrong-tag')
  expect(observed.version).toBe('2.0.0')
  expect(observed.compatibility(Bun.semver.satisfies)).toEqual(['^3.0.0', '2.9.9', false])
  expect(observed.nested()).toBe(true)
})

test('the trust question consumes one line and preserves the next command in the same chunk', async () => {
  async function* input() { yield '1'; yield '\rfirst prompt\n' }
  const eof = (): never => { throw new Error('incomplete answer') }
  expect(await trustLine('', input(), eof)).toEqual({ answer: '1', rest: 'first prompt\n' })
  await expect(trustLine('', (async function* () { yield '1' })(), eof)).rejects.toThrow('incomplete answer')
})

test('terminal reports suppress repeating the current state and respect disabled output', () => {
  const output: string[] = []
  const write = (text: string) => output.push(text)
  const { report } = terminalReports('test', true, write)
  report('idle')
  report('idle')
  report('working')
  terminalReports('quiet', false, write).report('idle')
  expect(output).toEqual(['\u001b]7501;state=idle:app=test\u001b\\', '\u001b]7501;state=working:app=test\u001b\\'])
})

test('help and a missing tool door do not start a conversation turn', async () => {
  const turns: string[] = []
  const output: string[] = []
  for (const command of ['/help', '/mcp missing read', 'hello']) {
    await terminalInput(command, new Map(), 'test', text => output.push(text), async text => { turns.push(text) })
  }
  expect(turns).toEqual(['hello'])
  expect(output).toEqual(['help: the stand-in has no help\n', 'no MCP server missing\n', 'you said: hello\n'])
})
