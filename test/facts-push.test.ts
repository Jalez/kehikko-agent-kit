import { describe, expect, test } from 'bun:test'
import { FACTS_PUSH_EVERY_MS, FactsPush } from '../src/serve/facts-push.ts'

/** A pusher on a clock the test turns by hand. */
function rig(options: { took?: boolean | (() => boolean); digest?: Map<string, string> } = {}) {
  let now = 10_000
  const timers: { at: number; run: () => void; gone: boolean }[] = []
  const told: string[] = []
  const lines: string[] = []
  const push = new FactsPush({
    tell: async (token) => {
      told.push(token)
      const took = options.took ?? true
      return typeof took === 'function' ? took() : took
    },
    ...(options.digest ? { digest: (token: string) => options.digest!.get(token) ?? null } : {}),
    now: () => now,
    setTimer: (run, ms) => {
      const timer = { at: now + ms, run, gone: false }
      timers.push(timer)
      return timer
    },
    clearTimer: (timer) => {
      ;(timer as { gone: boolean }).gone = true
    },
    log: (line) => lines.push(line),
  })
  const pass = async (ms: number) => {
    now += ms
    for (const timer of timers.filter((one) => !one.gone && one.at <= now)) {
      timer.gone = true
      timer.run()
    }
    await Promise.resolve()
  }
  return { push, told, lines, pass }
}

const A = 'a'.repeat(24)
const B = 'b'.repeat(24)

describe('telling the host a session moved (facts-push.ts)', () => {
  test('the first move is told at once', async () => {
    const { push, told } = rig()
    push.moved(A)
    await Promise.resolve()
    expect(told).toEqual([A])
    expect(push.state()).toMatchObject({ told: 1, lost: 0, waiting: 0 })
  })

  test('moves inside a second are one push at its end, so the last move is told', async () => {
    const { push, told, pass } = rig()
    push.moved(A)
    await Promise.resolve()
    push.moved(A)
    push.moved(A)
    push.moved(A)
    expect(told).toEqual([A])
    expect(push.state().waiting).toBe(1)
    await pass(FACTS_PUSH_EVERY_MS - 1)
    expect(told).toEqual([A])
    await pass(1)
    expect(told).toEqual([A, A])
    expect(push.state().waiting).toBe(0)
  })

  test('each session has its own second', async () => {
    const { push, told } = rig()
    push.moved(A)
    push.moved(B)
    await Promise.resolve()
    expect(told).toEqual([A, B])
  })

  test('no token, nothing told', async () => {
    const { push, told } = rig()
    push.moved(null)
    push.moved(undefined)
    push.moved('')
    await Promise.resolve()
    expect(told).toEqual([])
  })

  test('with a digest, only a change is told', async () => {
    const digest = new Map([[A, 'idle']])
    const { push, told, pass } = rig({ digest })
    push.moved(A)
    await pass(FACTS_PUSH_EVERY_MS)
    push.moved(A)
    await pass(FACTS_PUSH_EVERY_MS)
    expect(told).toEqual([A])
    expect(push.state().same).toBe(1)
    digest.set(A, 'busy')
    push.moved(A)
    await pass(FACTS_PUSH_EVERY_MS)
    expect(told).toEqual([A, A])
  })

  test('all() tells every session once, whatever its digest: the module or the host started', async () => {
    const digest = new Map([
      [A, 'idle'],
      [B, 'idle'],
    ])
    const { push, told, pass } = rig({ digest })
    push.all([A, B])
    await pass(0)
    expect(told).toEqual([A, B])
    await pass(FACTS_PUSH_EVERY_MS)
    push.all([A, B])
    await pass(0)
    expect(told).toEqual([A, B, A, B])
  })

  test('a push the host did not take is counted, and the next move tells again with the same digest', async () => {
    let took = false
    const digest = new Map([[A, 'idle']])
    const { push, told, lines, pass } = rig({ took: () => took, digest })
    push.moved(A)
    await pass(0)
    expect(push.state()).toMatchObject({ told: 0, lost: 1 })
    expect(lines.length).toBe(1)
    took = true
    await pass(FACTS_PUSH_EVERY_MS)
    push.moved(A)
    await pass(0)
    expect(told).toEqual([A, A])
    expect(push.state()).toMatchObject({ told: 1, lost: 1 })
  })

  test('a tell that throws is a push lost, never a throw', async () => {
    const push = new FactsPush({ tell: async () => Promise.reject(new Error('down')) })
    push.moved(A)
    await new Promise((done) => setTimeout(done, 0))
    expect(push.state()).toMatchObject({ told: 0, lost: 1 })
    push.stop()
  })

  test('ended() tells the last move, whatever its digest', async () => {
    const digest = new Map([[A, 'idle']])
    const { push, told, pass } = rig({ digest })
    push.moved(A)
    await pass(FACTS_PUSH_EVERY_MS)
    push.ended(A)
    await pass(0)
    expect(told).toEqual([A, A])
  })

  test('stop() drops what waits', async () => {
    const { push, told, pass } = rig()
    push.moved(A)
    await Promise.resolve()
    push.moved(A)
    push.stop()
    await pass(FACTS_PUSH_EVERY_MS)
    push.moved(A)
    await pass(FACTS_PUSH_EVERY_MS)
    expect(told).toEqual([A])
  })

  test('a host that started again is told every live session at once; the first hello and other reads are not', async () => {
    let onMoved: ((topic: string, about: { why: 'moved' | 'reconnect' | 'safety' }) => void) | null = null
    let asked: { module: string; topics: readonly string[]; safetyMs?: number } | null = null
    let stopped = false
    const told: string[] = []
    const live = new Set([A, B])
    const push = new FactsPush({
      tell: async (token) => {
        told.push(token)
        return true
      },
      host: {
        module: 'kehikot.test',
        live: () => live,
        follow: ((options: { module: string; topics: readonly string[]; safetyMs?: number; onMoved: typeof onMoved }) => {
          asked = options
          onMoved = options.onMoved
          return { stop: () => void (stopped = true), state: () => ({}) as never, safety: async () => {} }
        }) as never,
      },
    })
    expect(asked).toMatchObject({ module: 'kehikot.test', topics: ['registry'], safetyMs: 0 })
    onMoved!('registry', { why: 'moved' })
    onMoved!('registry', { why: 'safety' })
    await Promise.resolve()
    expect(told).toEqual([])
    onMoved!('registry', { why: 'reconnect' })
    await Promise.resolve()
    expect(told).toEqual([A, B])
    expect(push.state().reboots).toBe(1)
    push.stop()
    expect(stopped).toBe(true)
  })
})
