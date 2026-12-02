import { describe, expect, test } from 'bun:test'

import { FURTHER_UP, SEARCH_MOST, landOn, releaseGate, searchedFor } from '../src/page/land-on.ts'

/** A terminal and its search over a scrollback of lines, recording what was done to it. */
function screen(lines: string[], { throws = false } = {}) {
  const did: string[] = []
  return {
    did,
    terminal: { scrollToBottom: () => void did.push('bottom') },
    search: {
      findPrevious: (term: string) => {
        did.push(`find ${term}`)
        if (throws) throw new Error('no buffer')
        return lines.some((one) => one.includes(term))
      },
    },
  }
}

describe('landing on a question', () => {
  test('a question drawn now is the foot of the screen: nothing searched, nothing typed', () => {
    const s = screen([])
    expect(landOn(s.terminal, s.search, 'Allow Bash: rm?', { live: true })).toEqual({ landed: 'question' })
    expect(s.did).toEqual(['bottom'])
  })

  test('a decision: its last line is searched for from the bottom, and found is on it', () => {
    const s = screen(['I can rebase or merge.', 'Force-push the rebased branch to origin?'])
    expect(landOn(s.terminal, s.search, 'I can rebase or merge.\nForce-push the rebased branch to origin?')).toEqual({ landed: 'question' })
    expect(s.did).toEqual(['bottom', 'find Force-push the rebased branch to origin?'])
  })

  test('not found, no search, a search that throws, or no words: the conversation, said in the module’s words', () => {
    expect(landOn(screen(['redrawn']).terminal, screen(['redrawn']).search, 'Merge it?')).toEqual({ landed: 'conversation', why: FURTHER_UP })
    expect(landOn(screen([]).terminal, null, 'Merge it?', { cannot: 'This program cannot be scrolled to it from here.' })).toEqual({ landed: 'conversation', why: 'This program cannot be scrolled to it from here.' })
    const broken = screen(['Merge it?'], { throws: true })
    expect(landOn(broken.terminal, broken.search, 'Merge it?').landed).toBe('conversation')
    expect(landOn(screen([]).terminal, screen([]).search, '  \n ').landed).toBe('conversation')
  })

  test('a long line is looked for by its start, so a wrapped one is still found', () => {
    const long = 'x'.repeat(200)
    expect(searchedFor(`first\n${long}\n\n`)).toBe('x'.repeat(SEARCH_MOST))
    expect(searchedFor('  a   b  ')).toBe('a b')
    expect(searchedFor(null)).toBe('')
  })
})

describe('the key that pressed Go', () => {
  test('a held key repeating is dropped from landing until a key is let go; then everything goes through', () => {
    const gate = releaseGate()
    expect(gate.pass({ type: 'keydown', repeat: true })).toBe(true)
    gate.arm()
    expect(gate.pass({ type: 'keydown', repeat: true })).toBe(false)
    expect(gate.pass({ type: 'keypress', repeat: true })).toBe(false)
    expect(gate.armed()).toBe(true)
    expect(gate.pass({ type: 'keyup' })).toBe(true)
    expect(gate.armed()).toBe(false)
    expect(gate.pass({ type: 'keydown', repeat: true })).toBe(true)
  })

  test('a fresh press while armed is the person’s, and goes through', () => {
    const gate = releaseGate()
    gate.arm()
    expect(gate.pass({ type: 'keydown', repeat: false })).toBe(true)
  })
})
