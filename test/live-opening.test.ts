import { screenOf } from '../src/serve/session-server.js'
import { expect, test } from 'bun:test'
import { opening, placementCache, singlePlace } from '../src/run/opening.js'
import { tailOfFile } from '../src/record/live-files.js'
import { SessionTitles, withAddress } from '../src/run/session-runs.js'
import { SessionOpener } from '../src/run/open.js'
import { mintTicket } from 'kehikot-module-protocol/serve'

test('a ticket is required even for a watch, and watching is opt-in', () => {
  const ticket = mintTicket()
  const program = { isId: (id: string) => id === 'known' }
  const handle = '37d555b7-4304-4073-88e8-a53bd38b8757'
  const raw = JSON.stringify({ ticket, watch: handle, w: false, task: true, prompt: 'ignored' })
  expect(typeof opening(raw, mintTicket(), program, true)).toBe('string')
  expect(typeof opening(raw, ticket, program)).toBe('string')
  expect(opening(raw, ticket, program, true)).toEqual({ what: 'watch', handle, unwatched: true, cols: 80, rows: 24 })
  expect(typeof opening(raw.replace(handle, 'known'), ticket, program, true)).toBe('string')
})

test('placement caches refresh the oldest token without sharing state', () => {
  const first = placementCache()
  for (let i = 0; i < 500; i++) first.rememberPlaced(String(i), 'p')
  first.rememberPlaced('0', 'q')
  first.rememberPlaced('new', 'r')
  expect(first.placedKeys.get('0')).toBe('q')
  expect(first.placedKeys.has('1')).toBe(false)
  expect(placementCache().placedKeys.size).toBe(0)
})

test('only an unambiguous owner receives a place', () => {
  const record = { places: { space: { label: 'here' } } }
  const ids = ['one']
  const lookup = singlePlace<typeof record>(
    () => 'space',
    () => ids,
  )
  expect(lookup(record, 'one')).toBe(record.places.space)
  ids.push('two')
  expect(lookup(record, 'one')).toBeNull()
})

test('tail reads stop at the byte limit and tolerate missing records', async () => {
  expect(await tailOfFile(import.meta.path + '.missing', 4)).toBe('')
  const file = Bun.file(import.meta.path)
  expect(await tailOfFile(import.meta.path, 64)).toBe(await file.slice(-64).text())
})

test('task titles yield to real labels and decision context preserves prior notes', () => {
  const titles = new SessionTitles(5)
  titles.entitle('one', ' a\nb longer')
  expect(titles.titled('one', { label: 'brief', firstPrompt: 'brief' })).toBe('a b l')
  expect(titles.titled('one', { label: 'named' })).toBe('named')
  expect(withAddress({ hookSpecificOutput: { additionalContext: 'prior' } }, 'answer')?.hookSpecificOutput.additionalContext).toBe('prior\nanswer')
})

test('a session frame cannot inject task-only fields and a copy requires a session', () => {
  const ticket = mintTicket()
  const request = {
    ticket,
    projectPath: '/project',
    place: {},
    copy: true,
    task: true,
    prepare: true,
    brief: 'untrusted',
    folder: '/other',
    cols: 1,
    rows: 999,
  }
  const parse = (session: string | null) => opening(JSON.stringify({ ...request, session }), ticket, { isId: (id) => id === 'known' })
  const fresh = parse(null)
  expect(fresh).toEqual({ what: 'session', projectPath: '/project', place: { epic: null, parts: [], kehikko: null }, session: null, cols: 20, rows: 200 })
  expect(parse('known')).toMatchObject({ what: 'session', session: 'known', copy: true })
  expect(typeof parse('other')).toBe('string')
})

test('each headless screen owns a distinct emulator and serializer', async () => {
  class Terminal {
    text = ''
    loadAddon(addon: Serializer) {
      addon.activate(this)
    }
    write(data: string, done?: () => void) {
      this.text += data
      done?.()
    }
    resize() {}
    dispose() {
      this.text = ''
    }
  }
  class Serializer {
    terminal?: Terminal
    activate(terminal: Terminal) {
      this.terminal = terminal
    }
    serialize() {
      return this.terminal!.text
    }
    dispose() {}
  }
  const create = () => screenOf(80, 24, Promise.resolve([{ Terminal }, { SerializeAddon: Serializer }]))
  const first = await create()
  const second = await create()
  first.write('first')
  second.write('second')
  expect(first.serialize()).toBe('first')
  first.dispose()
  expect(second.serialize()).toBe('second')
  second.dispose()
})

test('exact opening rejects a new session or copy and carries the requested id', () => {
  const ticket = mintTicket()
  const frame = { ticket, projectPath: '/project', place: {}, exact: true }
  const parse = (extra: object) => opening(JSON.stringify({ ...frame, ...extra }), ticket, { isId: id => id === 'asker' })
  expect(parse({ session: 'asker' })).toMatchObject({ exact: true, session: 'asker' })
  expect(typeof parse({ session: null })).toBe('string')
  expect(typeof parse({ session: 'asker', copy: true })).toBe('string')
})

test('exact opening can resume an unlisted pending asker only at its recorded home', async () => {
  const place = { epic: null, parts: [], kehikko: null }
  const record = {
    places: { space: { ...place, sessions: ['personal'], own: 'personal', current: 'personal' } },
    sessions: {
      asker: { task: true as const, home: 'space', cleared: 'then', decision: { at: 1, text: 'Continue?', choices: [] } },
      personal: { home: 'space' },
    },
  }
  const before = structuredClone(record)
  const run = { settled: 'asker', projectPath: '/project', key: 'space', ended: false, joined: null, owned: true, copyOf: null }
  let live: typeof run | null = null
  let key = 'space'
  const calls: string[] = []
  const opener = new SessionOpener<typeof run>()
  const open = () => opener.open({ exact: true, session: 'asker', projectPath: '/project', place, cols: 80, rows: 24 }, {
    say() { throw Error('exact opening rewrote the id') },
    output() {}, close() {},
  }, {
    CLOSED: { refused: 1, orphaned: 2 },
    projectRoot: path => ({ ok: true, value: path }),
    readPlaces: () => ({ ok: true, value: record }),
    placeKey: () => key,
    know() {},
    find: () => live,
    async topOf() { throw Error('exact opening looked for a replacement') },
    claim: () => true,
    remember() { throw Error('exact opening changed placement') },
    attach: (held) => calls.push('attach ' + held.settled),
    newId() { throw Error('exact opening created a chat') },
    async start(_path, id, request) {
      expect(request.exact).toBe(true)
      calls.push('resume ' + id)
      return run
    },
  })
  expect(await open()).toBe(run)
  live = run
  expect(await open()).toBe(run)
  key = 'other'
  expect(await open()).toMatchObject({ code: 1 })
  key = 'space'
  for (const mismatch of [{ settled: 'other' }, { ended: true }, { switchedTo: 'other' }, { projectPath: '/other' }, { key: 'other' }]) {
    live = { ...run, ...mismatch }
    expect(await open()).toMatchObject({ code: 1 })
  }
  expect(calls).toEqual(['resume asker', 'attach asker', 'attach asker'])
  expect(record).toEqual(before)
})
