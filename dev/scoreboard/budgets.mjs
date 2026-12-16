/*
 * The kit's budgets: a ceiling for every number this repository's CI measures, which CI holds and which only ever goes
 * down. `dev/scoreboard/budgets.json` is the list. `judge`, `said` and `ratchet` are the host's
 * (Jalez/kehikko dev/scoreboard/budgets.mjs), copied as they are so a budget means the same thing in both places.
 *
 *     node dev/scoreboard/budgets.mjs paint-bench <file.json>   what `bun dev/paint-bench/bench.ts --out` measured
 *     node dev/scoreboard/budgets.mjs ratchet <base.json>       this checkout's budgets.json against the one it changes
 *
 * Only down: a budget is never removed, its `max` never rises, and each new `max` is a line of its `history`.
 *
 * One thing the host's does not have: a budget whose number turned out not to be measurable here — one that moves
 * with the runner it lands on, not with the code — is RETIRED, never removed or raised. It stays in the list with
 * `retired: { on, why, by, replacedBy }`, is no longer judged, and names the budget that holds the same promise
 * in its place, which must be in the list and not retired itself. A retired budget never comes back, and its `max`
 * still never rises. Root decides a retirement (`by`), in the pull request that makes it.
 */
import { appendFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const BUDGETS = join(HERE, 'budgets.json')

export const loadBudgets = (file = BUDGETS) => JSON.parse(readFileSync(file, 'utf8'))

const round = (value) => (value === null || value === undefined ? '—' : Math.abs(value) >= 100 ? String(Math.round(value)) : String(Math.round(value * 100) / 100))

/**
 * Each budget of one source judged against what was measured: `{ rows, over }`. A row: the budget, the value and its
 * verdict (`within`, `over`, or `unmeasured` when the measurement does not have it, which fails too: a budget nobody
 * measures holds nothing).
 */
export function judge(budgets, source, measured) {
  const rows = []
  for (const budget of budgets.budgets.filter((one) => one.source === source && !one.retired)) {
    const value = measured[budget.reading]
    const verdict = typeof value !== 'number' || !Number.isFinite(value) ? 'unmeasured' : value > budget.max ? 'over' : 'within'
    rows.push({ ...budget, value: typeof value === 'number' ? value : null, verdict })
  }
  return { rows, over: rows.filter((row) => row.verdict !== 'within').length }
}

/** A judgement as Markdown, for a job's summary. */
export function said({ rows, over }, title) {
  const mark = { within: '✓ within', over: '✗ OVER', unmeasured: '✗ not measured' }
  return [
    `## Budgets (${title}): ${over ? `${over} over` : 'every number within its budget'}`,
    '',
    '| number | now | budget | |',
    '|---|---:|---:|---|',
    ...rows.map((row) => `| ${row.name}${row.reading ? ` (\`${row.reading}\`)` : ''} | ${round(row.value)} ${row.unit} | ${round(row.max)} ${row.unit} | ${mark[row.verdict]} |`),
    '',
    over
      ? 'A number over its budget made something worse. Make it better again, or say in the pull request why the budget is wrong and ask Root: a budget only goes down (dev/scoreboard/budgets.json).'
      : 'Made a number better? Lower its budget in this pull request (`max`, and a line of its `history`), so nobody can lose it again.',
  ].join('\n')
}

/** A change to the budgets judged against the list it changes: every way it could let a number go up. */
export function ratchet(base, head) {
  const problems = []
  const byId = new Map(head.budgets.map((one) => [one.id, one]))
  for (const was of base.budgets) {
    const now = byId.get(was.id)
    if (!now) {
      problems.push(`${was.id}: removed; a budget is never removed`)
      continue
    }
    if (now.max > was.max) problems.push(`${was.id}: max ${was.max} → ${now.max}; a budget only goes down`)
    if (now.reading !== was.reading || now.source !== was.source) problems.push(`${was.id}: now measures ${now.source}:${now.reading}, not ${was.source}:${was.reading}`)
    if (was.retired && !now.retired) problems.push(`${was.id}: retired on ${was.retired.on}; a retired budget does not come back`)
  }
  for (const now of head.budgets.filter((one) => one.retired)) {
    const { on, why, by, replacedBy } = now.retired
    if (!on || !why || !by) problems.push(`${now.id}: retired without saying when, why and by whom (retired.on, .why, .by)`)
    const heir = byId.get(replacedBy)
    if (!heir || heir.retired) problems.push(`${now.id}: retired for ${replacedBy ?? 'nothing'}, which is not a budget held in this list`)
  }
  for (const now of head.budgets) {
    const last = now.history?.at(-1)
    if (!last || last.max !== now.max) problems.push(`${now.id}: max ${now.max} is not the last line of its history (${last ? last.max : 'none'})`)
  }
  return problems
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [command, arg] = process.argv.slice(2)
  const budgets = loadBudgets()
  const summary = (text) => {
    console.log(text)
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`)
  }
  if (command === 'paint-bench') {
    if (!arg) throw new Error('usage: node dev/scoreboard/budgets.mjs paint-bench <file.json>')
    const verdict = judge(budgets, command, JSON.parse(readFileSync(arg, 'utf8')))
    summary(said(verdict, command))
    if (verdict.over) process.exit(1)
  } else if (command === 'ratchet') {
    const problems = ratchet(JSON.parse(readFileSync(arg, 'utf8')), budgets)
    summary(problems.length ? `## Budgets only go down: ${problems.length} problem(s)\n\n${problems.map((one) => `- ${one}`).join('\n')}` : '## Budgets only go down: every budget held or lowered')
    if (problems.length) process.exit(1)
  } else {
    console.error('usage: node dev/scoreboard/budgets.mjs paint-bench|ratchet …')
    process.exit(2)
  }
}
