import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { skillPath, skillTextIssue } from 'kehikot-module-protocol'
import { LEGACY_SPACE_HERE, SPACE_HERE, type SpaceHerePrefix } from '../../page/space-here.js'

const commands = [SPACE_HERE, LEGACY_SPACE_HERE]

/** Check the shared declarations and served text with the provider's invocation and transport. */
export function checkSpaceHereSkills(
  names: readonly string[] | undefined,
  skillAt: (path: string) => { name: string; text: string } | null,
  prefix: SpaceHerePrefix,
  transport: string,
) {
  deepStrictEqual(names, commands)
  for (const name of commands) {
    const served = skillAt(skillPath(name))
    ok(served, `Missing skill ${name}`)
    strictEqual(served.name, name)
    strictEqual(skillTextIssue(served.text, name), null)
    ok(served.text.includes(`Only a person runs it, by typing ${prefix}${name}`))
    ok(served.text.includes('disconnect this conversation while keeping its history'))
    if (name === SPACE_HERE) ok(!served.text.includes(prefix + LEGACY_SPACE_HERE))
    ok(served.text.includes(transport), `Missing transport ${transport} in ${name}`)
  }
}

/** Check the installed commands' invocation policy and release the isolated session kit. */
export async function checkSpaceHereInstallation<Kit extends { skills: readonly { name: string; implicit?: boolean }[] }>(
  open: (base: string) => Promise<Kit>,
  close: (kit: Kit, base: string) => void,
) {
  const base = mkdtempSync(join(tmpdir(), 'connection-skills-'))
  try {
    const kit = await open(base)
    try {
      deepStrictEqual(kit.skills.map(({ name, implicit }) => [name, implicit]), commands.map(name => [name, false]))
    } finally {
      close(kit, base)
    }
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
}
