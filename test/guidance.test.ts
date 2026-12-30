import { expect, test } from 'bun:test'
import { contextSchema, NOTES_VERSION, stopBlockReason, TURN_REMINDER } from 'kehikot-module-protocol'
import { conversationNotes } from '../src/record/context-place.ts'

const SELF = { module: 'test.agent', name: 'Test', door: 'test-door' }

test('a session on the old guidance receives one update across prompts', () => {
  const input = {
    projectPath: '/work', session: 'abc', token: 'token', SELF,
    needs: { doorsOf: () => null }, place: { epic: null, parts: [], kehikko: { key: 'main' } },
    key: null, kehikko: 'main', answer: null, hostDoor: null,
    readSettings: () => ({ actOnMessages: false }), held: () => null,
    event: 'UserPromptSubmit',
  }
  const first = conversationNotes({ ...input, event: 'SessionStart', told: null })
  const updated = conversationNotes({ ...input, told: { ...first.told, version: 23 } })
  expect(updated.text).toContain('needs-decision')
  expect(updated.told.version).toBe(NOTES_VERSION)
  expect(conversationNotes({ ...input, told: updated.told }).text).toBeNull()
})

test('the idle reminder and Stop hook share one short prompt', () => {
  expect(stopBlockReason(SELF)).toBe(TURN_REMINDER)
  expect(TURN_REMINDER.length).toBeLessThan(130)
  for (const word of ['tell_finished', 'done', 'needs-decision', 'wake']) expect(TURN_REMINDER).toContain(word)
})

test('the module context preserves a tertiary assignment', () => {
  expect(contextSchema.shape.agentRole.parse('tertiary')).toBe('tertiary')
})
