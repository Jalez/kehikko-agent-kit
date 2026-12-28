import { expect, test } from 'bun:test'
import { originFor } from 'kehikot-module-protocol/serve'
import { registerModule, serveModule } from '../src/serve/module-start.ts'

const moduleInfo = { ID: 'test', PREFERRED_PORT: 7100 }

test('registration uses the module directory, optional port and previous address', () => {
  for (const port of [undefined, '7123']) {
    const lines: string[] = []
    const url = originFor(port ? 7123 : 7100)
    registerModule(moduleInfo, '/checkout', port, ({ id, dir, origin }) => {
      expect({ id, dir, origin }).toEqual({ id: 'test', dir: '/checkout', origin: url })
      return { id, dir, url, file: 'entry', was: port ? { url: 'old', dir: '/previous' } : null }
    }, line => lines.push(line))
    expect(lines).toEqual([
      `registered: entry -> ${url} (/checkout)`,
      ...(port ? ['  (was old in /previous)'] : []),
      'Start the app with ./run.sh, then reload the host; it sweeps the directory on every read.',
    ])
  }
})

test('the original handlers reach run and sockets follow the actual port', async () => {
  const events: unknown[] = []
  const before = () => null
  const sockets = { paths: ['/sessions'], message() {} }
  const doors = {
    MANIFEST: { id: moduleInfo.ID } as Parameters<typeof serveModule>[3]['MANIFEST'], BUILD: undefined, TICKET: 'ticket', MOST_READ: 123,
    answer: () => null, stream: () => null, ours: () => true,
    servingAt: (origin: string) => events.push(origin),
  }
  let stop: (() => void | Promise<void>) | undefined
  await serveModule(async options => {
    expect(options.before).toBe(before)
    expect(options.sockets).toBe(sockets)
    expect(options.ours).toBe(doors.ours)
    expect(options.answer).toBe(doors.answer)
    expect(options.stream).toBe(doors.stream)
    expect(options.ticket).toBe('ticket')
    expect(options.maxBodyBytes).toBe(123)
    stop = options.onStop
    return { port: 7101 }
  }, '/checkout', moduleInfo, doors, {
    sessionSockets(port) {
      events.push(port())
      return { sockets, listening: bound => events.push(bound, port()) }
    },
    theRuns: () => ({ endAll: () => events.push('stop') }),
  }, () => before, () => events.push('start'))
  await stop?.()
  expect(events).toEqual(['start', 7100, originFor(7101), 7101, 7101, 'stop'])
})
