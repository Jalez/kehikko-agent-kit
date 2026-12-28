import { expect, test } from 'bun:test'
import { sessionDoors } from '../src/serve/host-place.ts'
import { recordedFolder } from '../src/serve/here.ts'

const host = 'http://127.0.0.1:8123'
const token = 'a'.repeat(43)

test('each module binds its own door and keeps a host-supplied alias', () => {
  const first = sessionDoors('one', 'local', () => ({}))
  const second = sessionDoors('two', 'local', () => ({}))
  const doors = first.withOwnDoor(null, host, token)!
  expect(doors[0]?.url).toContain(token)
  expect(second.withOwnDoor(doors, host, token)?.map(d => d.module)).toEqual(['two'])
  expect(doors[0]?.module).toBe('one')
  const alias = [{ ...doors[0]!, name: 'alias' }]
  expect(first.withOwnDoor(alias, host, token)).toEqual(alias)
  expect(first.withOwnDoor(null, 'https://example.org', token)).toBeNull()
  expect(first.withOwnDoor(null, host, 'bad')).toBeNull()
})

test('host replies must echo the session token and invalid doors are discarded', async () => {
  const env = { KEHIKOT_HOST: host, KEHIKOT_LAUNCH_SECRET: 'k'.repeat(43) }
  const client = sessionDoors('one', 'local', () => env)
  const ask = { token, projectPath: '/scratch', projectId: null, kehikko: null }
  const door = client.withOwnDoor(null, host, token)![0]!
  const requests: RequestInit[] = []
  const reply = (echo: string) => (async (_url: unknown, init: RequestInit) => {
    requests.push(init)
    return Response.json({ ok: true, token: echo, doors: [door, { ...door, url: 'https://example.org' }] })
  }) as typeof fetch
  expect(await client.hostDoors(ask, { fetch: reply('different') })).toBeNull()
  expect(await client.hostDoors(ask, { fetch: reply(token) })).toHaveLength(1)
  expect(JSON.parse(String(requests[0]?.body))).toMatchObject({ module: 'one', token, messages: false })
  expect(new Headers(requests[0]?.headers).get('authorization')).toBe('Bearer ' + env.KEHIKOT_LAUNCH_SECRET)
})

test('a known list is authoritative, fallback requires exactly one matching project', async () => {
  let known = true
  let projects = ['/scratch']
  const needs = {
    knownProjects: () => projects,
    program: {
      find: () => ({ file: '/program' }),
      supports: async () => ({ lists: true }),
      active: async () => known ? { known: true as const, active: [{ session: 'other', cwd: '/elsewhere' }] } : { known: false as const },
    },
  }
  const lookup = () => recordedFolder('mine', needs, async () => '/scratch')
  expect(await lookup()).toBeNull()
  known = false
  expect(await lookup()).toEqual({ folder: '/scratch', via: 'record' })
  projects = ['/scratch', '/scratch']
  expect(await lookup()).toBeNull()
  projects = ['/scratch/sub']
  expect(await lookup()).toBeNull()
})
