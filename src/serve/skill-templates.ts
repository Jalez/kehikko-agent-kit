import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { LEGACY_SPACE_HERE, SPACE_HERE, spaceHereCommand, type SpaceHerePrefix } from '../page/space-here.js'
import { skillPath, skillTextIssue, type ModuleSkill } from 'kehikot-module-protocol'
import { askedHosts, launchSecretFile, originFor, preferred } from 'kehikot-module-protocol/serve'

export const ORIGIN_SLOT = '{{origin}}'
export const VERSION_SLOT = '{{version}}'
/**
 * Where the host's launch key file goes (protocol 2.152.0, `launchSecretFile`): curl
 * reads the key from it into its `Authorization` header (`--variable`/`--expand-header`), so a
 * conversation Kehikot did not start can still reach this module's doors, and the key is never in the
 * skill, in argv, or printed. The file is the host's, 0600; nothing here reads or copies it.
 */
export const LAUNCH_KEY_SLOT = '{{launchKey}}'

/** The launch key file of the host this module answers to: the one that started it, else the first it would ask. */
export function launchKeyFile(env: Record<string, string | undefined>): string {
  const file = launchSecretFile(askedHosts(env)[0], env)
  /* The path sits in single quotes in the skill: one that holds a quote is left out (curl then says it cannot read it). */
  return file && !file.includes("'") ? file : ''
}

const LOOPBACK_ORIGIN = /^http:\/\/127\.0\.0\.1:\d{1,5}$/

export function loopbackOrigin(origin: string): string {
  if (!LOOPBACK_ORIGIN.test(origin)) throw new Error(`not a loopback origin: ${JSON.stringify(origin)}`)
  return origin
}

function initialOrigin(port: number): string {
  return originFor(preferred(port))
}

interface Templates {
  port: number
  onOrigin: (origin: string) => void
  offered: readonly { name: string; summary: string }[]
  read: (name: string) => string
  sha256: (text: string) => string
  launchKey?: () => string
}

export function hereSkill(port: number, summary: string, options: Omit<Templates, 'offered' | 'port'>) {
  return skillTemplates({ ...options, port, offered: [{ name: 'kehikot-here', summary }] })
}

/**
 * Offer a person-invoked command and its old name using the same provider template.
 * Provider adapters apply their existing invocation policy to both names.
 */
export function spaceHereSkill(port: number, prefix: SpaceHerePrefix, options: Omit<Templates, 'offered' | 'port'>) {
  const commands = [SPACE_HERE, LEGACY_SPACE_HERE] as const
  const offered = commands.map((name) => {
    const command = prefix + name
    const action = 'Connect this conversation to the space on screen in Kehikot, or disconnect it with off.'
    const alias = name === LEGACY_SPACE_HERE ? ` Alias for ${spaceHereCommand(prefix)}.` : ''
    return { name, summary: `${action}${alias} Only a person runs it, by typing ${command}.` }
  })
  return skillTemplates({
    ...options,
    port,
    offered,
    read(name) {
      const template = options.read(LEGACY_SPACE_HERE)
      const front = FRONT.exec(template)
      const lines = front?.[1]
      const summary = offered.find((skill) => skill.name === name)?.summary
      if (!front || !lines || !summary || !/^name: kehikot-here[ \t]*$/m.test(lines) || !/^description: .+$/m.test(lines)) {
        throw new Error('Expected the module’s named kehikot-here skill template')
      }
      const header = lines
        .replace(/^name: kehikot-here[ \t]*$/m, `name: ${name}`)
        .replace(/^description: .+$/m, () => `description: ${yamlString(summary)}`)
      const instructions = template.slice(front[0].length).trimStart()
        .replaceAll('`' + prefix + LEGACY_SPACE_HERE, '`' + prefix + name)
        .replaceAll('to the kehikko they have on screen in Kehikot', 'to the space they have on screen in Kehikot')
        .replaceAll('both, or nothing', 'both, `off` alone, or nothing')
      return `---\n${header}\n---\n\n${spaceHereScope}\n\n${instructions}`
    },
  })
}

/** Serve space-here commands from the provider's plugin skill directory. */
export function fileSpaceHereSkill(port: number, prefix: SpaceHerePrefix, pluginDir: string, options: Pick<Templates, 'onOrigin' | 'launchKey'>) {
  return spaceHereSkill(port, prefix, {
    ...options,
    read: name => readFileSync(join(pluginDir, 'skills', name, 'SKILL.md'), 'utf8'),
    sha256: text => createHash('sha256').update(text).digest('hex'),
  })
}

const spaceHereScope = `The conversation belongs to a space across its layouts, including Root (the project itself). With no arguments, use the space on screen in this conversation’s project. Use \`kehikko: <key>\` to select a layout. If a layout shows more than one space, open it on the space you mean and run the command again.

Add \`own\` to make this the space’s own conversation. A newly connected conversation becomes the space’s own if the space has none. If it already has one, that conversation stays its own unless you add \`own\`. Use \`off\` alone to disconnect this conversation while keeping its history.`

export function skillTemplates({ port, onOrigin, offered, read, sha256, launchKey }: Templates) {
  let served = initialOrigin(port)
  const servedOrigin = () => served
  function serveFrom(origin: string): void {
    served = loopbackOrigin(origin)
    onOrigin(served)
  }

  function skillTemplate(name: string): string | null {
    if (!offered.some((one) => one.name === name)) return null
    return read(name)
  }

  function fill(template: string, origin: string, key = launchKey?.()): { text: string; version: string } {
    const addressed = template.replaceAll(ORIGIN_SLOT, origin)
    const placed = launchKey ? addressed.replaceAll(LAUNCH_KEY_SLOT, key ?? '') : addressed
    const version = sha256(placed).slice(0, 12)
    return { text: placed.replaceAll(VERSION_SLOT, version), version }
  }

  function skillText(name: string, origin = served): string | null {
    const template = skillTemplate(name)
    return template === null ? null : fill(template, origin).text
  }

  function skillDeclarations(origin = served): ModuleSkill[] {
    return offered.map((one) => ({ name: one.name, summary: one.summary, version: fill(skillTemplate(one.name)!, origin).version }))
  }

  function skillAt(path: string): { name: string; text: string } | null {
    for (const one of offered) {
      if (skillPath(one.name) !== path) continue
      const text = skillText(one.name)
      if (text === null || skillTextIssue(text, one.name)) return null
      return { name: one.name, text }
    }
    return null
  }

  const isSkillPath = (path: string): boolean => offered.some((one) => skillPath(one.name) === path)

  return { servedOrigin, serveFrom, skillTemplate, fill, skillText, skillDeclarations, skillAt, isSkillPath }
}

export interface ConvertedSkill {
  name: string
  description: string
  implicit: boolean
  text: string
}

export const FRONT = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/

/** The front matter's simple `key: value` lines; a quoted value is unquoted. */
export function frontOf(text: string): { fields: Map<string, string>; body: string } {
  const match = FRONT.exec(text)
  const fields = new Map<string, string>()
  if (!match) return { fields, body: text }
  for (const raw of match[1]!.split(/\r?\n/)) {
    const said = /^([A-Za-z][A-Za-z0-9_-]*)\s*:\s*(.*)$/.exec(raw)
    if (!said) continue
    let value = said[2]!.trim()
    if (value.startsWith('"') && value.endsWith('"') && value.length > 1) {
      try {
        value = JSON.parse(value) as string
      } catch {
        value = value.slice(1, -1)
      }
    } else if (value.startsWith("'") && value.endsWith("'") && value.length > 1) value = value.slice(1, -1).replaceAll("''", "'")
    fields.set(said[1]!.toLowerCase(), value)
  }
  return { fields, body: text.slice(match[0].length) }
}

/** A YAML double-quoted scalar. */
const yamlString = (text: string): string => JSON.stringify(text.replace(/[\r\n]+/g, ' '))

const LOADED_COMMAND = /^!`([^`]+)`\s*$/gm

interface Guidance {
  provider: string
  source: string
  sessionSlot: string
  session: string
  command: string
  invocation?: string
  rewrite?: (text: string) => string
  missingSession?: string
  disableInFront?: boolean
  personOnly?: boolean
}

export function convertSkill(text: string, name: string, guidance: Guidance): ConvertedSkill {
  const { fields, body } = frontOf(text)
  const implicit = !guidance.personOnly && fields.get('disable-model-invocation')?.toLowerCase() !== 'true'
  const own = guidance.rewrite ?? (value => value)
  const invocation = guidance.invocation ?? '/' + name
  const description = own(fields.get('description') ?? '').slice(0, 1000)
  const session = body.includes(guidance.sessionSlot)
  let said = own(body).replaceAll(guidance.sessionSlot, guidance.session)
  let commands = 0
  said = said.replace(LOADED_COMMAND, (_line, command: string) => {
    commands += 1
    return [
      guidance.command,
      '',
      '```sh',
      command,
      '```',
    ].join('\n')
  })
  const notes: string[] = []
  if (said.includes('$ARGUMENTS')) notes.push(`\`$ARGUMENTS\` below is whatever the person wrote after \`${invocation}\` (nothing, when they wrote nothing). Put their words in its place, quoted for the shell, in any command you run from this skill.`)
  if (commands) notes.push(`A fenced command that says to run it first stands where ${guidance.source} would have put its output: run it, then read on.`)
  if (session && guidance.missingSession) notes.push(guidance.missingSession)
  if (!implicit) notes.push(`Only the person runs this skill, by typing \`${invocation}\`. Never use it on your own.`)
  return formatSkill({ name, description, implicit }, guidance.provider, said, notes, guidance.disableInFront)
}

export function formatSkill({ name, description, implicit }: Omit<ConvertedSkill, 'text'>, provider: string, said: string, notes: string[], disableInFront = false): ConvertedSkill {
  const front = ['---', `name: ${name}`, `description: ${yamlString(description)}`, ...(!disableInFront || implicit ? [] : ['disable-model-invocation: true']), '---', ''].join('\n')
  const note = notes.length ? `> For ${provider}: ${notes.join(' ')}\n\n` : ''
  return { name, description, implicit, text: `${front}${note}${said.replace(/^\s*\n/, '')}` }
}
