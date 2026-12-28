import { expect, test } from 'bun:test'
import { branchAt, saidName } from '../src/record/branch-name.ts'
import { folderFlags, workspaceRules } from '../src/record/workspace.ts'
import { settingsReader, spaceRunField } from '../src/serve/settings-reader.ts'
import { AGENT_DEFAULTS, agentSettingFields } from '../src/serve/settings.ts'
import { placeSpace } from '../src/serve/space-words.ts'

test('legacy names and host paths, including empty paths', () => {
  const old = { epic: 'auth', parts: ['login'], partNames: ['Login'], space: [] }
  expect(placeSpace(old)).toContain('Login')
  expect(placeSpace({ ...old, space: [{ id: 'new', name: 'New' }] })).toContain('New')
  expect(placeSpace({ epic: null, parts: [] })).toBe('no space')
})

test('account directories keep their order and follow changes to the environment', () => {
  const env = { XDG_STATE_HOME: '/other/state', OWN: '/other/private' }
  const rules = workspaceRules(() => '/home/member', env, [{ xdg: 'first' }, '.cache/second'], ['OWN'], ['first'])
  const check = (path: string) => rules.folderIssue(path, { exists: false })
  expect(check('/home/member/.cache')).toContain('.cache/first')
  expect(check('/other/state/first')).toContain('accounts')
  expect(check('/other/state/second')).toBeNull()
  env.OWN = '/new/private'
  expect(check('/new/private')).toContain('accounts')
  expect(folderFlags(['a b', 'c'])).toEqual(['--add-dir', 'a b', '--add-dir', 'c'])
})

test('settings use separate folder validation and reading callbacks', () => {
  const fields = agentSettingFields({ resume: 'Resume', model: 'Model', folders: 'Folders' })
  const reader = settingsReader(fields, AGENT_DEFAULTS, () => 'blocked', () => ['/away'])
  expect(reader.settingIssue('folders', ['/away'])).toBe('blocked')
  expect(reader.settingsOf({ model: 4 })).toEqual({ ...AGENT_DEFAULTS, folders: ['/away'] })
})

test('no repository falls back to the tail of the id', () => {
  expect(branchAt('/missing/repository')).toBe('')
  expect(saidName({ label: '', projectPath: '', id: '123456789abcdef' })).toContain('def')
})

test('space permissions stay person-only and keep the supplied default', () => {
  const options = { description: 'Permission', choices: [{ value: 'ask', label: 'Ask' }], default: 'ask' }
  expect(spaceRunField(options)).toEqual({
    ...options, key: 'spaceRunMode', type: 'choice', label: 'Permission mode for runs that spaces start', personOnly: true,
  })
})
