/**
 * Hand-written Gherkin, run end to end: the `.feature` files are the source, and step definitions are bound to their
 * sentences. The same runner for every agent module; the kit has no scenarios of its own (Root, 2026-12-18).
 *
 * A module reads its `behaviour/*.feature` files itself and hands their text in, with `bun:test`'s `describe` and
 * `test`, the step definitions (the kit's shared library — `behaviour/places-steps` — and its own), and how to make
 * a world for one scenario: its real doors, its real runs, its stand-in program and a temporary project. So this file
 * reads nothing and imports nothing but its own types.
 *
 * What it understands of Gherkin: `Feature:` and the lines under it, `Background:`, `Scenario:`, `Scenario Outline:`
 * (or `Scenario Template:`) with `Examples:` tables, `@tags`, `# comments`, and `Given / When / Then / And / But / *`.
 * A step's sentence is matched against the definitions' patterns, written as cucumber expressions: `{string}` (in
 * "straight" or “curly” quotes), `{int}` and `{word}`. Exactly one definition must match.
 *
 * CI fails when a sentence has no definition, matches more than one, or when a definition is never used by any
 * feature handed in: two tests of their own say so, by sentence and by pattern.
 */

export type Keyword = 'Given' | 'When' | 'Then' | 'And' | 'But' | '*'

export interface GherkinStep {
  keyword: Keyword
  text: string
  line: number
}

export interface GherkinScenario {
  name: string
  tags: string[]
  steps: GherkinStep[]
  line: number
}

export interface GherkinFeature {
  name: string
  file: string
  about: string[]
  tags: string[]
  scenarios: GherkinScenario[]
}

const KEYWORDS: readonly Keyword[] = ['Given', 'When', 'Then', 'And', 'But', '*']

/** One `.feature` file read into its scenarios; an outline becomes one scenario per example row. */
export function parseFeature(file: string, text: string): GherkinFeature {
  const lines = text.split('\n')
  const feature: GherkinFeature = { name: '', file, about: [], tags: [], scenarios: [] }
  let background: GherkinStep[] = []
  let tags: string[] = []
  type Open = { kind: 'background' } | { kind: 'scenario'; one: GherkinScenario; outline: boolean; header: string[] | null; rows: string[][] }
  let open: Open | null = null
  const close = () => {
    if (open?.kind === 'scenario') {
      const { one, outline, header, rows } = open
      if (!outline) feature.scenarios.push({ ...one, steps: [...background, ...one.steps] })
      else {
        if (!header || !rows.length) throw new Error(`${file}:${one.line}: the outline "${one.name}" has no examples`)
        for (const row of rows) {
          const fill = (said: string) => said.replace(/<([^<>]+)>/g, (whole, name: string) => (header.includes(name) ? row[header.indexOf(name)]! : whole))
          feature.scenarios.push({ ...one, name: `${one.name} — ${row.join(', ')}`, steps: [...background, ...one.steps.map((step) => ({ ...step, text: fill(step.text) }))] })
        }
      }
    }
    open = null
  }
  lines.forEach((raw, index) => {
    const line = raw.trim()
    const at = index + 1
    if (!line || line.startsWith('#')) return
    if (line.startsWith('@')) {
      tags.push(...line.split(/\s+/).filter((one) => one.startsWith('@')))
      return
    }
    const heading = /^(Feature|Background|Scenario Outline|Scenario Template|Scenario|Example|Examples|Scenarios):\s*(.*)$/.exec(line)
    if (heading) {
      const [, word, name] = heading as unknown as [string, string, string]
      if (word === 'Feature') {
        feature.name = name
        feature.tags = tags
      } else if (word === 'Background') {
        close()
        open = { kind: 'background' }
      } else if (word === 'Examples' || word === 'Scenarios') {
        if (open?.kind !== 'scenario' || !open.outline) throw new Error(`${file}:${at}: Examples outside a Scenario Outline`)
      } else {
        close()
        const outline = word === 'Scenario Outline' || word === 'Scenario Template'
        open = { kind: 'scenario', one: { name, tags: [...feature.tags, ...tags], steps: [], line: at }, outline, header: null, rows: [] }
      }
      tags = []
      return
    }
    if (line.startsWith('|')) {
      const cells = line.slice(1, line.endsWith('|') ? -1 : undefined).split('|').map((cell) => cell.trim())
      if (open?.kind !== 'scenario' || !open.outline) throw new Error(`${file}:${at}: a table row outside Examples`)
      if (!open.header) open.header = cells
      else open.rows.push(cells)
      return
    }
    const keyword = KEYWORDS.find((word) => line === word || line.startsWith(`${word} `))
    if (keyword && open) {
      const step = { keyword, text: line.slice(keyword.length).trim(), line: at }
      if (open.kind === 'background') background.push(step)
      else open.one.steps.push(step)
      return
    }
    if (!open && feature.name) {
      feature.about.push(line)
      return
    }
    throw new Error(`${file}:${at}: not Gherkin this runner reads: ${line}`)
  })
  close()
  if (!feature.name) throw new Error(`${file}: no Feature:`)
  return feature
}

/** One step definition: a cucumber expression and what makes it true or checks it. */
export interface StepDefinition<W> {
  pattern: string
  run: (world: W, ...args: (string | number)[]) => unknown | Promise<unknown>
}

/** Define steps for a world: `define('the space {string} has a run', (w, name) => …)`. */
export function defineSteps<W>(build: (define: (pattern: string, run: StepDefinition<W>['run']) => void) => void): StepDefinition<W>[] {
  const all: StepDefinition<W>[] = []
  build((pattern, run) => all.push({ pattern, run }))
  return all
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** A cucumber expression as a regular expression, and how to turn each group into its argument. */
function compile(pattern: string): { re: RegExp; casts: ((said: string) => string | number)[] } {
  const casts: ((said: string) => string | number)[] = []
  const source = pattern
    .split(/(\{string\}|\{int\}|\{word\})/)
    .map((piece) => {
      if (piece === '{string}') {
        casts.push((said) => said.slice(1, -1))
        return '("[^"]*"|“[^”]*”)'
      }
      if (piece === '{int}') {
        casts.push((said) => Number(said))
        return '(-?\\d+)'
      }
      if (piece === '{word}') {
        casts.push((said) => said)
        return '([^\\s]+)'
      }
      return escape(piece)
    })
    .join('')
  return { re: new RegExp(`^${source}$`), casts }
}

/** The definitions a sentence matches, with its arguments. */
export function matching<W>(definitions: readonly StepDefinition<W>[], text: string): { definition: StepDefinition<W>; args: (string | number)[] }[] {
  return definitions.flatMap((definition) => {
    const { re, casts } = compile(definition.pattern)
    const found = re.exec(text)
    return found ? [{ definition, args: found.slice(1).map((said, index) => casts[index]!(said)) }] : []
  })
}

/** What a world must offer: its own end, and what went wrong behind the scenario (an error a server logged). */
export interface GherkinWorld {
  end(): Promise<void>
  problems?(): string[] | Promise<string[]>
}

export interface Runner {
  describe: (name: string, body: () => void) => void
  test: (name: string, run: () => Promise<void> | void, timeout?: number) => void
}

/** The sentences with no definition, or more than one, and the definitions no sentence uses. */
export function binding<W>(features: readonly GherkinFeature[], definitions: readonly StepDefinition<W>[]): { undefined: string[]; ambiguous: string[]; unused: string[] } {
  const used = new Set<StepDefinition<W>>()
  const undefinedSteps: string[] = []
  const ambiguous: string[] = []
  for (const feature of features) {
    for (const scenario of feature.scenarios) {
      for (const step of scenario.steps) {
        const found = matching(definitions, step.text)
        for (const one of found) used.add(one.definition)
        if (!found.length) undefinedSteps.push(`${feature.file}:${step.line}: ${step.keyword} ${step.text}`)
        if (found.length > 1) ambiguous.push(`${feature.file}:${step.line}: ${step.text} — ${found.map((one) => one.definition.pattern).join(' | ')}`)
      }
    }
  }
  return { undefined: [...new Set(undefinedSteps)], ambiguous: [...new Set(ambiguous)], unused: definitions.filter((one) => !used.has(one)).map((one) => one.pattern) }
}

/**
 * Every scenario of every feature, one test each, in a world of its own; and the two tests that hold the binding:
 * every sentence has exactly one definition, and every definition is used.
 */
export function runFeatures<W extends GherkinWorld>(o: {
  features: readonly { file: string; text: string }[]
  steps: readonly StepDefinition<W>[]
  world: (scenario: string) => Promise<W>
  runner: Runner
  timeout?: number
}): void {
  const features = o.features.map((one) => parseFeature(one.file, one.text))
  const bound = binding(features, o.steps)
  o.runner.describe('the step definitions', () => {
    o.runner.test('every sentence of every feature has exactly one definition', () => {
      const wrong = [...bound.undefined.map((one) => `undefined: ${one}`), ...bound.ambiguous.map((one) => `ambiguous: ${one}`)]
      if (wrong.length) throw new Error(wrong.join('\n'))
    })
    o.runner.test('every definition is used by a feature', () => {
      if (bound.unused.length) throw new Error(`unused: ${bound.unused.join('\n        ')}`)
    })
  })
  for (const feature of features) {
    o.runner.describe(feature.name, () => {
      for (const scenario of feature.scenarios) {
        o.runner.test(
          scenario.name,
          async () => {
            const world = await o.world(scenario.name)
            let failed: unknown = null
            try {
              for (const step of scenario.steps) {
                const said = `${step.keyword} ${step.text} (${feature.file}:${step.line})`
                const found = matching(o.steps, step.text)
                if (found.length !== 1) throw new Error(`${said}\n    ${found.length ? 'matches more than one definition' : 'has no definition'}`)
                try {
                  await found[0]!.definition.run(world, ...found[0]!.args)
                } catch (error) {
                  const why = error instanceof Error ? error.message : String(error)
                  throw new Error(`${said}\n    ${why.split('\n').join('\n    ')}`)
                }
                const behind = (await world.problems?.()) ?? []
                if (behind.length) throw new Error(`${said}\n    went wrong behind it:\n    ${behind.join('\n    ')}`)
              }
            } catch (error) {
              failed = error
            } finally {
              await world.end().catch((error: unknown) => {
                failed ??= error
              })
            }
            if (failed) throw failed
          },
          o.timeout ?? 60_000,
        )
      }
    })
  }
}
