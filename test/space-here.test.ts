import { expect, test } from 'bun:test'
import { answerHere, type HerePort, type HereRecord } from '../src/serve/here.ts'
import { hereWords } from '../src/page/conversations.ts'
import { spaceHereCommand, spaceHereEmpty } from '../src/page/space-here.ts'

type Place = { key: string; kehikko: { key: string }; label: string }
type RecordEntry = Place & { sessions: string[] }
const root = { key: 'root', kehikko: { key: '11111111' }, label: 'no space' }
const nested = { key: 'nested', kehikko: { key: '22222222' }, label: 'space One › Two › Three' }

function fixture(places: Place[]) {
  const calls: string[] = []
  const port: HerePort<Place, RecordEntry, HereRecord<RecordEntry>> = {
    words: { command: '$kehikot-here', aConversation: 'a conversation', aContainer: 'a container', notFound: 'No conversation' },
    isId: () => true,
    where: async () => ({ folder: '/fixture' }),
    projectRoot: (folder) => ({ ok: true, value: folder }),
    hostHas: async () => true,
    readPlaces: () => ({ ok: true, value: { places: {}, sessions: {} } }),
    showingIn: () => places.map((place) => ({ place })),
    placeOf: (place) => place,
    placeKey: ({ key }) => key,
    placeSpace: ({ label }) => label,
    homeOf: () => null,
    ownOf: () => null,
    isDetached: () => false,
    assign: (_project, place, _id, options) => {
      calls.push(`assign ${place.key} ${place.kehikko.key} ${options.own}`)
      return { ok: true, value: null }
    },
    disconnect: () => {
      calls.push('disconnect')
      return { ok: true, value: null }
    },
    told: () => {},
    issueKey: async () => null,
  }
  return { calls, port }
}

test('layouts of the same space resolve to one destination, and either key can select it', async () => {
  const { calls, port } = fixture([root, { ...root, kehikko: { key: '33333333' } }])
  expect(await answerHere('id', '', port)).toContain('Assigned to Root')
  expect(await answerHere('id', 'own kehikko: 33333333', port)).toContain('space’s own')
  expect(calls).toEqual(['assign root 11111111 false', 'assign root 33333333 true'])
})

test('different spaces on the same layout require an unambiguous view', async () => {
  const { calls, port } = fixture([root, { ...nested, kehikko: root.kehikko }])
  expect(await answerHere('id', '', port)).toContain('2 spaces')
  expect(await answerHere('id', 'kehikko: 11111111', port)).toContain('space One › Two › Three')
  expect(await answerHere('id', 'own off', port)).toContain('$space-here takes')
  expect(calls).toEqual([])
})

test('space connection UI uses the program prefix and canonical command', () => {
  expect(spaceHereCommand('/')).toBe('/space-here')
  const words = hereWords('Example', '$')
  expect(words.HERE_COMMAND).toBe('$space-here')
  expect(words.NONE_CONNECTED).toBe(spaceHereEmpty('Example', '$'))
  expect(words.NONE_CONNECTED).toBe(
    'No conversation is connected to this space. Type $space-here in the Example conversation you want here.',
  )
})

test('off disconnects without an on-screen space, and the host still gates assignment', async () => {
  const { calls, port } = fixture([])
  port.homeOf = () => 'root'
  port.readPlaces = () => ({
    ok: true, value: { places: { root: { ...root, sessions: ['id'] } }, sessions: {} },
  })
  expect(await answerHere('id', 'off', port)).toContain('Disconnected from Root')
  expect(calls).toEqual(['disconnect'])
  port.hostHas = async () => false
  expect(await answerHere('id', 'own kehikko: 11111111', port)).toContain('nothing was assigned')
  expect(calls).toEqual(['disconnect'])
})
