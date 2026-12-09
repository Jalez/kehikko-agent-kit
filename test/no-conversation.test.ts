import { afterEach, describe, expect, test } from 'bun:test'
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'

import { NoConversationBar, copyText } from '../src/page/no-conversation.ts'
import type { PageButtonProps } from '../src/page/told.ts'

/*
 * The bar while no conversation is connected: the module's words, its command in a <code>, and a
 * button that copies the command and says whether it could.
 */

const Button = ({ size: _size, variant: _variant, children, ...rest }: PageButtonProps) => h('button', rest, children)
const words = {
  command: '/here',
  none: 'No conversation is connected to this kehikko. Type /here in the conversation you want here.',
  started: 'A new conversation: it becomes this kehikko’s own once you say something in it. For one started elsewhere, type /here in it.',
}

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

describe('the bar', () => {
  test('says the module’s words, the command as code, once', () => {
    const bar = render(h(NoConversationBar, { words, Button })).querySelector('[data-no-conversation]')!
    expect(bar.getAttribute('role')).toBe('status')
    expect(bar.querySelector('span')!.textContent).toBe(words.none)
    expect(bar.querySelector('code')!.textContent).toBe('/here')
    expect(bar.querySelector('[data-copy-command]')!.textContent).toBe('Copy /here')
  })

  test('while its own new conversation is on screen, says that instead', () => {
    const bar = render(h(NoConversationBar, { words, Button, started: true })).querySelector('[data-no-conversation]')!
    expect(bar.querySelector('span')!.textContent).toBe(words.started)
  })

  test('copies the command, and says when it could not', async () => {
    const copied: string[] = []
    const ok = render(h(NoConversationBar, { words, Button, copy: async (text: string) => (copied.push(text), true) }))
    await act(async () => (ok.querySelector('[data-copy-command]') as HTMLElement).click())
    expect(copied).toEqual(['/here'])
    expect(ok.querySelector('[data-copy-command]')!.textContent).toBe('Copied')
    act(() => root?.unmount())
    host?.remove()

    const failed = render(h(NoConversationBar, { words, Button, copy: async () => false }))
    await act(async () => (failed.querySelector('[data-copy-command]') as HTMLElement).click())
    expect(failed.querySelector('[data-copy-command]')!.getAttribute('title')).toBe('Could not copy: select /here and copy it')
  })
})

describe('copying', () => {
  test('the clipboard where the frame may use it', async () => {
    const was = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    const written: string[] = []
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => void written.push(text) } })
    try {
      expect(await copyText('x')).toBe(true)
      expect(written).toEqual(['x'])
    } finally {
      if (was) Object.defineProperty(navigator, 'clipboard', was)
      else delete (navigator as { clipboard?: unknown }).clipboard
    }
  })
})
