import { describe, expect, test } from 'bun:test'
import { act } from 'react'

import { SessionsPage } from '../src/page/sessions-page.ts'
import { ORPHANED, INSTALLED, click, draw, live, mounted, naming, on, program, server, settle, shown, typed, unmount, view } from './page-fixture.ts'

/*
 * The Sessions page drawn: the views, the cover, the rows along the bottom, the installer, the question and the
 * tile, with a stand-in program and terminal (`page-fixture`).
 */

describe('the page drawn', () => {
  test('a place with a conversation opens it; with none, a new one, and the bar says nothing is connected', async () => {
    await draw(SessionsPage, { api: server([{ id: 'a', label: 'the first' }]).api })
    expect(shown()).toEqual(['whole:a'])
    unmount()
    await draw(SessionsPage, { api: server().api })
    expect(shown()).toEqual(['whole:new'])
    expect(on().querySelector('[data-no-conversation]')?.textContent).toContain('A new Example conversation.')
  })

  test('no place: the cover, and no session', async () => {
    const s = server()
    await draw(SessionsPage, { api: s.api, at: null, cover: 'no-project' })
    expect(on().querySelector('[data-cover="no-project"]')?.getAttribute('data-name')).toBe('Example')
    expect(mounted).toHaveLength(0)
    expect(s.asked).toEqual([])
  })

  test('a refused list: the cover says why, and Try again asks again', async () => {
    const s = server()
    let refuse = true
    const place0 = s.api.place
    s.api.place = async (...args) => (refuse ? Promise.reject(new Error('The host refused.')) : place0(...args))
    await draw(SessionsPage, { api: s.api })
    expect(on().querySelector('[data-cover="refused"]')?.textContent).toContain('The host refused.')
    refuse = false
    click(on().querySelector('[data-cover="refused"]'))
    await settle()
    await settle()
    expect(shown()).toEqual(['whole:new'])
  })

  test('the context line under a live session, with Compact and Clear waiting until its prompt is known', async () => {
    await draw(SessionsPage, { api: server([{ id: 'a', label: 'a', context: { tokens: 1000, window: 2000, percent: 50, compactAt: 1800, soon: false } }]).api })
    expect(on().querySelector('[data-context-line]')).toBeNull()
    live('whole:a')
    expect(on().querySelector('[data-context-line]')).toMatchObject({ dataset: { contextLine: '1000', ready: 'It is not known yet whether Example is waiting at its prompt.' } })
  })
})

describe('the rows along the bottom, where the host draws no footer', () => {
  test('the kehikko’s modules changed: said with Restart, which restarts it for its doors', async () => {
    const s = server([{ id: 'a', label: 'a' }])
    s.api.doors = async () => ({ added: ['Paper'], removed: [] })
    await draw(SessionsPage, { api: s.api, containers: 'paper' })
    expect(on().querySelector('[data-doors] span')?.textContent).toBe('Restart to load Paper’s tools.')
    click(on().querySelector('[data-doors] button'))
    await settle()
    expect(s.asked).toContain('restart a doors')
    expect(on().querySelector('[data-doors]')).toBeNull()
  })

  test('the folder renamed: said, restarted on a press, and dismissed', async () => {
    const s = server([{ id: 'a', label: 'a' }])
    await draw(SessionsPage, { api: s.api })
    act(() => view('whole:a').say({ moved: '/new' }))
    expect(on().querySelector('[data-moved] span')?.textContent).toContain('Example still uses the old path')
    click(on().querySelector('[data-moved] button'))
    await settle()
    expect(s.asked).toContain('restart a')
    click(on().querySelectorAll('[data-moved] button')[1]!)
    expect(on().querySelector('[data-moved]')).toBeNull()
  })

  test('the session ended: Resume opens it again; one that cannot be resumed offers a new conversation', async () => {
    await draw(SessionsPage, { api: server([{ id: 'a', label: 'a' }]).api })
    act(() => view('whole:a').tell({ at: 'closed', code: 0, why: 'the session ended (0)' }))
    expect(on().querySelector('[data-ended] span')?.textContent).toBe('the session ended (0)')
    click(on().querySelector('[data-ended] button'))
    await settle()
    expect(mounted.filter((one) => naming(one.target) === 'whole:a')).toHaveLength(1)
    act(() => view('whole:a').tell({ at: 'closed', code: ORPHANED, why: 'Its conversation is not on this computer.' }))
    click(on().querySelector('[data-start-new]'))
    await settle()
    expect(shown()).toEqual(['whole:new'])
  })
})

describe('the program not installed', () => {
  test('asked for, installed in a terminal of its own, then the place opens', async () => {
    const s = server([], { program: program(null) })
    await draw(SessionsPage, { api: s.api })
    expect(on().querySelector('[data-install="install"] [data-cover="empty"]')?.textContent).toBe('Example is not installed — looked in PATH.')
    click(on().querySelector('[data-install] button'))
    expect(shown()).toEqual(['install'])
    s.list.program = program()
    act(() => view('install').tell({ at: 'closed', code: INSTALLED, why: '' }))
    await settle()
    await settle()
    expect(shown()).toEqual(['whole:new'])
  })

  test('a failed install says why, shows its log on a press, and is tried again', async () => {
    await draw(SessionsPage, { api: server([], { program: program(null) }).api })
    click(on().querySelector('[data-install] button'))
    act(() => view('install').tell({ at: 'closed', code: 1, why: 'npm exited with 1.' }))
    expect(on().querySelector('[data-install-why]')?.textContent).toBe('npm exited with 1.')
    expect(on().querySelector('[data-installing]')!.hasAttribute('hidden')).toBe(true)
    click(on().querySelector('[data-install-failed] button'))
    expect(on().querySelector('[data-installing]')!.hasAttribute('hidden')).toBe(false)
    click(on().querySelectorAll('[data-install-failed] button')[1]!)
    await settle()
    expect(on().querySelector('[data-install="install"]')).not.toBeNull()
  })
})

describe('a conversation another process has open', () => {
  test('asked, not opened; Leave it says where it is, and a new conversation is a press away', async () => {
    await draw(SessionsPage, { api: server([{ id: 'a', label: 'the first' }]).api })
    act(() => view('whole:a').say({ elsewhere: { kind: 'interactive', pid: 80229, startedAt: 1 } }))
    act(() => view('whole:a').tell({ at: 'closed', code: 4409, why: 'open elsewhere' }))
    await settle()
    expect(on().textContent).toContain('“the first” is already open in another Example process.')
    click(Array.from(on().querySelectorAll('button')).find((one) => one.textContent?.includes('Leave it')) ?? null)
    await settle()
    expect(on().querySelector('[data-left-alone] span')?.textContent).toBe('“the first” is open in another Example process. Nothing was started here.')
  })
})

describe('the tile, in a small box', () => {
  test('drawn over the session, which stays mounted; an answer and Compact go to the session on screen', async () => {
    await draw(SessionsPage, { api: server([{ id: 'a', label: 'the first' }]).api, tileSize: { width: 120, height: 80 } })
    live('whole:a')
    expect(on().querySelector('[data-tile="a"] [data-agent-tile]')?.getAttribute('data-agent-tile')).toBe('the first')
    expect(mounted.map((one) => naming(one.target))).toEqual(['whole:a'])
    click(on().querySelector('[data-answer]'))
    expect(typed).toEqual(['answer yes'])
  })
})
