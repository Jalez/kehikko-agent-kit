import { afterEach, describe, expect, test } from 'bun:test'
import { act, createElement as h, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'

import { DisconnectedRow, DoorsRow, EndedRow, FoldersRow, InstallAsk, InstallFailedRow, LeftAloneLine, MovedRow, type RowButtonProps } from '../src/page/sessions-rows.ts'

/*
 * The rows the Sessions page draws itself when the host does not draw its footer: each a sentence and
 * its buttons, in the module's words, with the module's button and cover.
 */

const Button = ({ size: _size, variant, children, disabled, ...rest }: RowButtonProps) => h('button', { ...rest, disabled, 'data-variant': variant }, children)
const Cover = ({ state, name, children }: { state: string; name: string; children?: ReactNode }) => h('div', { 'data-cover': state, 'data-name': name }, children)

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
const buttons = (at: Element): HTMLButtonElement[] => Array.from(at.querySelectorAll('button'))
const click = (one: Element) => act(() => (one as HTMLElement).click())

describe('the rows along the bottom', () => {
  test('the folder renamed: which program still uses the old path, Restart in the new folder, and Dismiss', () => {
    const pressed: string[] = []
    const at = render(h(MovedRow, { Button, runs: 'Example', to: '/new', notMoved: null, working: false, canRestart: true, onRestart: () => pressed.push('restart'), onDismiss: () => pressed.push('dismiss') }))
    const row = at.querySelector('[data-moved="/new"]')!
    expect(row.getAttribute('role')).toBe('status')
    expect(row.querySelector('span')!.textContent).toBe("This folder was renamed to /new. Example still uses the old path; restart in the new folder when it's idle.")
    const [restart, dismiss] = buttons(row)
    expect([restart!.textContent, restart!.title, restart!.disabled]).toEqual(['Restart in the new folder', 'Ends this session and resumes it in the new folder', false])
    expect([dismiss!.textContent, dismiss!.dataset.variant]).toEqual(['Dismiss', 'ghost'])
    click(restart!)
    click(dismiss!)
    expect(pressed).toEqual(['restart', 'dismiss'])
  })

  test('the folder renamed: why it was not restarted is said after, and Restart waits while it works or with nothing to restart', () => {
    const working = render(h(MovedRow, { Button, runs: 'Example', to: '/new', notMoved: 'It could not be restarted.', working: true, canRestart: true, onRestart: () => {}, onDismiss: () => {} }))
    expect(working.querySelector('[data-moved] span')!.textContent).toEndWith("idle. It could not be restarted.")
    expect([buttons(working)[0]!.disabled, buttons(working)[0]!.title]).toEqual([true, 'It is working. Restart it when it is idle.'])
    act(() => root?.unmount())
    const none = render(h(MovedRow, { Button, runs: 'Example', to: '/new', notMoved: null, working: false, canRestart: false, onRestart: () => {}, onDismiss: () => {} }))
    expect(buttons(none)[0]!.disabled).toBe(true)
  })

  test('the kehikko’s modules changed: what was added, gone and moved, and Restart, which waits while it works', () => {
    let restarted = 0
    const at = render(h(DoorsRow, { Button, added: ['Paper'], removed: ['Flows'], working: false, onRestart: () => restarted++ }))
    expect(at.querySelector('[data-doors] span')!.textContent).toBe('Restart to load Paper’s tools. Flows left this kehikko; its tools stay until a restart.')
    expect(buttons(at)[0]!.title).toBe('Ends this session and resumes it with the doors of this kehikko now')
    click(buttons(at)[0]!)
    expect(restarted).toBe(1)
    act(() => root?.unmount())
    const moved = render(h(DoorsRow, { Button, added: [], removed: [], moved: ['paper'], working: true, onRestart: () => {} }))
    expect(moved.querySelector('[data-doors] span')!.textContent).toBe('paper is at an old address in this session. Restart it to reconnect.')
    expect([buttons(moved)[0]!.disabled, buttons(moved)[0]!.title]).toEqual([true, 'It is working. Restart it when it is idle.'])
  })

  test('the folders changed: it applies on a restart, which waits while it works', () => {
    let restarted = 0
    const at = render(h(FoldersRow, { Button, working: false, onRestart: () => restarted++ }))
    expect(at.querySelector('[data-folders] span')!.textContent).toBe('The folders sessions may work in changed. That applies when the session restarts.')
    expect(buttons(at)[0]!.title).toBe('Ends this session and resumes it with the folders set now')
    click(buttons(at)[0]!)
    expect(restarted).toBe(1)
    act(() => root?.unmount())
    expect(buttons(render(h(FoldersRow, { Button, working: true, onRestart: () => {} })))[0]!.disabled).toBe(true)
  })

  test('the session ended: why, and Resume', () => {
    const pressed: string[] = []
    const at = render(h(EndedRow, { Button, why: 'the session ended (0)', onResume: () => pressed.push('resume'), onNew: () => pressed.push('new') }))
    expect(at.querySelector('[data-ended] span')!.textContent).toBe('the session ended (0)')
    expect(buttons(at).map((one) => one.textContent)).toEqual(['Resume'])
    click(buttons(at)[0]!)
    expect(pressed).toEqual(['resume'])
  })

  test('the session ended where it cannot be resumed: a new conversation instead', () => {
    const pressed: string[] = []
    const at = render(h(EndedRow, { Button, why: 'Its conversation is not on this computer.', fresh: true, onResume: () => pressed.push('resume'), onNew: () => pressed.push('new') }))
    const [only] = buttons(at)
    expect([buttons(at).length, only!.textContent, only!.hasAttribute('data-start-new')]).toEqual([1, 'Start a new conversation', true])
    click(only!)
    expect(pressed).toEqual(['new'])
  })

  test('the install failed: why, its log, and Try again', () => {
    const pressed: string[] = []
    const at = render(h(InstallFailedRow, { Button, failed: 'Example could not be installed: npm exited with 1.', log: false, onLog: () => pressed.push('log'), onTryAgain: () => pressed.push('again') }))
    expect(at.querySelector('[data-install-why]')!.textContent).toBe('Example could not be installed: npm exited with 1.')
    expect(buttons(at).map((one) => one.textContent)).toEqual(['See the log', 'Try again'])
    buttons(at).forEach(click)
    expect(pressed).toEqual(['log', 'again'])
    act(() => root?.unmount())
    expect(buttons(render(h(InstallFailedRow, { Button, failed: 'x', log: true, onLog: () => {}, onTryAgain: () => {} })))[0]!.textContent).toBe('Hide the log')
  })
})

describe('above, and where the terminal would be', () => {
  test('a disconnect: the sentence and Dismiss', () => {
    let dismissed = 0
    const at = render(h(DisconnectedRow, { Button, said: 'Disconnected “a” from this kehikko.', onDismiss: () => dismissed++ }))
    expect(at.querySelector('[data-disconnected] span')!.textContent).toBe('Disconnected “a” from this kehikko.')
    click(at.querySelector('[data-dismiss-disconnected]')!)
    expect(dismissed).toBe(1)
  })

  const program = { name: 'Example', found: null, lacks: null, looked: ['/usr/bin', '/opt/bin'], where: 'PATH, /opt/bin', install: { line: 'npm i -g example' } }

  test('not installed: where it was looked for, and Install, which says what it runs', () => {
    let installs = 0
    const at = render(h(InstallAsk, { Button, Cover, name: 'Example', program, onInstall: () => installs++ }))
    const ask = at.querySelector('[data-install="install"]')!
    expect(ask.querySelector('[data-cover="empty"]')!.textContent).toBe('Example is not installed — looked in PATH, /opt/bin.')
    expect((ask.querySelector('[title]') as HTMLElement).title).toBe('/usr/bin\n/opt/bin')
    const [install] = buttons(ask)
    expect([install!.textContent, install!.title]).toEqual(['Install', 'Runs, in a terminal here: npm i -g example'])
    click(install!)
    expect(installs).toBe(1)
  })

  test('too old: what it lacks, and Update', () => {
    const at = render(h(InstallAsk, { Button, Cover, name: 'Example', program: { ...program, found: 'example 1.0', foundAt: '/usr/bin/example', lacks: 'hooks' }, onInstall: () => {} }))
    const ask = at.querySelector('[data-install="update"]')!
    expect(ask.querySelector('[data-cover]')!.textContent).toBe('Example at /usr/bin/example is too old for this: it has no hooks.')
    expect(buttons(ask)[0]!.textContent).toBe('Update')
  })

  test('after Leave it: where it is, and a copy here or a new conversation', () => {
    const pressed: string[] = []
    const at = render(h(LeftAloneLine, { said: '“a” is open in a terminal or an editor. Nothing was started here.', copy: { word: 'Open a copy', means: 'Opens it again here.', fresh: 'Start a new conversation' }, onCopy: () => pressed.push('copy'), onNew: () => pressed.push('new') }))
    const line = at.querySelector('[data-left-alone]')!
    expect(line.querySelector('span')!.textContent).toBe('“a” is open in a terminal or an editor. Nothing was started here.')
    const copy = line.querySelector('[data-left-action="copy"]') as HTMLButtonElement
    expect([copy.textContent, copy.title]).toEqual(['Open a copy', 'Opens it again here.'])
    click(copy)
    click(line.querySelector('[data-left-action="new"]')!)
    expect(pressed).toEqual(['copy', 'new'])
  })
})
