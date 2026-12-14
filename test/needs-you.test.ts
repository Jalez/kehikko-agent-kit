import { describe, expect, test } from 'bun:test'
import { activityItemSchema } from 'kehikot-module-protocol'

import { CANT_TELL, NOT_PLACED, activityPlace, needsYouDetail, needsYouQuestion, waitingWords } from '../src/serve/needs-you.ts'

/* What a session that needs the person says in the Inbox (Jalez/kehikko#561): its place always, and what it waits for. */
describe('the place (activityPlace)', () => {
  test('the whole path at any depth, one rule: the epic is its first id, the depth-2 space its part', () => {
    expect(activityPlace({ epic: null, parts: [], space: ['auth'] })).toEqual({ epic: 'auth', space: ['auth'] })
    expect(activityPlace({ epic: null, parts: [], space: ['auth', 'login'] })).toEqual({ epic: 'auth', parts: ['login'], space: ['auth', 'login'] })
    expect(activityPlace({ epic: null, parts: [], space: ['kollekti', 'small', 'fixes'], kehikko: { key: 'wide' } })).toEqual({
      epic: 'kollekti',
      parts: ['small'],
      space: ['kollekti', 'small', 'fixes'],
      kehikko: 'wide',
    })
  })

  test('an older place by epic and parts is read as its space; the parts it picked there are not its place', () => {
    expect(activityPlace({ epic: 'auth', parts: ['login', 'signup'] })).toEqual({ epic: 'auth', space: ['auth'] })
    /* One part is that child, as the protocol reads an older place. */
    expect(activityPlace({ epic: 'auth', parts: ['login'] })).toEqual({ epic: 'auth', parts: ['login'], space: ['auth', 'login'] })
  })

  test('a session in P with A picked is P’s; a session in A is A’s, at any depth (Jalez/kehikko#672)', () => {
    expect(activityPlace({ epic: 'auth', parts: ['login'], space: ['auth'] })).toEqual({ epic: 'auth', space: ['auth'] })
    expect(activityPlace({ epic: 'auth', parts: ['login', 'signup'], space: ['auth'] })).toEqual({ epic: 'auth', space: ['auth'] })
    expect(activityPlace({ epic: 'auth', parts: ['login'], space: ['auth', 'login'] })).toEqual({ epic: 'auth', parts: ['login'], space: ['auth', 'login'] })
    /* Deeper: P is auth › login with form picked, A is form. */
    expect(activityPlace({ epic: 'auth', parts: ['login'], space: ['auth', 'login'] })).toEqual({ epic: 'auth', parts: ['login'], space: ['auth', 'login'] })
    expect(activityPlace({ epic: 'auth', parts: ['login'], space: ['auth', 'login', 'form'] })).toEqual({ epic: 'auth', parts: ['login'], space: ['auth', 'login', 'form'] })
  })

  test('Root is a place like any other: `space: []`, with its kehikko, and parsed by the protocol (2.142.0)', () => {
    expect(activityPlace({ epic: null, parts: [], space: [] })).toEqual({ space: [] })
    expect(activityPlace({ epic: null, parts: [], space: [], kehikko: { key: 'wide' } })).toEqual({ space: [], kehikko: 'wide' })
    expect(activityItemSchema.parse({ id: 's', state: 'attention', label: 'x', place: activityPlace({ epic: null, parts: [], space: [], kehikko: { key: 'wide' } }) }).place).toEqual({ space: [], kehikko: 'wide' })
    expect(needsYouDetail({ question: 'Merge it?' }, { space: [] })).toBe('asks: Merge it?')
  })

  test('no place at all is none: the item says it is not placed', () => {
    expect(activityPlace(null)).toBeNull()
    expect(activityPlace(undefined)).toBeNull()
    expect(needsYouDetail({ question: 'Merge it?' }, null)).toBe(`asks: Merge it? · ${NOT_PLACED}`)
  })

  test('a kehikko by row number is not a key, and is left out', () => {
    expect(activityPlace({ epic: null, parts: [], space: ['auth'], kehikko: { id: 3 } })).toEqual({ epic: 'auth', space: ['auth'] })
  })

  test('what it builds is a place the protocol takes on an item', () => {
    const place = activityPlace({ epic: null, parts: [], space: ['kollekti', 'small', 'fixes'], kehikko: { key: 'wide' } })!
    expect(activityItemSchema.safeParse({ id: 's', state: 'attention', label: 'x', place }).success).toBe(true)
  })
})

describe('what it waits for (waitingWords)', () => {
  test('the permission’s tool and command, else the question, else that it cannot tell — never the generic pair', () => {
    expect(waitingWords({ permission: { tool: 'Bash', command: 'bun test' } })).toBe('waiting for your permission to use Bash: bun test')
    expect(waitingWords({ permission: { tool: 'Edit' } })).toBe('waiting for your permission to use Edit')
    expect(waitingWords({ question: 'Which branch?\n' })).toBe('asks: Which branch?')
    expect(waitingWords({})).toBe(CANT_TELL)
    expect(waitingWords(null)).not.toContain('a permission or an answer')
  })

  test('the detail fits the protocol, never refused for its length', () => {
    const detail = needsYouDetail({ question: 'x'.repeat(500) }, { epic: 'a', space: ['a'] })
    expect(detail.length).toBeLessThanOrEqual(200)
    expect(activityItemSchema.safeParse({ id: 's', state: 'attention', label: 'x', detail }).success).toBe(true)
  })
})

describe('the question (needsYouQuestion)', () => {
  test('what it waits for, to that session; none when it cannot tell or has no id', () => {
    expect(needsYouQuestion({ permission: { tool: 'Bash', command: 'ls' } }, { module: 'kehikot.example', session: 's1' })).toEqual({
      text: 'waiting for your permission to use Bash: ls',
      to: { module: 'kehikot.example', session: 's1' },
    })
    expect(needsYouQuestion({}, { module: 'kehikot.example', session: 's1' })).toBeNull()
    expect(needsYouQuestion({ question: 'Merge?' }, { module: 'kehikot.example', session: null })).toBeNull()
  })
})
