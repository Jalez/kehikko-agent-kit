import { expect, test } from 'bun:test'

import { heldNow, UNUSED_AFTER_MS, type HeldRun } from '../src/run/held.js'

type Run = HeldRun & { state: string; holds?: boolean }

const run = (over: Partial<Run> = {}): Run => ({ what: 'session', ended: false, touched: true, background: 0, joined: null, stirredAt: 1, prompt: { chars: 0, sentAt: 5 }, state: 'idle', ...over })
const held = (...runs: Run[]) => heldNow({ now: () => 1 + UNUSED_AFTER_MS, runs: () => runs, standing: (one) => ({ state: one.state }), holds: (one) => one.holds === true })

test('an idle conversation is ended and not busy; one that ended is nothing', () => {
  expect(held()).toEqual({ sessions: 0, busy: 0 })
  expect(held(run(), run({ ended: true, state: 'unknown' }))).toEqual({ sessions: 1, busy: 0 })
})

test('a view of a background session is not counted, whatever goes on in it', () => {
  expect(held(run({ joined: {}, state: 'busy' }), run({ joined: {}, state: 'typing', prompt: { chars: 4, sentAt: 0 } }))).toEqual({ sessions: 0, busy: 0 })
})

test('busy: a turn, a question on screen, text not sent, background work, a state not known, a program that is no conversation', () => {
  for (const one of [{ state: 'busy' }, { state: 'asks' }, { state: 'typing' }, { state: 'unknown', prompt: { chars: 3, sentAt: 0 } }, { background: 1 }, { state: 'unknown' }, { what: 'install' }]) {
    expect(held(run(one))).toEqual({ sessions: 1, busy: 1 })
  }
})

test('one opened or resumed and not used since is not busy, however little is known of it', () => {
  const unused = { touched: false, state: 'unknown', prompt: { chars: 0, sentAt: 0 } }
  expect(held(run(unused))).toEqual({ sessions: 1, busy: 0 })
  /* It may be on its way into a turn: a brief not taken up, a line sent, a key pressed, or only just started. */
  for (const one of [{ holds: true }, { prompt: { chars: 0, sentAt: 5 } }, { touched: true }, { stirredAt: 2 }]) {
    expect(held(run({ ...unused, ...one }))).toEqual({ sessions: 1, busy: 1 })
  }
})
