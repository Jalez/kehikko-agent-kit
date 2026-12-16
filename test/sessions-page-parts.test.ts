import { describe, expect, test } from 'bun:test'
import { createElement as h, type ReactNode } from 'react'

import type { Drawn, PageApi, SessionsPageParts } from '../src/page/sessions-page-parts.ts'
import type { RowButtonProps } from '../src/page/sessions-rows.ts'
import type { PageButtonProps } from '../src/page/told.ts'
import { INSTALLED, ORPHANED, parts, server, type Types } from './page-fixture.ts'

/*
 * What a module hands its Sessions page, filled in for a stand-in program (`page-fixture`, which the page's own
 * tests draw with). Most of it is types: what is checked here is that a module's own pieces fit them as they are.
 */

describe('what a module hands its page', () => {
  test('a module button that knows only the panel’s variant still fits a row’s, the way React reads a component', () => {
    const Narrow = ({ variant, children, onClick }: PageButtonProps) => h('button', { 'data-variant': variant, onClick }, children as ReactNode)
    const slot: Drawn<RowButtonProps> = Narrow
    const withMore: SessionsPageParts<Types, { id: string }> = { ...parts, components: { ...parts.components, Button: slot } }
    expect(withMore.components.Button === (Narrow as unknown)).toBe(true)
  })

  test('its close codes are its own, apart from the ones the core reads', () => {
    const core = Object.values(parts.codes)
    expect(core).not.toContain(INSTALLED)
    expect(core).not.toContain(ORPHANED)
  })

  test('a server whose project has two switches answers them together, and sets one at a time', async () => {
    const { api, asked } = server()
    const full: Required<PageApi<Types>> = api as Required<PageApi<Types>>
    expect(await full.settings('/p')).toEqual({ resumeCutOff: true })
    expect(await full.setSetting('/p', { resumeCutOff: false })).toEqual({ resumeCutOff: false })
    expect(asked).toEqual(['set {"resumeCutOff":false}'])
  })

  test('each switch names its key in the project’s settings, and declares nothing until it is known', () => {
    const [resume] = parts.header.toggles
    expect(resume).toMatchObject({ id: 'resume', key: 'resumeCutOff' })
    expect(resume!.items(null)).toEqual([])
    expect(resume!.items(true)).toEqual([{ kind: 'toggle', id: 'resume', checked: true }])
  })
})
