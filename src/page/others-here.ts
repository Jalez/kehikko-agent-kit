import type { RowProof } from './conversation-actions.js'
export { useConversationActions } from './conversation-actions.js'
import { useRecovery } from './recovery.js'
import { createElement as h, useRef, useState } from 'react'

import type { PageButton, PageButtonProps } from './told.js'

/**
 * The strip above the terminal while the place holds conversations besides its own: how many, and — opened — each
 * one by its title, what it is doing and when it was last active, with a Delete beside it. The same strip in every
 * agent module; the button is the module's. The Inbox item (`serve/extras-item`) says the same and comes here.
 *
 * Delete asks once: the first press asks the module's server what would be lost (`serve/delete-extra`, no change
 * made) and shows those words with Delete and Keep; the second press deletes. A conversation that is working or
 * waiting for the person has no Delete, and says why. Every string is text, never markup.
 */

export interface OtherHere {
  id: string
  title: string
  /** Its second line, as the chooser words it ("idle · 2 h ago"). */
  detail: string
  /** Working or waiting for the person: Delete is refused, and this says why. */
  busy: string | null
}

export type AskDelete = (session: string, confirm: boolean, reviewed?: string) => Promise<{ outcome: 'ask'; lost: string; reviewed?: string } | { outcome: 'deleted'; said: string } | { outcome: 'refused'; why: string }>

/** A refusal at confirmation can mean the server now has a different question. */
export function deletionFor(
  at: { projectPath: string; key: string } | null,
  remove: ((project: string, key: string, ...args: Parameters<AskDelete>) => ReturnType<AskDelete>) | undefined,
  refresh: () => void,
): AskDelete {
  return async (session, confirm, reviewed) => {
    if (!at || !remove) return { outcome: 'refused', why: 'No conversation to delete.' }
    const answer = await remove(at.projectPath, at.key, session, confirm, confirm ? reviewed : undefined)
    if (confirm || answer.outcome === 'deleted') refresh()
    return answer
  }
}


/** The strip's line, word for word. */
export function othersLine(n: number): string {
  return `This space has ${n} other conversation${n === 1 ? '' : 's'} besides its own. It opens its own; delete the ones you no longer need.`
}

const button = (Button: PageButton, props: Omit<PageButtonProps, 'size' | 'variant' | 'className'> & { className?: string; data?: string }, label: string) =>
  h(Button, { size: 'sm', variant: 'outline', className: `h-6 shrink-0 px-2 text-xs ${props.className ?? ''}`, title: props.title, onClick: props.onClick, ...(props.data ? { [props.data]: true } : {}) } as PageButtonProps, label)

export function OthersHere({ others, Button, ask, onOpen }: { others: readonly OtherHere[]; Button: PageButton; ask: AskDelete; onOpen?: (session: string) => void }) {
  const [open, setOpen] = useState(false)
  // The text and its exact review travel together. A late reply cannot replace only the snapshot.
  const pending = useRef(false)
  const scope = JSON.stringify(others.map(one => [one.id, one.title, one.busy]))
  const [asking, setAsking] = useState<{ scope: string; session: string; lost: string; reviewed?: string } | null>(null)
  if (asking && asking.scope !== scope) setAsking(null)
  const [said, setSaid] = useState<string | null>(null)
  if (!others.length && !said) return null
  const press = (session: string, confirm: boolean) => {
    if (pending.current || !others.some(one => one.id === session && !one.busy)) return
    if (confirm && (asking?.session !== session || asking.scope !== scope)) return
    pending.current = true
    setAsking(null)
    setSaid(confirm ? 'Deleting…' : 'Checking what would be lost…')
    void ask(session, confirm, confirm ? asking?.reviewed : undefined).then(
      (answer) => {
        setSaid(null)
        if (answer.outcome === 'ask') return setAsking({ scope, session, lost: answer.lost, reviewed: answer.reviewed })
        setAsking(null)
        setSaid(answer.outcome === 'deleted' ? answer.said : answer.why)
      },
      (error: unknown) => {
        setAsking(null)
        setSaid(`Could not delete it: ${error instanceof Error ? error.message : String(error)}`)
      },
    ).finally(() => { pending.current = false })
  }
  return h(
    'div',
    { className: 'border-b px-2 py-1 text-[11px]', role: 'region', 'aria-label': 'Other conversations here', 'data-others-here': true },
    h(
      'div',
      { className: 'flex items-center gap-2' },
      h('span', { className: 'text-muted-foreground min-w-0 flex-1' }, others.length ? othersLine(others.length) : ''),
      others.length ? button(Button, { title: open ? 'Hide them' : 'Show them', onClick: () => { setAsking(null); setOpen(!open) }, data: 'data-others-toggle' }, open ? 'Hide' : 'Show') : null,
    ),
    said ? h('p', { className: 'text-foreground mt-1', role: 'status', 'data-others-said': true }, said) : null,
    open
      ? h(
          'ul',
          { className: 'mt-1 flex flex-col gap-1' },
          ...others.map((one) =>
            h(
              'li',
              { key: one.id, className: 'flex flex-col gap-1', 'data-other': one.id },
              h(
                'div',
                { className: 'flex items-center gap-2' },
                h(
                  'span',
                  { className: 'min-w-0 flex-1 truncate' },
                  onOpen ? h('button', { type: 'button', className: 'text-foreground hover:underline', onClick: () => onOpen(one.id) }, one.title || 'No prompt yet') : h('span', { className: 'text-foreground' }, one.title || 'No prompt yet'),
                  h('span', { className: 'text-muted-foreground' }, ` — ${one.detail}`),
                ),
                one.busy
                  ? h('span', { className: 'text-muted-foreground shrink-0', 'data-delete-refused': true }, one.busy)
                  : button(Button, { title: 'Review what will be moved to trash or retained', onClick: () => press(one.id, false), data: 'data-delete-other' }, 'Review deletion…'),
              ),
              asking?.scope === scope && asking.session === one.id
                ? h(
                    'div',
                    { className: 'flex items-center gap-2 pl-2', role: 'alertdialog', 'aria-label': 'Delete this conversation?', 'data-delete-confirm': true,
                      onKeyDown: (event: React.KeyboardEvent) => { if (event.key === 'Escape') setAsking(null) } },
                    h('span', { className: 'text-foreground min-w-0 flex-1' }, asking.lost),
                    button(Button, { title: 'Confirm deletion as described', onClick: () => press(one.id, true), data: 'data-delete-yes' }, 'Confirm deletion'),
                    button(Button, { title: 'Keep it', onClick: () => setAsking(null), data: 'data-delete-no' }, 'Keep'),
                  )
                : null,
            ),
          ),
        )
      : null,
  )
}

/** Only a successful detach may change the remembered session or the view. */
export function detachmentFor(
  at: { projectPath: string; key: string } | null,
  detach: (project: string, key: string, session: string, proof?: RowProof) => Promise<unknown>,
  detached: (session: string) => void,
) {
  return async (session: string, proof?: RowProof) => {
    if (!at) throw new Error('No place selected.')
    if (proof) await detach(at.projectPath, at.key, session, proof)
    else await detach(at.projectPath, at.key, session)
    detached(session)
  }
}

interface DetachListing {
  attached?: readonly string[]
  own?: string | null
  sessions: readonly { id: string; label: string; missing?: boolean; task?: boolean }[]
}

/** Even an attachment with no local row must be removable without opening a terminal. */
export function DetachRows({ listing, Button, detach, recovery, requestDetach, requestKeep, resume, place }: {
  requestKeep?: (id: string) => void
  resume?: (id: string) => void
  listing: DetachListing
  requestDetach?: (id: string) => void
  place?: string
  recovery?: { live: string | null; stale: { id: string; clear(): void } | null }
  Button: PageButton
  detach: (session: string) => Promise<void>
}) {
  const attached = listing.attached ?? (listing.own ? [listing.own] : [])
  const rows = new Map(listing.sessions.map(one => [one.id, one]))
  const ids = [...new Set([...attached, ...rows.keys()])].filter(id => {
    const row = rows.get(id)
    if (attached.includes(id)) return Boolean(requestDetach) || (recovery && recovery.live !== id) || attached.length > 1 || !row || row.missing || row.task
    return !row?.task
  })
  const stale = recovery?.stale
  const local = useRecovery(JSON.stringify([place, attached, ids]), attached, (_, id) => detach(id))
  if (!ids.length && !stale) return null
  return h('div', { role: 'group', 'aria-label': 'Detach conversations', className: 'max-h-[40%] shrink-0 overflow-auto border-b p-2 text-xs' },
    stale && h('div', null, 'This browser remembers ', stale.id, ', which is no longer listed here. ',
      button(Button, { title: 'Clear the saved selection and keep history', onClick: stale.clear, data: 'data-clear-selection' }, 'Clear saved selection')),
    ids.length > 0 && h('p', null, 'Detach from this space and keep the conversation history.'),
    local.prompt,
    ...ids.map(id => {
      const row = rows.get(id)
      const usable = row && !row.missing && !row.task && attached.includes(id)
      return h('div', { key: id, className: 'flex items-center gap-2' },
        h('span', { className: 'min-w-0 flex-1 break-all' }, row?.task && 'Task · ', row?.label, ' ', id, !row || row.missing ? ' (unavailable here)' : ''),
        usable && attached.length > 1 && requestKeep && h('button', { type: 'button', onClick: () => requestKeep(id) }, 'Keep attached'),
        usable && attached.length === 1 && resume && h('button', { type: 'button', onClick: () => resume(id) }, 'Resume'),
        button(Button, { title: `Detach ${id} and keep history`, onClick: () => requestDetach ? requestDetach(id) : local.ask('Detach', id), data: 'data-detach' }, 'Detach'))
    }))
}

export function AttachmentChoices({ listing, keep, place, requestKeep }: {
  listing: DetachListing & { current?: string | null }
  place?: string
  requestKeep?: (id: string) => void
  keep: (session: string) => void
}) {
  const local = useRecovery(JSON.stringify([place, listing.attached, listing.sessions.map(row => [row.id, row.task, row.missing])]),
    listing.attached ?? [], (_, id) => keep(id))
  if (!listing.attached || listing.attached.length < 2) return null
  return h('div', { role: 'group', 'aria-label': 'Choose the attached conversation', className: 'flex flex-col gap-2 overflow-auto p-3' },
    'Choose one conversation to keep attached. The others will be disconnected. All histories will be kept.',
    local.prompt,
    ...listing.attached.map(id => {
      const row = listing.sessions.find(one => one.id === id)
      const unavailable = !row || row.missing || row.task
      const status = [listing.current === id && 'Current', listing.own === id && 'Own', row?.task && 'Task'].filter(Boolean).join(' · ')
      return h('button', { type: 'button', className: 'border p-2 text-left', key: id, disabled: unavailable,
        onClick: () => { if (!unavailable) requestKeep ? requestKeep(id) : local.ask('Keep', id) } },
        status && h('strong', null, status, ' — '), row?.label, ' ', id,
        h('span', { className: 'block' }, unavailable ? 'Unavailable here' : 'Keep attached'))
    }))
}

/** A management view belongs only to the selection that opened it. */
export function useConversationMenu(scope: string, enabled: boolean) {
  const [selected, setSelected] = useState<string | null>(null)
  const open = enabled && selected === scope
  if (selected !== null && !open) setSelected(null)
  return {
    item: { kind: 'run', id: 'manage-conversations', label: open ? 'Close conversation controls' : 'Manage conversations' } as const,
    open,
    toggle: () => { if (enabled) setSelected(old => old === scope ? null : scope) },
    close: () => setSelected(null),
  }
}
