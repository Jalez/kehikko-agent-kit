import { createElement as h, useState } from 'react'

// A feed refresh may reorder rows without changing what the person confirmed.
export function recoveryScope(place: unknown, listing?: {
  attached?: readonly string[]
  own?: string | null
  sessions: readonly { id: string; missing?: boolean; task?: boolean }[]
} | null) {
  return JSON.stringify([place, listing?.attached?.slice().sort(), listing?.own,
    listing?.sessions.map(row => JSON.stringify([row.id, row.missing, row.task])).sort()])
}

type Action = 'Keep' | 'Detach'
type Request = { action: Action; id: string; scope: string; pending?: boolean; failure?: string }

/** A change of place or membership discards consent, even if the old list later returns. */
export function useRecovery(scope: string, attached: readonly string[], apply: (action: Action, id: string) => unknown) {
  const [request, set] = useState<Request | null>(null)
  if (request && request.scope !== scope) set(null)
  const ask = (action: Action, id: string) => set(old => old?.pending ? old : { action, id, scope })
  if (!request || request.scope !== scope) return { ask, prompt: null }
  const { action, id, pending, failure } = request
  const others = attached.filter(one => one !== id)
  const cancel = () => set(null)
  const confirm = async () => {
    if (pending) return
    const running = { action, id, scope, pending: true }
    set(running)
    try {
      await apply(action, id)
      set(old => old === running ? null : old)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      set(old => old === running ? { ...request, failure: message } : old)
    }
  }
  const prompt = h('div', {
    role: 'group', 'aria-label': 'Confirm conversation change', className: 'shrink-0 overflow-auto break-all border-b p-2',
    onKeyDown: (event: React.KeyboardEvent) => { if (!pending && event.key === 'Escape') cancel() },
  },
    h('p', { role: 'status' }, action === 'Detach' ? `Detach ${id}?` :
      `Keep ${id} attached${others.length ? ' and disconnect ' + others.join(', ') : ''}?`, ' All histories will be kept.'),
    failure !== undefined && h('p', { role: 'alert' }, `Could not ${action.toLowerCase()} ${id}: ${failure}`),
    h('button', { type: 'button', className: 'border p-2', disabled: pending, onClick: confirm }, pending ? 'Saving…' : action + ' ' + id),
    h('button', { type: 'button', className: 'border p-2', autoFocus: true, disabled: pending, onClick: cancel }, 'Cancel'))
  return { ask, prompt }
}
