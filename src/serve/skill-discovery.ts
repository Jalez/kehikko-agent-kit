import { WELL_KNOWN, missingNeeds, moduleSkillsSchema, needSaid, skillPath, skillTextIssue, type ProvidingManifest, type EverywhereSkill, type KehikkoSkill } from 'kehikot-module-protocol'

export interface GatherOptions {
  base?: string
  fetch?: typeof fetch
  log?: (line: string) => void
  timeoutMs?: number
  /** The session's place token: given, the folder also holds `context.sh` and what it needs beside it. */
  token?: string | null
  registration?: string
  /** The modules on the session's kehikko by id, as the host lists them: those with no MCP door meet a skill's needs too. */
  present?: readonly string[]
  /** The skills the host keeps for every conversation (`everywhere`, protocol 2.23.0), or null when it did not say. */
  everywhere?: readonly EverywhereSkill[] | null
  /**
   * The skills the person wrote for the session's kehikko (protocol 2.53.0), as the host handed them:
   * each written as it is, before any module's, so a name the person chose is theirs.
   */
  kehikkoSkills?: readonly KehikkoSkill[] | null
  /** What `guard.sh` prints when Kehikot does not answer (`unguardedHook`): written beside the token. Absent: the script's own words. */
  unguarded?: string | null
}

const FETCH_MS = 1500

export async function getText(origin: string, path: string, options: GatherOptions): Promise<{ status: number; body: string } | null> {
  const control = new AbortController()
  const timer = setTimeout(() => control.abort(), options.timeoutMs ?? FETCH_MS)
  try {
    const response = await (options.fetch ?? fetch)(`${origin}${path}`, { signal: control.signal, headers: { accept: 'application/json, text/markdown, text/plain' } })
    return { status: response.status, body: await response.text() }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function moduleSkills(
  doors: readonly { module: string; url: string }[],
  options: GatherOptions,
  log: (line: string) => void,
  self: ProvidingManifest,
  name: string,
  prefix: string,
) {
  const origins = new Map<string, string>()
  for (const door of doors) {
    if (door.module === self.id) continue
    try {
      const origin = new URL(door.url).origin
      if (!origins.has(origin)) origins.set(origin, door.module)
    } catch {
      /* Not a URL. */
    }
  }
  /* First every module's manifest, so that a skill's needs are judged on all of them. */
  const manifests = await Promise.all(
    [...origins].map(async ([origin, module]) => {
      const said = await getText(origin, WELL_KNOWN, options)
      if (said === null) {
        log(`${prefix}: ${module} did not answer at ${origin} — its skills are not loaded in this session`)
        return null
      }
      if (said.status !== 200) return null
      try {
        return { origin, module, manifest: JSON.parse(said.body) as ProvidingManifest & { name?: unknown; declares?: { skills?: unknown } } }
      } catch {
        return null
      }
    }),
  )
  const present: (string | ProvidingManifest)[] = [self, ...doors.map((door) => door.module), ...(options.present ?? [])]
  const names = new Map<string, string>([[self.id, name]])
  for (const one of manifests) {
    if (!one?.manifest || typeof one.manifest.id !== 'string') continue
    present.push(one.manifest)
    if (typeof one.manifest.name === 'string' && one.manifest.name.trim()) names.set(one.manifest.id, one.manifest.name.trim().slice(0, 80))
  }
  const nameOf = (id: string) => names.get(id) ?? id
  /* The kehikko-bound skills that cannot work here: switched off in this session, should another conversation install them. */
  const unmet: string[] = []
  const gathered = await Promise.all(
    manifests.map(async (one) => {
      if (!one) return []
      const { origin, module, manifest } = one
      const parsed = moduleSkillsSchema.safeParse(manifest.declares?.skills ?? [])
      if (!parsed.success) {
        log(`${prefix}: ${module} declares skills that are not a valid list — none loaded`)
        return []
      }
      const declared = parsed.data.filter((skill) => {
        const missing = missingNeeds(skill, present)
        if (missing.length) {
          unmet.push(skill.name)
          log(`${prefix}: skill ${skill.name} from ${module} left out — it needs ${missing.map((need) => needSaid(need)).join(', ')} on this kehikko`)
        }
        return missing.length === 0
      })
      const texts = await Promise.all(declared.map((skill) => getText(origin, skillPath(skill.name), options)))
      return declared.flatMap((skill, i) => {
        const got = texts[i]
        if (!got || got.status !== 200) {
          log(`${prefix}: ${module} did not give skill ${skill.name} (${got?.status ?? 'no answer'}) — left out`)
          return []
        }
        const issue = skillTextIssue(got.body, skill.name)
        if (issue) {
          log(`${prefix}: skill ${skill.name} from ${module} refused — ${issue}`)
          return []
        }
        return [{ module, skill, text: got.body }]
      })
    }).map((one) => one.catch(() => [])),
  )
  return { gathered, nameOf, unmet }
}


export interface SkillSource {
  name: string
  description: string
  implicit: boolean
  module: string
  by: string
}

export interface GatheredSkill<S> {
  skill: S
  module: string
  by: string
}

const HERE_ORIGIN = /^http:\/\/(?:127\.0\.0\.1|localhost):\d{1,5}$/

/** A saved remote skill may only be read from a local module. */
export async function savedSkill(one: EverywhereSkill, options: GatherOptions, log: (line: string) => void, prefix: string, failure: string) {
  if (!HERE_ORIGIN.test(one.origin)) {
    log(`${prefix}: skill ${one.name} from ${one.module} left out — ${one.origin} is not on this computer`)
    return { one, text: null }
  }
  const got = await getText(one.origin, skillPath(one.name), options)
  if (!got || got.status !== 200 || skillTextIssue(got.body, one.name)) {
    log(`${prefix}: skill ${one.name} from ${one.module}, kept for every conversation, could not be read at ${one.origin} — ${failure}`)
    return { one, text: null }
  }
  return { one, text: got.body }
}


export function includeSavedSkills(
  texts: readonly { one: EverywhereSkill; text: string | null }[],
  take: (name: string, skill: { text: string; module: string; by: string }) => void,
  nameOf: (module: string) => string,
) {
  for (const { one, text } of texts) if (text !== null) take(one.name, { text, module: one.module, by: one.module === 'kehikko' ? 'Kehikot' : nameOf(one.module) })
}
