import { createElement as h, useEffect, useRef, useState, type KeyboardEvent } from 'react'

/**
 * The question, when the session a place would open is already open in another process of the
 * program that cannot be attached to. Nothing has been started and nothing will be until a person
 * says. It is drawn where the terminal would be — which is empty, since nothing was started — and it
 * is two rows:
 *
 *  - **Leave it.** First, and where the keyboard starts: Enter on a question somebody did not expect
 *    should start nothing.
 *  - **The other answer** (the module's words: a copy, or opening it anyway). With what that means said
 *    beside it, BEFORE it is chosen.
 *
 * Neither does anything to the other process. There is no third row that would: it may be in the
 * middle of something. It is asked ONCE per conversation while the same process (pid and start time)
 * has it: the answer is kept (`page/answers`), and coming back opens the copy again, or shows the quiet
 * line, without asking. The same question in every agent module; what it says is the module's.
 */

/** One answer: its word, and what it means, said beside it. */
export interface ElsewhereRow {
  word: string
  means: string
}

export function ElsewhereQuestion({
  said,
  kind,
  leave,
  copy,
  onLeave,
  onCopy,
}: {
  /** The question in the module's words: which conversation, where it is open, that nothing was started. */
  said: string
  /** What kind of process has it, as the server said; absent when it only said that somebody does. */
  kind?: string
  leave: ElsewhereRow
  copy: ElsewhereRow
  onLeave: () => void
  onCopy: () => void
}) {
  const [at, setAt] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    list.current?.focus()
  }, [])

  const rows = [
    { id: 'leave', ...leave, act: onLeave },
    { id: 'copy', ...copy, act: onCopy },
  ]

  const key = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget && (event.key === 'Enter' || event.key === ' ')) return
    if (event.key === 'ArrowDown' || event.key === 'j') setAt(Math.min(rows.length - 1, at + 1))
    else if (event.key === 'ArrowUp' || event.key === 'k') setAt(Math.max(0, at - 1))
    else if (event.key === 'Enter' || event.key === ' ') rows[at]?.act()
    else if (event.key === 'Escape') onLeave()
    else if (event.key === '1' || event.key === '2') rows[Number(event.key) - 1]?.act()
    else return
    event.preventDefault()
  }

  return h(
    'div',
    {
      ref: list,
      tabIndex: 0,
      role: 'listbox',
      'aria-label': said,
      'data-elsewhere-question': kind ?? 'unknown',
      onKeyDown: key,
      className: 'flex h-full min-h-0 flex-col gap-0.5 overflow-auto p-2 font-mono text-xs outline-none',
    },
    h('p', { className: 'text-muted-foreground px-2 pb-1' }, said),
    rows.map((row, index) =>
      h(
        'button',
        {
          key: row.id,
          type: 'button',
          role: 'option',
          'aria-selected': index === at,
          'data-row': row.id,
          className: `flex w-full min-w-0 items-baseline gap-2 rounded px-2 py-1 text-left ${index === at ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/60'}`,
          onClick: row.act,
          onMouseMove: () => setAt(index),
        },
        h('span', { className: 'text-muted-foreground w-3 shrink-0 text-right' }, index + 1),
        h('span', { className: 'shrink-0' }, row.word),
        h('span', { className: 'text-muted-foreground min-w-0 flex-1' }, row.means),
      ),
    ),
  )
}
