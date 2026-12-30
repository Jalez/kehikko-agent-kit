import { useEffect, useMemo, useRef, useState } from 'react'
import { conversationScope, VIEW, type ConversationRow } from './conversations.js'

export interface RowProof { pass: string; token: string }
export interface RowPress {
  pass?: string
  item: string
  value?: string | boolean
  place?: 'header' | 'footer'
  optionAction?: 'edit' | 'delete'
  token?: string
  text?: string
}
export interface RowControls {
  token?: string
  edit?: { text: string }
  remove?: { confirm: string }
}
interface Inputs {
  at: { projectPath: string; key: string } | null
  rows: readonly ConversationRow[]
  api: { rename?(projectPath: string, key: string, session: string, label: string, proof: RowProof): Promise<unknown> }
  detach(session: string, proof: RowProof): Promise<void>
  refresh(): void
}

/** One snapshot for both the declared controls and the presses we will accept. */
export function conversationActions({ at, rows, api, detach, refresh }: Inputs, lock: { current: boolean }, nonce: string) {
  const options = new Map<string, RowControls>()
  if (at && nonce) for (const row of rows) {
    if (row.missing) continue
    const name = row.customName || row.label
    const busy = row.state === 'working' || row.state === 'needs-you'
    const controls: RowControls = {}
    if (api.rename) controls.edit = { text: name.replace(/[\x00-\x1f\x7f]+/g, ' ').slice(0, 200) }
    if (!busy) controls.remove = { confirm: 'Remove from this space? Conversation history will be kept.' }
    if (controls.edit || controls.remove) controls.token = nonce + '-' + options.size
    options.set(row.id, controls)
  }
  return {
    option: (row: ConversationRow) => options.get(row.id) ?? {},
    handles: (press: RowPress) => press.optionAction !== undefined,
    async press(p: RowPress): Promise<true | string> {
      const row = typeof p.value === 'string' && options.get(p.value)
      if (!p.pass || !at || !row || !row.token || p.token !== row.token || p.item !== VIEW || p.place === 'footer' || typeof p.value !== 'string') {
        return 'Refresh the conversation list.'
      }
      if (lock.current) return 'Wait for the previous change to finish.'
      const proof = { pass: p.pass, token: row.token }
      lock.current = true
      try {
        if (p.optionAction === 'edit' && row.edit && api.rename) {
          const name = typeof p.text === 'string' ? p.text.trim() : ''
          if (!name || name.length > 200 || /[\x00-\x1f\x7f]/.test(name)) return 'Enter a single-line name of 1–200 characters.'
          await api.rename(at.projectPath, at.key, p.value, name, proof)
          refresh()
        } else if (p.optionAction === 'delete' && row.remove && p.text === undefined) {
          await detach(p.value, proof)
        } else return 'This action is unavailable. Refresh the conversation list.'
        options.delete(p.value)
        return true
      } catch (error) {
        // A refusal can mean membership or busy state changed since the menu opened.
        refresh()
        const why = error instanceof Error ? error.message : String(error)
        return p.optionAction === 'delete' ? 'Could not remove this conversation. ' + why : why
      } finally {
        lock.current = false
      }
    },
  }
}

export function useConversationActions(inputs: Inputs) {
  const lock = useRef(false)
  const { at, rows, api } = inputs
  const scope = JSON.stringify([at?.projectPath, at?.key, Boolean(api.rename),
    rows.map(row => [row.id, row.customName, row.label, row.missing, row.state])])
  const projectPath = at?.projectPath
  const key = at?.key
  const place = JSON.stringify([projectPath, key])
  const [stamp, setStamp] = useState<{ place: string; digest: string } | null>(null)
  useEffect(() => {
    if (!projectPath || !key || !globalThis.crypto?.subtle) return
    let current = true
    void conversationScope(projectPath, key).then(digest => {
      if (current) setStamp({ place, digest })
    })
    return () => { current = false }
  }, [place, projectPath, key])
  const nonce = useMemo(() => stamp?.place === place ? stamp.digest + '-' + crypto.randomUUID() : '', [scope, stamp, place])
  return { ...conversationActions(inputs, lock, nonce), nonce }
}
