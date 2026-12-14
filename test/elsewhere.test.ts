import { afterEach, describe, expect, test } from 'bun:test'
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'

import { ElsewhereQuestion } from '../src/page/elsewhere.ts'

/*
 * The question when a conversation is open in another process: two rows, Leave it first and where the
 * keyboard starts, the module's words, and each answer reached by a click, a number, or Enter.
 */

const leave = { word: 'Leave it', means: 'Nothing is started here.' }
const copy = { word: 'Open a copy anyway', means: 'Opens it again here, as a second copy.' }

let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
})

function ask(kind?: string) {
  const acts: string[] = []
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  act(() => root!.render(h(ElsewhereQuestion, { said: '“Fix it” is open elsewhere.', kind, leave, copy, onLeave: () => acts.push('leave'), onCopy: () => acts.push('copy') })))
  const list = host.querySelector<HTMLElement>('[role="listbox"]')!
  return { acts, list, rows: Array.from(host.querySelectorAll<HTMLButtonElement>('[role="option"]')) }
}

const press = (on: HTMLElement, key: string) => act(() => void on.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))

describe('the question', () => {
  test('says the module’s words, Leave it first and chosen, and holds the keyboard', () => {
    const { list, rows } = ask('interactive')
    expect(list.getAttribute('aria-label')).toBe('“Fix it” is open elsewhere.')
    expect(list.querySelector('p')!.textContent).toBe('“Fix it” is open elsewhere.')
    expect(list.getAttribute('data-elsewhere-question')).toBe('interactive')
    expect(rows.map((row) => row.getAttribute('data-row'))).toEqual(['leave', 'copy'])
    expect(rows.map((row) => row.textContent)).toEqual([`1${leave.word}${leave.means}`, `2${copy.word}${copy.means}`])
    expect(rows[0]!.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(list)
  })

  test('a process of no known kind is "unknown"', () => {
    expect(ask().list.getAttribute('data-elsewhere-question')).toBe('unknown')
  })

  test('Enter on the first row leaves it; down then Enter opens the copy', () => {
    const one = ask()
    press(one.list, 'Enter')
    expect(one.acts).toEqual(['leave'])
    press(one.list, 'ArrowDown')
    expect(one.rows[1]!.getAttribute('aria-selected')).toBe('true')
    press(one.list, 'Enter')
    expect(one.acts).toEqual(['leave', 'copy'])
  })

  test('j and k move, never past either end; Escape leaves; a number picks its row', () => {
    const one = ask()
    press(one.list, 'k')
    expect(one.rows[0]!.getAttribute('aria-selected')).toBe('true')
    press(one.list, 'j')
    press(one.list, 'j')
    expect(one.rows[1]!.getAttribute('aria-selected')).toBe('true')
    press(one.list, 'Escape')
    press(one.list, '2')
    press(one.list, '1')
    expect(one.acts).toEqual(['leave', 'copy', 'leave'])
  })

  test('a click picks its row', () => {
    const one = ask()
    act(() => one.rows[1]!.click())
    expect(one.acts).toEqual(['copy'])
  })
})
