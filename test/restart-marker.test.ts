import { expect, test } from 'bun:test'
import { restartMarker, stableAddress } from '../src/record/restart-marker.ts'

test('only a previously marked session sees a restart, once per boot', () => {
  const files = new Map([['empty', '  '], ['existing', ' old\n']])
  const { restartedSince } = restartMarker({
    read: (file) => files.get(file) ?? null,
    write: (file, value) => files.set(file, value),
  })
  expect(restartedSince('existing', 'old')).toBe(false)
  expect(files.get('existing')).toBe(' old\n')
  for (const file of ['empty', 'new']) expect(restartedSince(file, 'now')).toBe(false)
  expect(restartedSince('existing', 'now')).toBe(true)
  expect(restartedSince('existing', 'now')).toBe(false)
  expect(restartedSince('new', 'next')).toBe(true)
  expect(files.get('existing')).toBe('now')
})

test('failed writes leave the restart visible and unreadable markers count as absent', () => {
  const fail = (): never => { throw new Error('unavailable') }
  const { restartedSince } = restartMarker({ read: (file) => file === 'old' ? 'before' : fail(), write: fail })
  expect(restartedSince('missing')).toBe(false)
  expect(restartedSince('old')).toBe(true)
  expect(restartedSince('old')).toBe(true)
})

test('only a stable local door supplies the host origin', () => {
  const doors = ['bad', 'https://127.0.0.1/m/a/tool', 'http://localhost/m/a/tool', 'http://127.0.0.1/m/a'].map(url => ({ url }))
  expect(stableAddress(doors, 'b')).toBeNull()
  expect(stableAddress([...doors, { url: 'http://127.0.0.1:1234/m/a/tool' }], 'b')).toBe('http://127.0.0.1:1234/m/b')
})
