import { createElement as h, useState } from 'react'

import type { PageButton, PageButtonProps } from './told.js'

/**
 * The one line above the terminal while no conversation is connected to this kehikko: what is true,
 * what to type and where, and the command to copy. The same bar in every agent module; the words are
 * the module's (its program's name, its command), and so is the button it is drawn with.
 */

/** Put text on the clipboard: the async API where the frame may use it, else a selection copied the old way. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* A frame without the clipboard permission: the old way below. */
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const done = document.execCommand?.('copy') ?? false
    area.remove()
    return Boolean(done)
  } catch {
    return false
  }
}

/** The module's words: the command to type, the bar with none connected, and the bar while its own new conversation is on screen. Each sentence holds `command` once. */
export interface NoConversationWords {
  command: string
  none: string
  started: string
}

/**
 * The bar. With `started`, what is on screen is the new conversation the module started here, which
 * becomes the kehikko's own by itself (`words.started`): the command is only for one started elsewhere.
 * One row at any width it fits in, wrapping under that; never an Inbox item.
 */
export function NoConversationBar({ words, Button, copy = copyText, started = false }: { words: NoConversationWords; Button: PageButton; copy?: (text: string) => Promise<boolean>; started?: boolean }) {
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no')
  const command = words.command
  const [before, after] = (started ? words.started : words.none).split(command) as [string, string]
  return h(
    'div',
    { className: 'flex items-center gap-2 border-b px-2 py-1 text-[11px]', role: 'status', 'data-no-conversation': true },
    h('span', { className: 'text-muted-foreground min-w-0 flex-1' }, before, h('code', { className: 'text-foreground' }, command), after),
    h(
      Button,
      {
        size: 'sm',
        variant: 'outline',
        className: 'h-6 shrink-0 px-2 text-xs',
        'data-copy-command': true,
        title: copied === 'failed' ? `Could not copy: select ${command} and copy it` : `Copy ${command}`,
        onClick: () => void copy(command).then((done) => setCopied(done ? 'yes' : 'failed')),
      } as PageButtonProps,
      copied === 'yes' ? 'Copied' : `Copy ${command}`,
    ),
  )
}
