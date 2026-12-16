import { describe, expect, test } from 'bun:test'
import { act } from 'react'

import { FOOT } from '../src/page/footer.ts'
import { createElement as h } from 'react'

import type { SessionsPageProps } from '../src/page/sessions-page-parts.ts'
import { useSessionsPage } from '../src/page/sessions-page-state.ts'
import { click, draw, host, live, on, server, settle, typed, view, type Types } from './page-fixture.ts'

/*
 * The Sessions page's state and what it declares: the header and the footer, and what a press on each does.
 * Drawn here as its views alone, each the stand-in terminal (`page-fixture`); `sessions-page.test` draws the rest.
 */
function Views(props: SessionsPageProps<Types, { id: string }>) {
  const page = useSessionsPage(props)
  const { TerminalView } = props.parts.components
  return h(
    'div',
    null,
    page.views.map((one) =>
      h(TerminalView, {
        key: one.n,
        theme: 'dark',
        target: { what: 'session', projectPath: one.at.projectPath, place: { epic: null, parts: [...one.at.parts], kehikko: null, kehikkoName: one.at.kehikkoName }, session: one.session },
        shown: one.n === page.view?.n,
        onStanding: (next) => page.stood(one, next),
        onSaid: (heard) => page.said(one, heard),
        ...(one.n === page.view?.n ? { commands: page.commands, typer: page.typer } : {}),
      }),
    ),
    page.farewellHere && page.farewell ? h('div', { 'data-disconnected': true }, h('span', null, props.parts.words.disconnected(page.farewell.title)), h('button', { 'data-dismiss-disconnected': true, onClick: () => page.setFarewell(null) })) : null,
    page.toldOpen?.told ? h('pre', null, page.toldOpen.told.start.text) : null,
  )
}

describe('the header', () => {
  test('declares the View menu and the project’s switch, once it is read; the switch is set on a press', async () => {
    const s = server([{ id: 'a', label: 'a' }])
    const page = host()
    await draw(Views, { api: s.api, hosted: page.hosted })
    expect(page.lastHeader()).toEqual([{ kind: 'switch', id: 'view', value: 'a', options: ['a'] }, { kind: 'toggle', id: 'resume', checked: true }])
    expect(page.press('resume', false)).toBe(true)
    await settle()
    expect(s.asked).toContain('set {"resumeCutOff":false}')
    expect(page.lastHeader()[1]).toEqual({ kind: 'toggle', id: 'resume', checked: false })
    expect(page.press('resume', 'off')).toBe('Say whether conversations cut off by a restart are resumed.')
  })

  test('Disconnect takes it off the record, says so above with Dismiss, and the place opens what it opens now', async () => {
    const s = server([{ id: 'a', label: 'the first' }])
    const page = host()
    await draw(Views, { api: s.api, hosted: page.hosted })
    expect(page.press('view', 'disconnect')).toBe(true)
    await settle()
    await settle()
    expect(s.asked).toContain('detach a')
    expect(on().querySelector('[data-disconnected] span')?.textContent).toBe('Disconnected “the first” from this kehikko.')
    click(on().querySelector('[data-dismiss-disconnected]'))
    expect(on().querySelector('[data-disconnected]')).toBeNull()
  })

  test('What it was told: the panel over the terminal, closed again', async () => {
    const page = host()
    await draw(Views, { api: server([{ id: 'a', label: 'a' }]).api, hosted: page.hosted })
    expect(page.press('told')).toBe(true)
    await settle()
    expect(on().textContent).toContain('You are in space Auth.')
  })

  test('Make it this place’s own asks the server, and reads the list again', async () => {
    const s = server([{ id: 'a', label: 'a' }])
    const page = host()
    await draw(Views, { api: s.api, hosted: page.hosted })
    const reads = s.asked.filter((one) => one === 'place').length
    expect(page.press('make-own')).toBe(true)
    await settle()
    expect(s.asked).toContain('assign a own')
    expect(s.asked.filter((one) => one === 'place').length).toBe(reads + 1)
  })
})

describe('the footer, where the host draws it', () => {
  test('is declared instead of the rows, and Compact is typed into the session on screen', async () => {
    const page = host(true)
    await draw(Views, { api: server([{ id: 'a', label: 'a', context: { tokens: 1000, window: 2000, percent: 50, compactAt: 1800, soon: false } }]).api, hosted: page.hosted })
    live('whole:a')
    act(() => view('whole:a').say({ meter: { session: 'a', context: { tokens: 1000, window: 2000, percent: 50, compactAt: 1800, soon: false }, ready: null } }))
    expect(on().querySelector('[data-context-line]')).toBeNull()
    expect(page.lastFooter().map((one) => one.id)).toEqual(['session', 'context', FOOT.COMPACT, FOOT.CLEAR])
    expect(page.press(FOOT.COMPACT, undefined, 'footer')).toBe(true)
    expect(typed).toEqual(['compact'])
    expect(page.lastFooter()[0]).toMatchObject({ id: 'said', text: 'Compact sent: Example CLI is compacting the conversation.' })
  })

  test('nothing connected: the sentence and Copy, and no bar on the page', async () => {
    const page = host(true)
    await draw(Views, { api: server().api, hosted: page.hosted })
    expect(on().querySelector('[data-no-conversation]')).toBeNull()
    expect(page.lastFooter().map((one) => one.id)).toEqual(['session', 'unconnected', FOOT.COPY_HERE])
  })

  test('the kehikko’s modules changed: declared with Restart, which restarts it for its doors and takes the line away', async () => {
    const page = host(true)
    const s = server([{ id: 'a', label: 'a' }])
    s.api.doors = async () => ({ added: [], removed: [], moved: ['paper'] })
    await draw(Views, { api: s.api, hosted: page.hosted, containers: 'paper' })
    expect(page.lastFooter().find((one) => one.id === 'doors')).toMatchObject({ text: 'paper is at an old address in this session. Restart it to reconnect.' })
    expect(page.press(FOOT.RESTART_DOORS, undefined, 'footer')).toBe(true)
    await settle()
    expect(s.asked).toContain('restart a doors')
    expect(page.lastFooter().find((one) => one.id === 'doors')).toBeUndefined()
    expect(page.press(FOOT.RESTART_DOORS, undefined, 'footer')).toBe('The kehikko’s modules are the session’s already.')
  })

  test('a session that ended: Resume; one that cannot be resumed: a new conversation, opened on the press', async () => {
    const page = host(true)
    await draw(Views, { api: server([{ id: 'a', label: 'a' }]).api, hosted: page.hosted })
    act(() => view('whole:a').tell({ at: 'closed', code: 0, why: 'the session ended (0)' }))
    expect(page.lastFooter().map((one) => one.id)).toEqual(['session', 'ended', FOOT.RESUME])
    act(() => view('whole:a').tell({ at: 'closed', code: 4410, why: 'Its conversation is not on this computer.' }))
    expect(page.lastFooter().map((one) => one.id)).toEqual(['session', 'ended', FOOT.START_NEW])
    expect(page.press(FOOT.START_NEW, undefined, 'footer')).toBe(true)
    await settle()
    expect(on().querySelector('[data-shown="yes"]')?.getAttribute('data-terminal')).toBe('whole:new')
  })
})
