import type { PressAnswer } from 'kehikot-module-protocol/client'

import { FOOT, WORKING, type FooterContext, type FooterState } from './footer.js'

/**
 * What an agent module's Sessions page answers a press on its header and its footer: whether it is taken,
 * and what is done. The same in every agent module; what the page holds and can do is handed in, and the
 * answer is the page's (`true`, or the sentence a refusal says). Moved as it is from every module's
 * `Sessions` (`src/app.tsx`), so that what is answered is what is tested.
 */

/** What a press on the footer reaches: what the footer declared, and what the page does. */
export interface FooterPress<C extends FooterContext = FooterContext> {
  /** The footer as declared, which a press is judged against. */
  state: FooterState<C>
  /** A view is on screen. */
  view: boolean
  /** Why Compact and Clear wait, or null when they may be pressed. */
  ready: string | null
  /** The session on screen is working: a restart waits. */
  working: boolean
  /** The session on screen can be restarted (it has a session, and the server restarts). */
  canRestart: boolean
  /** The host wrote the clipboard (`yes`), or could not. */
  copied(how: 'yes' | 'failed'): void
  dismissDisconnected(): void
  /** Type Compact or Clear into the session on screen: false when its connection is not open. */
  command(which: 'compact' | 'clear'): boolean
  /** Say what the last press came to, in the footer, for a while. */
  said(text: string): void
  /** What a Compact sent says: the program is compacting it. */
  compactSent: string
  restartMoved(): void
  /** Dismiss the line about the renamed folder: false when there is none. */
  dismissMoved(): boolean
  restartFolders(): void
  restartDoors(): void
  resume(): void
  startNew(): void
  tryAgain(): void
  showLog(on: boolean): void
}

/** The page's answer to a press on its footer (protocol 2.38.0). */
export function footerPress<C extends FooterContext>(item: string, value: string | boolean | undefined, carried: string | undefined, at: FooterPress<C>): PressAnswer {
  const { state } = at
  if (item === FOOT.COPY_HERE) {
    if (!state.unconnected) return 'A conversation is connected here already.'
    at.copied(carried === 'copy' ? 'yes' : 'failed')
    return true
  }
  if (item === FOOT.DISMISS_DISCONNECTED) {
    if (!state.disconnected) return 'There is nothing to dismiss.'
    at.dismissDisconnected()
    return true
  }
  if (item === FOOT.COMPACT || item === FOOT.CLEAR) {
    const which = item === FOOT.COMPACT ? 'compact' : 'clear'
    if (!state.line || !at.view) return 'There is no session on screen.'
    if (at.ready) return `${which === 'compact' ? 'Compact' : 'Clear'} waits: ${at.ready}`
    if (!at.command(which)) return 'The session’s connection is not open; nothing was sent.'
    at.said(which === 'compact' ? at.compactSent : 'Clear sent: a new conversation starts here.')
    return true
  }
  if (item === FOOT.RESTART_MOVED) {
    if (!state.moved) return 'The folder is not renamed any more.'
    if (at.working) return WORKING
    if (!at.canRestart) return 'There is no session here to restart.'
    at.restartMoved()
    return true
  }
  if (item === FOOT.DISMISS_MOVED) {
    if (!at.view || !at.dismissMoved()) return 'There is nothing to dismiss.'
    return true
  }
  if (item === FOOT.RESTART_FOLDERS) {
    if (!state.folders) return 'The session has the folders set now already.'
    if (at.working) return WORKING
    at.restartFolders()
    return true
  }
  if (item === FOOT.RESTART_DOORS) {
    if (!state.doors) return 'The kehikko’s modules are the session’s already.'
    if (at.working) return WORKING
    at.restartDoors()
    return true
  }
  if (item === FOOT.RESUME) {
    if (!state.ended || !at.view) return 'There is no ended session to resume.'
    at.resume()
    return true
  }
  if (item === FOOT.START_NEW) {
    if (!state.ended?.fresh) return 'There is nothing here that needs a new conversation.'
    at.startNew()
    return true
  }
  if (item === FOOT.TRY_AGAIN) {
    if (!state.installFailed) return 'There is no failed install to try again.'
    at.tryAgain()
    return true
  }
  if (item === FOOT.INSTALL_LOG) {
    if (!state.installFailed) return 'There is no failed install whose log to show.'
    if (typeof value !== 'boolean') return 'Say whether to show the log.'
    at.showLog(value)
    return true
  }
  return 'That is not something here.'
}

/** The ids of the header's items a press is answered for (the module's, from its `conversations.ts`). */
export interface HeaderIds {
  /** The View menu, and its values for a new conversation, disconnecting, and none connected. */
  view: string
  fresh: string
  disconnect: string
  notConnected: string
  /** "What this conversation was told". */
  told: string
  /** Make the conversation on screen this place's own. */
  makeOwn: string
}

/** A switch of the project's settings in the header (Resume conversations cut off by a restart, …). */
export interface HeaderToggle {
  id: string
  /** What a press without a yes or no is told. */
  ask: string
}

/** What a press on the header reaches: the conversation on screen, this kehikko's, and what the page does. */
export interface HeaderPress {
  ids: HeaderIds
  /** The conversation on screen, or null for a new one or none. */
  session: string | null
  /** This kehikko's conversations, as the View menu lists them. */
  rows: readonly { id: string }[]
  /** A place is open, with a view on screen: what disconnecting needs. */
  placed: boolean
  /** The page has a place (`at`), for telling and making its own. */
  at: boolean
  /** The project's switches, and whether the server takes a change to them. */
  toggles: readonly HeaderToggle[]
  canSet: boolean
  canTell: boolean
  canAssign: boolean
  open(session: string): void
  openNew(): void
  /** Take the conversation on screen off this kehikko's record, then off the screen. */
  disconnect(): void
  set(id: string, on: boolean): void
  tell(session: string): void
  makeOwn(session: string): void
}

/** The page's answer to a press on its header. */
export function headerPress(item: string, value: string | boolean | undefined, at: HeaderPress): PressAnswer {
  const { ids, session } = at
  const on = session !== null && at.rows.some((one) => one.id === session)
  if (item === ids.view && value === ids.fresh) {
    if (session === null) return true
    at.openNew()
    return true
  }
  if (item === ids.view && value === ids.disconnect) {
    /* Disconnect, from the chooser: off the record, then off the screen. Unconfirmed: it is kept. */
    if (!session || !on || !at.placed) return 'There is no conversation of this kehikko’s on screen to disconnect.'
    at.disconnect()
    return true
  }
  if (item === ids.view) {
    if (typeof value !== 'string') return 'Choose one of this kehikko’s conversations.'
    if (value === session || (value === ids.notConnected && session === null)) return true
    if (!at.rows.some((one) => one.id === value)) return 'That conversation is no longer connected to this kehikko.'
    at.open(value)
    return true
  }
  const toggle = at.toggles.find((one) => one.id === item)
  if (toggle) {
    if (typeof value !== 'boolean' || !at.at || !at.canSet) return toggle.ask
    at.set(toggle.id, value)
    return true
  }
  if (item === ids.told) {
    if (!session || !on || !at.at || !at.canTell) return 'There is no conversation of this kehikko’s on screen.'
    at.tell(session)
    return true
  }
  if (item === ids.makeOwn) {
    if (!session || !on || !at.at || !at.canAssign) return 'There is no conversation of this kehikko’s on screen to make its own.'
    at.makeOwn(session)
    return true
  }
  return 'That is not something here.'
}
