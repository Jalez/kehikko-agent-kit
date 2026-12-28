import { existsSync, promises, readFileSync } from 'node:fs'
import { sameProject as kitSameProject } from '../run/project.js'
import { projectFile, readProjectFile } from 'kehikot-module-protocol'

export function projectIdAt(projectPath: string): string | null {
  const file = projectFile(projectPath)
  if (!file) return null
  try {
    return readProjectFile(JSON.parse(readFileSync(file, 'utf8')))?.id ?? null
  } catch {
    return null
  }
}

export async function tailOfFile(file: string, most: number): Promise<string> {
  try {
    const handle = await promises.open(file, 'r')
    try {
      const { size } = await handle.stat()
      const from = Math.max(0, size - most)
      const buffer = Buffer.alloc(size - from)
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, from)
      return buffer.subarray(0, bytesRead).toString('utf8')
    } finally {
      await handle.close()
    }
  } catch {
    return ''
  }
}

export function sameProject(
  run: { projectPath: string; projectId: string | null },
  root: string,
  id: string | null = null,
  idAt: (path: string) => string | null = projectIdAt,
  there: (path: string) => boolean = existsSync,
): boolean {
  return kitSameProject(run, root, id, idAt, there)
}
