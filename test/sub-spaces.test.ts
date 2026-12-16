import { describe, expect, test } from 'bun:test'
import { treeLine, type SpaceNode } from 'kehikot-module-protocol'

import { OWN_WORK, STRUCTURE_SKILL, SUB_SPACES_MOST, subSpacesNote } from '../src/serve/sub-spaces.ts'

const node = (id: string, name: string, children: SpaceNode[] = []): SpaceNode => ({ id, name, children }) as SpaceNode

/* Root › Auth › Login › Errors › Codes, and Billing beside Auth: Root, depth 1 and depth 3 go through one rule. */
const TREE: SpaceNode[] = [
  node('auth', 'Auth', [node('login', 'Login', [node('errors', 'Errors', [node('codes', 'Codes')])]), node('signup', 'Sign-up')]),
  node('billing', 'Billing'),
]

describe('sub-space-driven work in the first context (sub-spaces.ts)', () => {
  test('Root lists its top-level spaces by their paths, and where work that belongs to one goes', () => {
    const said = subSpacesNote(TREE, [])!
    expect(said).toContain('Root (the whole project) has 2 sub-spaces: “Auth” (auth), “Billing” (billing).')
    expect(said).toContain('start_in_space with its path on the kehikko MCP server, or send_message to its live conversation')
    expect(said).toContain(OWN_WORK)
    /* 0.18.0: the skill is the tree paragraph's to name (protocol 2.184.0 `treeLine`), never said twice. */
    expect(said).not.toContain(STRUCTURE_SKILL)
    expect(treeLine('kehikko')).toContain(`the ${STRUCTURE_SKILL} skill`)
  })

  test('depth 1 says the same with its own sub-spaces, and only those', () => {
    const said = subSpacesNote(TREE, ['auth'], 'kehikko-host')!
    expect(said).toContain('Auth (auth) has 2 sub-spaces: “Login” (auth/login), “Sign-up” (auth/signup).')
    expect(said).toContain('on the kehikko-host MCP server')
    expect(said).not.toContain('errors')
    expect(said).not.toContain('billing')
  })

  test('depth 3 says the same, by the whole path', () => {
    const said = subSpacesNote(TREE, ['auth', 'login', 'errors'])!
    expect(said).toContain('Auth › Login › Errors (auth/login/errors) has one sub-space: “Codes” (auth/login/errors/codes).')
    expect(said).toContain(OWN_WORK)
  })

  test('a space with no sub-spaces is told to propose one rather than doing a part here, at any depth', () => {
    for (const space of [['billing'], ['auth', 'login', 'errors', 'codes']]) {
      const said = subSpacesNote(TREE, space)!
      expect(said).toContain('has no sub-spaces yet')
      expect(said).toContain('propose them as sub-spaces with edit_space')
      expect(said).toContain('rather than doing them here')
      /* 0.18.0: the chain, the small fix and the skill are the tree paragraph's (protocol 2.184.0), said once there. */
      expect(said).not.toContain('ordered chain')
      expect(said).not.toContain(STRUCTURE_SKILL)
    }
    const tree = treeLine('kehikko')
    for (const words of ['ordered chain, each following the one before', 'a small fix stay here', `the ${STRUCTURE_SKILL} skill`]) expect(tree).toContain(words)
    expect(subSpacesNote([], [])).toContain('Root (the whole project) has no sub-spaces')
  })

  test('many sub-spaces: the first ones named, the rest counted', () => {
    const many = Array.from({ length: SUB_SPACES_MOST + 3 }, (_, i) => node(`s${i}`, `S${i}`))
    const said = subSpacesNote(many, [])!
    expect(said).toContain(`has ${SUB_SPACES_MOST + 3} sub-spaces`)
    expect(said).toContain(`“S${SUB_SPACES_MOST - 1}”`)
    expect(said).not.toContain(`“S${SUB_SPACES_MOST}”`)
    expect(said).toContain('and 3 more (my_place lists them all)')
  })

  test('a name is one line of text, and a space with no name is said by its id', () => {
    const said = subSpacesNote([node('a', 'Line\nbreak'), node('b', '')], [])!
    expect(said).toContain('“Line break” (a)')
    expect(said).toContain('“b” (b)')
  })

  test('nothing when it cannot be said: no tree, or a space the tree no longer has', () => {
    expect(subSpacesNote(null, [])).toBeNull()
    expect(subSpacesNote(undefined, ['auth'])).toBeNull()
    expect(subSpacesNote(TREE, ['gone'])).toBeNull()
  })
})
