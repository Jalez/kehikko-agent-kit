import { expect, test } from 'bun:test'
import { conversationActions } from '../src/page/conversation-actions.ts'
import { conversationScope, viewHeader } from '../src/page/conversations.ts'
import { detachmentFor } from '../src/page/others-here.ts'
import { placeKeys } from '../src/page/place.ts'
import { sessionClient } from '../src/page/session-client.ts'
import { needsAttachmentChoice } from '../src/page/sessions-core.ts'
import { openStep } from '../src/page/open-step.ts'
import { recordModel } from '../src/record/model.ts'
import { sessionRecords } from '../src/record/sessions.ts'
import { sessionDoors } from '../src/serve/session-doors.ts'

for (const module of ['kehikot.codex', 'kehikot.claude', 'kehikot.opencode', 'kehikot.vibe', 'kehikot.antigravity']) for (const target of ['active', 'inactive']) {
  test(module + ' confirmed menu removal of ' + target, async () => {
    const { placeKey, readPlaceKey } = placeKeys(module)
    const key = placeKey({ epic: null, parts: [], kehikko: null })
    const at = { projectPath: '/synthetic', key }
    const rows = ['active', 'inactive'].map(id => ({ id, label: 'Same project', running: id === 'active', lastActive: null }))
    const value = recordModel(module, { kinds: ['ended'] }).tidy({
      places: { [key]: { sessions: rows.map(r => r.id), current: 'active', own: 'active' } },
      sessions: { active: { home: key, label: 'active' }, inactive: { home: key, label: 'inactive' } },
    })
    const record = sessionRecords(module, {
      readPlaces: () => ({ ok: true, value }),
      change(_, edit) {
        try { edit(value); return { ok: true, value } }
        catch (error) { return { ok: false, error: String(error) } }
      },
    }, { durableViews: true, retireIds: true, disconnectByListing: module === 'kehikot.codex', explicitHomeOnly: module === 'kehikot.claude' })
    let busy = true
    let recorded = 0
    let refreshed = 0
    let shown: string | null = 'active'
    const api = sessionClient()
    const refresh = () => { refreshed++ }
    const actions = conversationActions({ at, rows, api, refresh,
      detach: detachmentFor(at, api.detach, id => {
        if (shown === id) shown = null
        refresh()
      }),
    }, { current: false }, await conversationScope(at.projectPath, key) + '-nonce')
    const menu = viewHeader({ rows, own: 'active', viewing: 'active', now: 0, optionAction: actions.option })[0]
    if (menu?.kind !== 'switch') throw Error('missing menu')
    const option = menu.options.find(row => row.id === target)!
    expect(option.remove?.confirm).toContain('history will be kept')
    const press = { item: menu.id, value: option.id, token: option.token, optionAction: 'delete', place: 'header' } as const
    const original = globalThis.fetch
    const host = process.env.KEHIKOT_HOST
    process.env.KEHIKOT_HOST = 'http://127.0.0.1:12345'
    const passes = new Set<string>()
    globalThis.fetch = (async (url, init) => {
      if (String(url).startsWith(process.env.KEHIKOT_HOST + '/host/press-pass?')) {
        const pass = new URL(String(url)).searchParams.get('pass')!
        return Response.json({ ...press, person: passes.delete(pass), module })
      }
      if (!String(url).endsWith('/api/detach')) throw Error('unexpected URL')
      const result = await sessionDoors(init!.method!, '/api/detach', new URLSearchParams(), JSON.parse(String(init!.body)), {
        ID: module, isId: id => rows.some(r => r.id === id), readPlaceKey, refreshOnDetach: true,
        projectRoot: () => ({ ok: false }), assign: record.assign, detach: record.detach,
        theRuns: () => ({ find: () => busy ? { state: 'working' } : null, recorded: () => { recorded++ },
          end: () => false, restartIn: () => true, show: () => false, doorsChanged: async () => null }),
      })
      return Response.json(result!.body, { status: result!.status })
    }) as typeof fetch
    const confirm = () => {
      const pass = crypto.randomUUID()
      passes.add(pass)
      return actions.press({ ...press, pass })
    }
    try {
      expect(await confirm()).toContain('Wait for this conversation')
      expect([shown, recorded, refreshed]).toEqual(['active', 0, 1])
      busy = false
      expect(await confirm()).toBe(true)
      expect(shown as string | null).toBe(target === 'active' ? null : 'active')
      expect([recorded, refreshed]).toEqual([1, 2])
      expect(record.sessionsAt(value, key)).toEqual([target === 'active' ? 'inactive' : 'active'])
      expect(value.sessions[target]?.label).toBe(target)
      expect(await confirm()).toContain('Refresh')
      expect(recorded).toBe(1)
      // A late terminal report cannot put the removed conversation back.
      record.attach(at.projectPath, { epic: null, parts: [], kehikko: null }, target)
      const other = target === 'active' ? 'inactive' : 'active'
      expect(record.sessionsAt(value, key)).toEqual([other])
      const detach = detachmentFor(at, api.detach, refresh)
      await expect(detach(target)).rejects.toThrow()
      expect([recorded, refreshed]).toEqual([1, 2])
      // A missing local transcript still has a recorded attachment.
      const missing = { attached: [other], sessions: [{ id: other, missing: true, lastActive: null }] }
      expect(needsAttachmentChoice(missing)).toBe(true)
      expect(record.sessionsAt(value, key)).toEqual(missing.attached)
      await detach(other)
      expect([recorded, refreshed]).toEqual([2, 3])
      expect(record.sessionsAt(value, key)).toEqual([])
      expect(value.sessions[other]?.detached).toBeTruthy()
    } finally {
      globalThis.fetch = original
      if (host === undefined) delete process.env.KEHIKOT_HOST
      else process.env.KEHIKOT_HOST = host
    }
  })
}

test('recovery distinguishes missing transcripts and conflicts from a usable owner', () => {
  const sessions = [{ id: 'a', lastActive: null }, { id: 'b', missing: true, lastActive: null }]
  for (const attached of [['a', 'b'], ['b'], ['absent'], ['a']]) {
    const listing = { sessions, attached, program: { found: true, lacks: false } }
    const blocked = attached.length > 1 || attached[0] !== 'a'
    expect(needsAttachmentChoice(listing)).toBe(blocked)
    expect(openStep(listing, 'a').do).toBe(blocked ? 'unavailable' : 'open')
  }
})
