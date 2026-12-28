import { expect, test } from 'bun:test'
import { costSaid, emptyGauge, gaugeContext, meterWords, percentOf, readTranscript, tokensSaid, windowFor } from '../src/record/meter.ts'

test('meter units change at the display boundaries', () => {
  expect([999, 1000, 1500, 999499, 999500].map(tokensSaid)).toEqual(['999', '1k', '2k', '999k', '1.0M'])
  expect([0, 99.99, 100, 100.5].map(costSaid)).toEqual(['$0.00', '$99.99', '$100', '$101'])
  expect([-1, 1, 201].map(n => percentOf(n, 200))).toEqual([0, 1, 100])
  expect(windowFor(Infinity)).toEqual({ window: 0, sure: false })
  expect(windowFor(2.5)).toEqual({ window: 2.5, sure: true })
})

test('unknown window keeps the percentage unknown and compaction age uses milliseconds', () => {
  const gauge = emptyGauge()
  const context = () => gaugeContext(gauge, 'record', () => ({ compactAt: 0, warnAt: 0, effective: 0 }), id => id)
  expect(context()).toBeNull()
  gauge.tokens = 1500
  gauge.last = { at: 1000, after: 1500, before: 3000, trigger: 'auto' }
  gauge.usageAt = 1999
  expect(context()).toMatchObject({ percent: null, soon: false, afterCompact: true })
  expect(meterWords(context()!, { tokensOnly: true }).line).toBe('about 2k in context')
  gauge.usageAt = 2000
  expect(context()?.afterCompact).toBe(false)
  expect(emptyGauge().last).toBeNull()
})

test('transcript reduction preserves state across malformed and unrelated rows', () => {
  const rows = '{"value":1}\nvalue\n["value"]\n{}\n{"value":2}'
  expect(readTranscript<number>(rows, 5, /value/, (sum, row) => sum + Number(row.value))).toBe(8)
})

test('meter wording distinguishes a model estimate from a reported limit', () => {
  const gauge = { ...emptyGauge(), tokens: 900, window: 1000 }
  const context = gaugeContext(gauge, 'record', () => ({ compactAt: 950, warnAt: 900, effective: 1000 }), id => id)!
  expect(meterWords({ ...context, windowSure: false }, { modelWindow: true })).toEqual({
    percent: '90%',
    line: '900 of 1k · 90%',
    warning: '90% — compacts soon',
    title: 'Context: 900 of 1,000 tokens (90%), window from the model · compacts by itself at about 95%',
  })
  expect(meterWords(context, { unknownThreshold: true }).warning).toBe('90% — filling up; it compacts by itself')
})
