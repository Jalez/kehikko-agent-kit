import { expect, test } from 'bun:test'
import { originFor } from 'kehikot-module-protocol/serve'
import { adoption, agentManifest, conversationHelp, terminalGuidance } from '../src/serve/module.ts'
import { devServer } from '../src/serve/dev-server.ts'
import { conversationRows } from '../src/behaviour/rows.ts'

test('help and delivery use the command the terminal accepts', () => {
  const help = conversationHelp('Example', '$', { rules: ['Extra rule'] })
  expect(JSON.stringify(help)).toContain('$kehikot-here')
  expect(help.sections.at(-1)?.points.at(-1)).toBe('Extra rule')
  expect(adoption('/')).toStartWith('Type /kehikot-here')
})

test('setup and skill installation are independent capabilities', () => {
  const program = { name: 'Example', program: 'Example CLI' }
  const input = {
    ...program, display: 'Example', version: '1.0.0', id: 'kehikot.example', icon: 'lucide:zap',
    summary: 'Example terminal', guidance: terminalGuidance('an Example CLI'),
    help: conversationHelp('Example', '/'), notices: 'kehikot.notifications@1',
    intro: [], events: [], settings: [], reads: 'The program can only read files.',
    delivery: program, adopt: adoption('/'),
    agentSessions: { loadsSkills: true, skillPrefix: '/' } as const,
  }
  const setup = agentManifest({ ...input, setup: { ...program, cli: 'example' } })
  expect(setup.services?.['agent.setup']).toEqual({ ...program, cli: 'example' })
  expect(setup.declares.agentSessions?.installsSkills).toBeUndefined()
  const installs = agentManifest({ ...input, agentSessions: { ...input.agentSessions, installsSkills: true } })
  expect(installs.services?.['agent.setup']).toBeUndefined()
  expect(installs.declares.agentSessions?.installsSkills).toBe(true)
})

test('the socket uses the bound port and host routes precede page doors', () => {
  const seen: (number | string)[] = []
  const options = { manifest: { name: 'Example', id: 'kehikot.example' } } as Parameters<typeof devServer>[2]
  const config = devServer('/module/src', 8100, options, origin => seen.push(origin),
    (_, port) => seen.push(port), { host: { name: 'host' }, page: [] })
  expect(config.server).toEqual({ host: '127.0.0.1', cors: false })
  expect(config.resolve.alias['@']).toBe('/module/src')
  expect(config.plugins.map(p => p.name)).toEqual(['kehikot-module-serves', 'example-sessions', 'host', 'kehikot-module-doors'])
  const socket = config.plugins[1] as { configureServer(server: unknown): void }
  const logger = { error: (line: string) => seen.push(line) }
  socket.configureServer({ config: { logger }, httpServer: null })
  expect(seen.pop()).toContain('no HTTP server')
  socket.configureServer({ config: { logger }, httpServer: {
    once: (event: string, run: () => void) => { expect(event).toBe('listening'); run() },
    address: () => ({ port: 8107 }),
  } })
  expect(seen).toEqual([originFor(8107), 8107])
})

test('rows cover four states and omit controls when the program is missing', () => {
  const rows = conversationRows(() => [], [], { context: null, ready: null, said: null })
  expect(rows).toHaveLength(4)
  expect(rows[3]?.header).toEqual([])
})
