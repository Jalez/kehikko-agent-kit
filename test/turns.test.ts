import { describe, expect, test } from 'bun:test'

import { didLine, OLDER_HOST_MS, RECORD_LINE, redact, saidEntry, summaryLine, TurnRecorder, type RecordAsked, type TurnPlace } from '../src/record/turns.ts'

const STEP = { module: 'kehikot.plan', epic: 'login', id: 'step-1' }
const TOKEN = 'tok_aaaaaaaaaaaaaaaaaaaaaaaa'
const PROJECT = '/work/shop'
const done = (label: string | null = null) => ({ event: null, label, detail: 'finished' })

/** A stand-in host: the place it answers for a token, and every `record.add` it was asked. */
function world(options: { place?: TurnPlace | null; answer?: (params: Record<string, unknown>) => RecordAsked } = {}) {
  let clock = 1_000_000
  const timers: Array<{ at: number; run: () => void; gone?: boolean }> = []
  const asked: Array<{ project: string; params: Record<string, unknown> }> = []
  let places = 0
  const recorder = new TurnRecorder({
    placeOf: async () => {
      places += 1
      return options.place === undefined ? { project: PROJECT, step: STEP } : options.place
    },
    add: async (project, params) => {
      asked.push({ project, params })
      return options.answer ? options.answer(params) : { ok: true, data: { outcome: 'added', id: `r${asked.length}`, why: '' } }
    },
    now: () => clock,
    gapMs: 10_000,
    later: (run, ms) => {
      const timer = { at: clock + ms, run }
      timers.push(timer)
      return timer
    },
    cancel: (timer) => {
      ;(timer as { gone?: boolean }).gone = true
    },
  })
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
  const pass = async (ms: number) => {
    clock += ms
    for (const timer of timers.splice(0)) {
      if (timer.gone) continue
      if (timer.at <= clock) timer.run()
      else timers.push(timer)
    }
    await settle()
  }
  return { recorder, asked, settle, pass, places: () => places, kinds: () => asked.map((one) => one.params.kind) }
}

describe('the words', () => {
  test('a summary is one line, at most the protocol’s line, with nothing hidden', () => {
    const line = summaryLine(`\n\n  Fix the​ login   redirect\tplease\nand then the tests\n`)
    expect(line).toBe('Fix the login redirect please')
    const long = summaryLine('word '.repeat(200))
    expect(long.length).toBeLessThanOrEqual(RECORD_LINE)
    expect(long.endsWith('…')).toBe(true)
  })

  test('no address, no folder outside the project, no secret; a folder inside it is said relative to it', () => {
    const said = redact(
      'see https://example.com/a?b=1 and /work/shop/src/app.ts, /work/shopping/x.ts, /Users/me/.ssh/id_rsa, ~/notes/a.md; ' +
        'token=abc123 sk-abcdefghijklmnopqrstuvwx ghp_abcdefghijklmnopqrstuvwxyz012345 0a1b2c3d4e5f60718293a4b5c6d7e8f901234567',
      PROJECT,
    )
    expect(said).toContain('src/app.ts')
    expect(said).toContain('[link]')
    expect(said).not.toContain('example.com')
    expect(said).not.toContain('/Users')
    expect(said).not.toContain('shopping')
    expect(said).not.toContain('notes/a.md')
    expect(said).not.toContain('abc123')
    expect(said).not.toContain('sk-abc')
    expect(said).not.toContain('ghp_')
    expect(said).not.toContain('0a1b2c3d')
    expect(said).toContain('token=[secret]')
  })

  test('the person’s words: the first line, a few more under it, marked as theirs', () => {
    const said = saidEntry('Fix login\nline 2\nline 3\nline 4\nline 5', PROJECT)
    expect(said).toEqual({ kind: 'said', text: 'Fix login', more: 'line 2\nline 3\nline 4\n…', person: true })
    expect(saidEntry('   \n ', PROJECT)).toBeNull()
    expect(saidEntry(null)).toBeNull()
  })

  test('what the agent did is said from how its turn ended, never from anything else', () => {
    expect(didLine(done('Fixed the redirect'))).toBe('Finished: Fixed the redirect')
    expect(didLine(done())).toBe('Finished')
    expect(didLine({ event: 'needs-decision', label: 'Force-push?', detail: '' })).toBe('Asked you to decide: Force-push?')
    expect(didLine({ event: 'research-complete', label: 'Protocol audit', detail: '' })).toBe('Research complete: Protocol audit')
    expect(didLine({ event: 'stalled', label: null, detail: 'stopped without finishing or asking' })).toBe('Stopped without finishing or asking')
    expect(didLine({ event: 'action-refused', label: 'Run rm -rf /Users/me/x', detail: '' })).toBe('Action refused: Run rm -rf …')
  })
})

describe('the recorder', () => {
  test('a turn is a said row and a did row, with the token, on the host’s step', async () => {
    const w = world()
    w.recorder.turn('c1', { token: TOKEN, end: done('Fixed it'), words: 'Fix the login' })
    await w.settle()
    expect(w.asked).toEqual([
      { project: PROJECT, params: { step: STEP, token: TOKEN, kind: 'said', text: 'Fix the login', person: true } },
      { project: PROJECT, params: { step: STEP, token: TOKEN, kind: 'did', text: 'Finished: Fixed it' } },
    ])
  })

  test('no step: no row, and the host is not asked again for that conversation', async () => {
    const w = world({ place: { project: PROJECT, step: null } })
    w.recorder.turn('c1', { token: TOKEN, end: done(), words: 'hello' })
    await w.settle()
    await w.pass(20_000)
    w.recorder.turn('c1', { token: TOKEN, end: done(), words: 'again' })
    await w.pass(20_000)
    expect(w.asked).toEqual([])
    expect(w.places()).toBe(1)
  })

  test('words it cannot read: only the did row', async () => {
    const w = world()
    w.recorder.turn('c1', { token: TOKEN, end: done(), words: null })
    await w.settle()
    expect(w.kinds()).toEqual(['did'])
  })

  test('the same words at the next turn’s end are not said again', async () => {
    const w = world()
    w.recorder.turn('c1', { token: TOKEN, end: done(), words: 'Fix it' })
    await w.settle()
    await w.pass(20_000)
    w.recorder.turn('c1', { token: TOKEN, end: done(), words: 'Fix it' })
    await w.settle()
    expect(w.kinds()).toEqual(['said', 'did', 'did'])
  })

  test('a burst is one row per turn kind: the latest end on top, the earlier ones under it', async () => {
    const w = world()
    w.recorder.turn('c1', { token: TOKEN, end: done('one'), words: 'first' })
    await w.settle()
    for (const [i, words] of ['second', 'third', 'fourth'].entries()) {
      await w.pass(1_000)
      w.recorder.turn('c1', { token: TOKEN, end: done(`end ${i}`), words })
    }
    await w.settle()
    expect(w.asked.length).toBe(2)
    await w.pass(10_000)
    expect(w.asked.slice(2).map((one) => one.params)).toEqual([
      { step: STEP, token: TOKEN, kind: 'said', text: 'second', more: 'third\nfourth', person: true },
      { step: STEP, token: TOKEN, kind: 'did', text: 'Finished: end 2', more: 'Finished: end 0\nFinished: end 1' },
    ])
  })

  test('an older host: nothing fails, and it is not asked again in a loop', async () => {
    let calls = 0
    const w = world({
      answer: () => {
        calls += 1
        return { ok: false, why: 'This needs a newer Kehikot.', reason: 'unknown-method', declined: 'host-too-old' }
      },
    })
    w.recorder.turn('c1', { token: TOKEN, end: done(), words: 'one' })
    await w.settle()
    for (let i = 0; i < 5; i += 1) {
      await w.pass(20_000)
      w.recorder.turn('c1', { token: TOKEN, end: done(), words: `more ${i}` })
      await w.settle()
    }
    expect(calls).toBe(1)
    await w.pass(OLDER_HOST_MS)
    w.recorder.turn('c1', { token: TOKEN, end: done(), words: 'later' })
    await w.settle()
    expect(calls).toBe(2)
  })

  test('a step the host does not know, or a token it will not take, ends that conversation’s rows', async () => {
    const w = world({ answer: () => ({ ok: true, data: { outcome: 'declined', id: null, why: 'Not this step.' } }) })
    w.recorder.turn('c1', { token: TOKEN, end: done(), words: 'one' })
    await w.settle()
    await w.pass(20_000)
    w.recorder.turn('c1', { token: TOKEN, end: done(), words: 'two' })
    await w.settle()
    expect(w.asked.length).toBe(1)
  })

  test('no host answered: that turn is dropped, the next one is tried', async () => {
    const w = world({ answer: () => ({ ok: false, why: 'No Kehikot host answered.' }) })
    w.recorder.turn('c1', { token: TOKEN, end: done(), words: null })
    await w.settle()
    await w.pass(20_000)
    w.recorder.turn('c1', { token: TOKEN, end: done(), words: null })
    await w.settle()
    expect(w.asked.length).toBe(2)
  })

  test('the run ended: what was held is added at once', async () => {
    const w = world()
    w.recorder.turn('c1', { token: TOKEN, end: done('one'), words: null })
    await w.settle()
    await w.pass(1_000)
    w.recorder.turn('c1', { token: TOKEN, end: done('two'), words: null })
    await w.recorder.forget('c1')
    expect(w.asked.map((one) => one.params.text)).toEqual(['Finished: one', 'Finished: two'])
  })

  test('a placeOf that fails is no row, and never thrown', async () => {
    const recorder = new TurnRecorder({ placeOf: () => Promise.reject(new Error('x')), add: () => Promise.reject(new Error('y')) })
    recorder.turn('c1', { token: TOKEN, end: done(), words: 'x' })
    await recorder.settle()
  })
})

describe('words read only when they are wanted', () => {
  test('a reader is called when the rows are added, and never for a conversation with no step', async () => {
    let reads = 0
    const reader = async () => {
      reads += 1
      return 'Fix the login'
    }
    const none = world({ place: { project: PROJECT, step: null } })
    none.recorder.turn('c1', { token: TOKEN, end: done(), words: reader })
    await none.settle()
    expect(reads).toBe(0)
    const w = world()
    w.recorder.turn('c1', { token: TOKEN, end: done(), words: reader })
    await w.settle()
    expect(reads).toBe(1)
    expect(w.kinds()).toEqual(['said', 'did'])
    await w.pass(20_000)
    w.recorder.turn('c1', { token: TOKEN, end: done(), words: reader })
    await w.settle()
    expect(w.kinds()).toEqual(['said', 'did', 'did'])
  })
})
