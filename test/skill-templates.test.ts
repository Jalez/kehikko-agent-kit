import { expect, test } from 'bun:test'
import { skillPath } from 'kehikot-module-protocol'
import { convertSkill, hereSkill, loopbackOrigin, skillTemplates, spaceHereSkill } from '../src/serve/skill-templates.ts'

test('templates use the current origin and fill only configured slots', () => {
  let origin = 'http://127.0.0.1:1234'
  const options = {
    sha256: (text: string) => {
      expect(text).toContain('{{version}}')
      return '1234567890abcdef'
    },
    port: 1234,
    onOrigin: (value: string) => { origin = value },
    offered: [{ name: 'sample', summary: 'Example' }],
    read: (name: string) => {
      expect(name).toBe('sample')
      return '{{origin}} {{launchKey}} {{version}}'
    },
  }
  const here = hereSkill(1234, 'Assign', { ...options, read: name => name })
  expect(here.skillTemplate('kehikot-here')).toBe('kehikot-here')
  expect(here.skillTemplate('sample')).toBeNull()
  const plain = skillTemplates(options)
  const keyed = skillTemplates({ ...options, launchKey: () => '/key' })
  expect(plain.skillText('../other')).toBeNull()
  expect(plain.skillText('sample')).toBe(origin + ' {{launchKey}} 1234567890ab')
  const before = keyed.skillText('sample')
  keyed.serveFrom('http://127.0.0.1:2345')
  expect(keyed.skillText('sample')).not.toBe(before)
  expect(keyed.skillText('sample')).toBe(origin + ' /key ' + keyed.skillDeclarations()[0]!.version)
  expect(() => loopbackOrigin('http://example.org')).toThrow()
})

test('quoted descriptions, person-only invocation and loaded commands', () => {
  const skill = convertSkill('---\r\ndescription: "hello"\r\n---\r\n!`echo ${CLAUDE_SESSION_ID}`', 'sample', {
    source: 'Original', sessionSlot: '${CLAUDE_SESSION_ID}',
    provider: 'Example', session: '$ID', command: 'Run first', personOnly: true, disableInFront: true,
  })
  expect(skill.text).toContain('where Original would have put its output')
  expect(skill.description).toBe('hello')
  expect(skill.implicit).toBe(false)
  expect(skill.text).toContain('disable-model-invocation: true')
  expect(skill.text).toContain('Run first\n\n```sh\necho $ID\n```')
})

test('both Space here names render the same provider transport and controls', () => {
  const request = 'POST {{origin}}/api/here with {{launchKey}} and $ARGUMENTS'
  const controls = 'disable-model-invocation: true\nallowed-tools: Bash(curl:*)'
  for (const prefix of ['/', '$'] as const) {
    const here = spaceHereSkill(1234, prefix, {
      onOrigin: () => {},
      sha256: (text) => new Bun.CryptoHasher('sha256').update(text).digest('hex'),
      launchKey: () => '/test-key',
      read: (name) => {
        expect(name).toBe('kehikot-here')
        return `---\nname: kehikot-here\ndescription: Old wording\n${controls}\n---\n\nType \`${prefix}kehikot-here\`.\n${request}\nVersion {{version}}\n`
      },
    })
    expect(here.skillDeclarations().map(({ name }) => name)).toEqual(['space-here', 'kehikot-here'])
    for (const { name, version } of here.skillDeclarations()) {
      const text = here.skillAt(skillPath(name))?.text
      expect(text).toContain(`name: ${name}\n`)
      expect(text).toContain(`Type \`${prefix}${name}\``)
      expect(text).toContain(controls)
      expect(text).toContain('POST http://127.0.0.1:1234/api/here with /test-key and $ARGUMENTS')
      expect(text).toContain(`Version ${version}`)
    }
    expect(here.skillText('another-command')).toBeNull()
  }
})
