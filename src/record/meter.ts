export function windowFor(said: number | null): { window: number; sure: boolean } {
  if (said !== null && Number.isFinite(said) && said > 0) return { window: said, sure: true }
  return { window: 0, sure: false }
}

export const windowPercent = (tokens: number, window: number): number => Math.min(100, Math.max(0, Math.round((tokens / window) * 100)))
export const percentOf = (tokens: number, window: number): number => (window > 0 ? windowPercent(tokens, window) : 0)

/** One request's own numbers. `input` is what was sent new, `cacheRead` and `cacheWrite` what the prompt cache read and wrote. */
export interface Usage {
  input: number
  cacheRead: number
  cacheWrite: number
  output: number
}

export interface Compaction {
  at: number | null
  trigger: string
  before: number | null
  after: number | null
}

/** Last request and compaction state for records that carry their own token total. */
export interface Gauge {
  model: string | null
  usage: Usage | null
  tokens: number | null
  window: number | null
  usageAt: number | null
  compactions: number
  last: Compaction | null
  compactedSince: boolean
  personTurn: boolean
  cost: number | null
  costSince: boolean
}

export const emptyGauge = (): Gauge => ({ model: null, usage: null, tokens: null, window: null, usageAt: null, compactions: 0, last: null, compactedSince: false, personTurn: false, cost: null, costSince: false })

export const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0)
export const timeOf = (value: unknown): number | null => {
  const at = typeof value === 'string' ? Date.parse(value) : NaN
  return Number.isFinite(at) ? at : null
}

export function readTranscript<Gauge>(text: string, gauge: Gauge, pattern: RegExp, readRow: (gauge: Gauge, row: Record<string, unknown>) => Gauge): Gauge {
  let now = gauge
  for (const line of text.split('\n')) {
    if (!pattern.test(line)) continue
    let row: unknown
    try {
      row = JSON.parse(line.trim())
    } catch {
      continue
    }
    if (row && typeof row === 'object' && !Array.isArray(row)) now = readRow(now, row as Record<string, unknown>)
  }
  return now
}

export interface Context<Source extends string = string> {
  tokens: number | null
  window: number
  windowSure: boolean
  percent: number | null
  compactAt: number
  warnAt: number
  effective: number
  soon: boolean
  model: { id: string; name: string } | null
  cost: { usd: number; live: boolean } | null
  compacted: { times: number; last: Compaction } | null
  afterCompact: boolean
  split: Usage | null
  from: Source
  at: number | null
}

export function gaugeContext<Source extends string>(
  gauge: Gauge | null,
  from: Source,
  thresholds: (window: number) => Pick<Context, 'compactAt' | 'warnAt' | 'effective'>,
  modelName: (id: string) => string,
): Context<Source> | null {
  if (!gauge) return null
  const { window, sure } = windowFor(gauge.window)
  if (gauge.tokens === null && !gauge.model && !gauge.compactions) return null
  const { compactAt, warnAt, effective } = thresholds(window)
  const tokens = gauge.tokens
  return {
    tokens,
    window,
    windowSure: sure,
    percent: tokens === null || window === 0 ? null : percentOf(tokens, window),
    compactAt,
    warnAt,
    effective,
    soon: tokens !== null && window > 0 && tokens >= warnAt,
    model: gauge.model ? { id: gauge.model, name: modelName(gauge.model) } : null,
    cost: null,
    compacted: gauge.compactions && gauge.last ? { times: gauge.compactions, last: gauge.last } : null,
    afterCompact: Boolean(gauge.last && gauge.last.after !== null && gauge.usageAt !== null && gauge.last.at !== null && gauge.usageAt - gauge.last.at < 1_000),
    split: gauge.usage,
    from,
    at: gauge.usageAt,
  }
}

export function tokensSaid(tokens: number): string {
  if (tokens < 1_000) return String(tokens)
  if (tokens < 999_500) return `${Math.round(tokens / 1_000)}k`
  return `${(tokens / 1_000_000).toFixed(1)}M`
}

export function costSaid(usd: number): string {
  return usd >= 100 ? `$${Math.round(usd)}` : `$${usd.toFixed(2)}`
}

interface MeterWords {
  empty?: string
  emptyTitle?: string
  modelWindow?: boolean
  tokensOnly?: boolean
  unknownThreshold?: boolean
  cost?: string
}

export function meterWords(context: Context, words: MeterWords = {}) {
  const { tokens, window, compactAt, compacted } = context
  const percent = context.percent === null ? '—' : `${context.percent}%`
  const about = context.afterCompact && !words.unknownThreshold ? 'about ' : ''
  const hasWindow = window || words.modelWindow
  let line = words.empty ?? 'nothing sent yet'
  let title = words.emptyTitle ?? 'nothing sent yet in this conversation'
  if (tokens !== null) {
    line = about + tokensSaid(tokens)
    title = about + tokens.toLocaleString('en-US')
    if (hasWindow) line += ` of ${tokensSaid(window)} · ${percent}`
    else if (words.tokensOnly) line += ' in context'
    if (!window && words.tokensOnly) title += ' tokens at the last request'
    else title += ` of ${window.toLocaleString('en-US')} tokens (${percent})`
    if (words.modelWindow && !context.windowSure) title += ', window from the model'
  }
  let warning = null
  let threshold = ''
  if (words.unknownThreshold) {
    if (context.soon) warning = `${percent} — filling up; it compacts by itself`
    if (window) threshold = 'the CLI compacts by itself, at a point it does not say'
  } else {
    if (context.soon) warning = tokens !== null && tokens >= compactAt ? `${percent} — compacting` : `${percent} — compacts soon`
    if (hasWindow) {
      const share = words.modelWindow ? windowPercent(compactAt, window) : percentOf(compactAt, window)
      threshold = `compacts by itself at about ${share}%`
    }
  }
  const parts = [
    'Context: ' + title, threshold, context.model?.name, words.cost,
    compacted && !words.unknownThreshold ? `compacted ${compacted.times === 1 ? 'once' : `${compacted.times} times`}` : '',
  ]
  return { percent, line, warning, title: parts.filter(Boolean).join(' · ') }
}
