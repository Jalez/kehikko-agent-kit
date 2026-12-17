import { describe, expect, test } from 'bun:test'

import { FOOT, WORKING, type FooterState } from '../src/page/footer.ts'
import { footerPress, headerPress, type FooterPress, type HeaderPress } from '../src/page/sessions-press.ts'

/*
 * What the Sessions page answers a press on its footer and its header: taken (`true`) and done, or refused
 * with the sentence the person or the agent is told, and nothing done.
 */

const none: FooterState = { line: null, moved: null, doors: null, ended: null, installFailed: null }
const line: FooterState['line'] = { context: null, ready: null, said: null }

/** A page that records what it was asked to do. */
function footer(state: Partial<FooterState>, more: Partial<FooterPress> = {}) {
  const done: string[] = []
  const at: FooterPress = {
    state: { ...none, ...state },
    view: true,
    ready: null,
    working: false,
    canRestart: true,
    copied: (how) => done.push(`copied ${how}`),
    dismissDisconnected: () => done.push('dismiss disconnected'),
    command: (which) => (done.push(`type ${which}`), true),
    said: (text) => done.push(`said ${text}`),
    compactSent: 'Compact sent: Example is compacting the conversation.',
    restartMoved: () => done.push('restart moved'),
    dismissMoved: () => (done.push('dismiss moved'), true),
    restartFolders: () => done.push('restart folders'),
    restartDoors: () => done.push('restart doors'),
    resume: () => done.push('resume'),
    startNew: () => done.push('new'),
    tryAgain: () => done.push('try again'),
    showLog: (on) => done.push(`log ${on}`),
    ...more,
  }
  return { press: (item: string, value?: string | boolean, carried?: string) => footerPress(item, value, carried, at), done }
}

describe('a press on the footer', () => {
  test('Copy: what the host could write says what the button says; none connected is the only time it is there', () => {
    const page = footer({ unconnected: { copy: true, copied: null } })
    expect(page.press(FOOT.COPY_HERE, undefined, 'copy')).toBe(true)
    expect(page.press(FOOT.COPY_HERE)).toBe(true)
    expect(page.done).toEqual(['copied yes', 'copied failed'])
    expect(footer({}).press(FOOT.COPY_HERE, undefined, 'copy')).toBe('A conversation is connected here already.')
  })

  test('Dismiss a disconnect, only while it is said', () => {
    const page = footer({ disconnected: 'Disconnected “a”.' })
    expect(page.press(FOOT.DISMISS_DISCONNECTED)).toBe(true)
    expect(page.done).toEqual(['dismiss disconnected'])
    expect(footer({}).press(FOOT.DISMISS_DISCONNECTED)).toBe('There is nothing to dismiss.')
  })

  test('Compact and Clear are typed into the session on screen, and what they came to is said', () => {
    const page = footer({ line })
    expect(page.press(FOOT.COMPACT)).toBe(true)
    expect(page.press(FOOT.CLEAR)).toBe(true)
    expect(page.done).toEqual(['type compact', 'said Compact sent: Example is compacting the conversation.', 'type clear', 'said Clear sent: a new conversation starts here.'])
  })

  test('Compact and Clear wait, say why, and are not typed: no line, no view, not ready, no connection', () => {
    expect(footer({}).press(FOOT.COMPACT)).toBe('There is no session on screen.')
    expect(footer({ line }, { view: false }).press(FOOT.CLEAR)).toBe('There is no session on screen.')
    const busy = footer({ line }, { ready: 'It is working.' })
    expect(busy.press(FOOT.COMPACT)).toBe('Compact waits: It is working.')
    expect(busy.press(FOOT.CLEAR)).toBe('Clear waits: It is working.')
    expect(busy.done).toEqual([])
    const closed = footer({ line }, { command: () => false })
    expect(closed.press(FOOT.COMPACT)).toBe('The session’s connection is not open; nothing was sent.')
    expect(closed.done).toEqual([])
  })

  test('Restart in the new folder: only while renamed, not while it works, and only with a session to restart', () => {
    const moved = { to: '/new', notMoved: null, working: false, canRestart: true }
    const page = footer({ moved })
    expect(page.press(FOOT.RESTART_MOVED)).toBe(true)
    expect(page.done).toEqual(['restart moved'])
    expect(footer({}).press(FOOT.RESTART_MOVED)).toBe('The folder is not renamed any more.')
    expect(footer({ moved }, { working: true }).press(FOOT.RESTART_MOVED)).toBe(WORKING)
    expect(footer({ moved }, { canRestart: false }).press(FOOT.RESTART_MOVED)).toBe('There is no session here to restart.')
  })

  test('Dismiss the renamed folder: only with a view and a line to dismiss', () => {
    const page = footer({})
    expect(page.press(FOOT.DISMISS_MOVED)).toBe(true)
    expect(page.done).toEqual(['dismiss moved'])
    expect(footer({}, { view: false }).press(FOOT.DISMISS_MOVED)).toBe('There is nothing to dismiss.')
    expect(footer({}, { dismissMoved: () => false }).press(FOOT.DISMISS_MOVED)).toBe('There is nothing to dismiss.')
  })

  test('Restart for the folders and for the doors: only while said, not while it works', () => {
    const page = footer({ folders: { working: false }, doors: { added: ['Paper'], removed: [], working: false } })
    expect(page.press(FOOT.RESTART_FOLDERS)).toBe(true)
    expect(page.press(FOOT.RESTART_DOORS)).toBe(true)
    expect(page.done).toEqual(['restart folders', 'restart doors'])
    expect(footer({}).press(FOOT.RESTART_FOLDERS)).toBe('The session has the folders set now already.')
    expect(footer({}).press(FOOT.RESTART_DOORS)).toBe('The kehikko’s modules are the session’s already.')
    const working = footer({ folders: { working: true }, doors: { added: ['Paper'], removed: [], working: true } }, { working: true })
    expect([working.press(FOOT.RESTART_FOLDERS), working.press(FOOT.RESTART_DOORS)]).toEqual([WORKING, WORKING])
    expect(working.done).toEqual([])
  })

  test('Resume an ended session, and a new conversation where it cannot be resumed', () => {
    const page = footer({ ended: { why: 'ended' } })
    expect(page.press(FOOT.RESUME)).toBe(true)
    expect(page.press(FOOT.START_NEW)).toBe('There is nothing here that needs a new conversation.')
    expect(page.done).toEqual(['resume'])
    expect(footer({}).press(FOOT.RESUME)).toBe('There is no ended session to resume.')
    expect(footer({ ended: { why: 'ended' } }, { view: false }).press(FOOT.RESUME)).toBe('There is no ended session to resume.')
    const fresh = footer({ ended: { why: 'gone', fresh: true } })
    expect(fresh.press(FOOT.START_NEW)).toBe(true)
    expect(fresh.done).toEqual(['new'])
  })

  test('the failed install: Try again, and its log shown or hidden on a yes or no', () => {
    const page = footer({ installFailed: { failed: 'npm exited with 1.', log: false } })
    expect(page.press(FOOT.TRY_AGAIN)).toBe(true)
    expect(page.press(FOOT.INSTALL_LOG, true)).toBe(true)
    expect(page.press(FOOT.INSTALL_LOG, false)).toBe(true)
    expect(page.press(FOOT.INSTALL_LOG, 'yes')).toBe('Say whether to show the log.')
    expect(page.done).toEqual(['try again', 'log true', 'log false'])
    expect(footer({}).press(FOOT.TRY_AGAIN)).toBe('There is no failed install to try again.')
    expect(footer({}).press(FOOT.INSTALL_LOG, true)).toBe('There is no failed install whose log to show.')
  })

  test('anything else is not something here', () => {
    expect(footer({}).press('elsewhere')).toBe('That is not something here.')
  })
})

const ids = { view: 'view', fresh: 'new', disconnect: 'disconnect', notConnected: 'none', told: 'told', makeOwn: 'make-own' }
const RESUME = { id: 'resume', ask: 'Say whether conversations cut off by a restart are resumed.' }
const STATUS = { id: 'status-line', ask: 'Say whether sessions started here show the status line.' }

function header(more: Partial<HeaderPress> = {}) {
  const done: string[] = []
  const at: HeaderPress = {
    ids,
    session: 'a',
    rows: [{ id: 'a' }, { id: 'b' }],
    placed: true,
    at: true,
    toggles: [RESUME, STATUS],
    canSet: true,
    canTell: true,
    canAssign: true,
    open: (session) => done.push(`open ${session}`),
    openNew: () => done.push('new'),
    disconnect: () => done.push('disconnect'),
    set: (id, on) => done.push(`set ${id} ${on}`),
    tell: (session) => done.push(`tell ${session}`),
    makeOwn: (session) => done.push(`own ${session}`),
    ...more,
  }
  return { press: (item: string, value?: string | boolean) => headerPress(item, value, at), done }
}

describe('a press on the header', () => {
  test('View: another of this kehikko’s conversations opens; the one on screen, or none while none is, is taken as it is', () => {
    const page = header()
    expect(page.press('view', 'b')).toBe(true)
    expect(page.press('view', 'a')).toBe(true)
    expect(header({ session: null }).press('view', 'none')).toBe(true)
    expect(page.done).toEqual(['open b'])
  })

  test('View: a conversation no longer connected, or no choice, is refused', () => {
    const page = header()
    expect(page.press('view', 'c')).toBe('That conversation is no longer connected to this kehikko.')
    expect(page.press('view', true)).toBe('Choose one of this kehikko’s conversations.')
    expect(page.press('view')).toBe('Choose one of this kehikko’s conversations.')
    expect(page.done).toEqual([])
  })

  test('View, new: a new conversation, unless a new one is what is on screen', () => {
    const page = header()
    expect(page.press('view', 'new')).toBe(true)
    expect(page.done).toEqual(['new'])
    const fresh = header({ session: null })
    expect(fresh.press('view', 'new')).toBe(true)
    expect(fresh.done).toEqual([])
  })

  test('View, disconnect: only this kehikko’s conversation on screen, in a place', () => {
    const page = header()
    expect(page.press('view', 'disconnect')).toBe(true)
    expect(page.done).toEqual(['disconnect'])
    const refused = 'There is no conversation of this kehikko’s on screen to disconnect.'
    expect(header({ session: null }).press('view', 'disconnect')).toBe(refused)
    expect(header({ session: 'c' }).press('view', 'disconnect')).toBe(refused)
    expect(header({ placed: false }).press('view', 'disconnect')).toBe(refused)
  })

  test('a project switch is set on a yes or no, each asked in its own words', () => {
    const page = header()
    expect(page.press('resume', false)).toBe(true)
    expect(page.press('status-line', true)).toBe(true)
    expect(page.done).toEqual(['set resume false', 'set status-line true'])
    expect(page.press('resume', 'off')).toBe(RESUME.ask)
    expect(page.press('status-line')).toBe(STATUS.ask)
    expect(header({ canSet: false }).press('resume', true)).toBe(RESUME.ask)
    expect(header({ at: false }).press('resume', true)).toBe(RESUME.ask)
  })

  test('What it was told, and making it this place’s own: only this kehikko’s conversation on screen', () => {
    const page = header()
    expect(page.press('told')).toBe(true)
    expect(page.press('make-own')).toBe(true)
    expect(page.done).toEqual(['tell a', 'own a'])
    for (const more of [{ session: null }, { session: 'c' }, { at: false }]) {
      expect(header(more).press('told')).toBe('There is no conversation of this kehikko’s on screen.')
      expect(header(more).press('make-own')).toBe('There is no conversation of this kehikko’s on screen to make its own.')
    }
    expect(header({ canTell: false }).press('told')).toBe('There is no conversation of this kehikko’s on screen.')
    expect(header({ canAssign: false }).press('make-own')).toBe('There is no conversation of this kehikko’s on screen to make its own.')
  })

  test('anything else is not something here', () => {
    expect(header().press('elsewhere', true)).toBe('That is not something here.')
    expect(header({ toggles: [] }).press('resume', true)).toBe('That is not something here.')
  })
})
