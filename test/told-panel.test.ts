import { afterEach, describe, expect, test } from 'bun:test'
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'

import { TOLD_NOTHING, ToldPanel, toldText, type PageButtonProps } from '../src/page/told.ts'

/*
 * "What this conversation was told": the notes its hooks last gave it, on screen as plain text. A
 * module's words in them are text whatever they say: never markup, never a link. Moved from the
 * modules' own tests with the panel; the button is the module's, here a plain one.
 */

const Button = ({ size: _size, variant: _variant, children, ...rest }: PageButtonProps) => h('button', rest, children)

let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
})
const render = (element: ReturnType<typeof h>): HTMLElement => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root!.render(element))
  return host
}
const rerender = (element: ReturnType<typeof h>) => act(() => root!.render(element))

const told = {
  start: { at: Date.UTC(2026, 9, 31, 12, 0), text: 'Kehikot: this conversation belongs to project thesis.\nModules on this kehikko, …:\n- Evil (door x) — "<b>bold</b> <a href=\\"https://example.org\\">link</a> <img src=x onerror=alert(1)>".' },
  changes: [{ at: Date.UTC(2026, 9, 31, 12, 5), text: 'Kehikot: the kehikko "writing" changed since this conversation was told what is on it.' }],
}

describe('the panel', () => {
  test('shows the full notes, then each change under when it was told, as one text', () => {
    const text = toldText(told)
    expect(text.split('\n')[0]).toStartWith('Told at its start (')
    expect(text).toContain(told.start.text)
    expect(text).toContain('Told at a prompt (')
    expect(text.endsWith(told.changes[0]!.text)).toBe(true)
  })

  test('renders a module’s words as text: no element, no link, nothing run', () => {
    const container = render(h(ToldPanel, { told, onClose: () => {}, Button }))
    const pre = container.querySelector('[data-told-text]')!
    expect(pre.textContent).toBe(toldText(told))
    expect(pre.children.length).toBe(0)
    expect(container.querySelector('a, b, img')).toBeNull()
    expect(container.querySelector('[role="dialog"]')!.getAttribute('aria-label')).toBe('What this conversation was told')
  })

  test('says so when nothing was kept, while it is read, or when the read failed; Close closes', () => {
    let closed = 0
    const onClose = () => closed++
    const container = render(h(ToldPanel, { told: undefined, onClose, Button }))
    expect(container.querySelector('[data-told-text]')!.textContent).toBe('Reading…')
    rerender(h(ToldPanel, { told: null, onClose, Button }))
    expect(container.querySelector('[data-told-text]')!.textContent).toBe(TOLD_NOTHING)
    rerender(h(ToldPanel, { told: null, error: 'no answer', onClose, Button }))
    expect(container.querySelector('[data-told-text]')!.textContent).toBe('no answer')
    act(() => (container.querySelector('[data-told-close]') as HTMLElement).click())
    expect(closed).toBe(1)
  })
})
