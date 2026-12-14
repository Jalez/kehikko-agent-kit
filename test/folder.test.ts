import { describe, expect, test } from 'bun:test'

import { inFolders } from '../src/serve/folder.ts'

/*
 * `folderFor` reads a module's record, and a project with hundreds of spaces names hundreds of conversations: a
 * listing that asked it twice for each one doubled a cost that grows with the project, on the module's one thread.
 */
describe('a program asked by the folder each conversation ran in', () => {
  const asked: string[][] = []
  const program = {
    async sessions(folder: string, also: readonly string[] = []) {
      asked.push([folder, ...also])
      return also.map((id) => ({ id }))
    },
    async settled() {
      return null
    },
  }
  const folders: Record<string, string> = { b: '/tree/b', c: '/project' }

  test('asks each id’s folder once, and the project for the ones that ran there or nowhere else', async () => {
    let looks = 0
    const foldered = inFolders(program, (_project, id) => {
      looks += 1
      return folders[id] ?? null
    })
    const listed = await foldered.sessions('/project', ['a', 'b', 'c'])
    expect(looks).toBe(3)
    expect(asked).toEqual([['/project', 'a', 'c'], ['/tree/b', 'b']])
    expect(listed.map((one) => one.id).sort()).toEqual(['a', 'b', 'c'])
  })
})
