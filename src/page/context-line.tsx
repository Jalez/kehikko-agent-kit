/** @jsxRuntime classic */
/** @jsx React.createElement */
import * as React from 'react'
import type { ComponentType, ComponentProps, ReactNode } from 'react'
import { useContextControls, type Command } from './context-controls.js'
import type { FooterContext, FooterWords } from './footer.js'

/** One accessible meter and command pair. Each program explains its own accounting. */
export function contextLine<C extends FooterContext>({
  Button, program, empty, describe, tick = context => context.compactAt, percentOf, contextWords, tokensSaid, costSaid,
  CLEAR_ARMED, NO_SPLIT, COMPACT_MEANS, CLEAR_MEANS,
}: Pick<FooterWords<C>, 'program' | 'contextWords' | 'tokensSaid' | 'costSaid'> & {
  Button: ComponentType<ComponentProps<'button'> & { size: 'sm'; variant: 'outline' | 'destructive' }>
  empty: string
  describe(context: C): [string, string][]
  tick?(context: C): number
  percentOf(tokens: number, window: number): number
  CLEAR_ARMED: string
  NO_SPLIT: string
  COMPACT_MEANS: string
  CLEAR_MEANS: string
}) {
  function Bar({ context, wide = false }: { context: C; wide?: boolean }) {
    const pct = context.percent ?? 0
    const at = percentOf(tick(context), context.window)
    return (
      <span
        aria-hidden
        className={`bg-muted relative inline-block shrink-0 overflow-hidden rounded-full align-middle ${wide ? 'h-2 w-full' : 'h-1.5 w-12'}`}
        data-meter-bar={pct}
      >
        <span className={`absolute inset-y-0 left-0 rounded-full ${context.soon ? 'bg-[var(--needs-you)]' : 'bg-foreground/60'}`} style={{ width: `${pct}%` }} />
        {/* Where the program compacts by itself: a tick, named in words wherever it matters. */}
        <span className="bg-foreground/50 absolute inset-y-0 w-px" style={{ left: `${at}%` }} />
      </span>
    )
  }

  function Breakdown({ context, ready, id }: { context: C | null; ready: string | null; id: string }) {
    if (!context) {
      return (
        <div id={id} role="dialog" aria-label="Context window" className="space-y-1.5" data-breakdown>
          <p className="text-foreground font-medium">Context window</p>
          <p>{empty}</p>
          {ready ? <p>Compact and Clear: {ready}</p> : null}
        </div>
      )
    }
    const rows = describe(context)
    return (
      <div id={id} role="dialog" aria-label="Context window" className="space-y-1.5" data-breakdown>
        <p className="text-foreground font-medium">Context window</p>
        {context.window ? <Bar context={context} wide /> : null}
        <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5">
          {rows.map(([term, said]) => (
            <div key={term} className="contents">
              <dt className="text-foreground">{term}</dt>
              <dd className="min-w-0">{said}</dd>
            </div>
          ))}
        </dl>
        <p>{NO_SPLIT}</p>
        {ready ? <p>Compact and Clear: {ready}</p> : <p>{COMPACT_MEANS} {CLEAR_MEANS}</p>}
      </div>
    )
  }

  type ContextLineProps = {
    children?: ReactNode
    context: C | null
    ready: string | null
    onCommand: (which: Command) => boolean
    /** The server's answer to the last press, when it did not type it. */
    answer?: { which: Command; ok: boolean; why?: string; at: number } | null
    armedMs?: number
  }

  return function ContextLine(props: ContextLineProps) {
    const { context, ready } = props
    const { open, setOpen, armed, setArmed, panel, trigger, box, message, press } = useContextControls(props, program, CLEAR_ARMED)
    const words = context ? contextWords(context) : null
    return (
      <div ref={box} className="@container relative border-t text-[11px]" data-context-line data-ready={ready ? 'no' : 'yes'}>
        {open ? (
          <div className="bg-popover text-popover-foreground text-muted-foreground absolute right-2 bottom-full left-2 z-10 mb-1 max-h-[70vh] overflow-auto rounded-md border p-2 text-[11px] shadow-md @[420px]:left-auto @[420px]:w-[400px]">
            <Breakdown context={context} ready={ready} id={panel} />
          </div>
        ) : null}
        <div className="flex h-6 items-center gap-1.5 px-2">
          {message ? (
            <span className="text-foreground min-w-0 flex-1 truncate" role="status" title={message} data-context-said>
              {message}
            </span>
          ) : (
            <button
              ref={trigger}
              type="button"
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center gap-1.5 rounded-sm text-left outline-none focus-visible:ring-2"
              aria-expanded={open}
              aria-controls={panel}
              title={words ? `${words.title}. Press for the breakdown.` : 'Context: nothing sent yet. Press for the breakdown.'}
              onClick={() => setOpen((was) => !was)}
              data-context-trigger
            >
              <span className="text-foreground shrink-0">Context</span>
              {context && context.tokens !== null && context.window ? <Bar context={context} /> : null}
              <span className="shrink-0 tabular-nums" data-context-percent>
                {words?.warning ?? (context?.tokens != null ? (context.window ? words!.percent : `${tokensSaid(context.tokens)} tokens`) : 'nothing sent yet')}
              </span>
              {context && context.tokens !== null && context.window ? (
                <span className="hidden min-w-0 truncate tabular-nums @[300px]:inline">{`${context.afterCompact ? '≈' : ''}${tokensSaid(context.tokens)} / ${tokensSaid(context.window)}`}</span>
              ) : null}
              {context?.model ? <span className="hidden truncate @[420px]:inline">· {context.model.name}</span> : null}
              {context?.cost ? <span className="hidden shrink-0 tabular-nums @[480px]:inline">· {costSaid(context.cost.usd)}{context.cost.live ? '' : ' (last stop)'}</span> : null}
              {context?.compacted ? (
                <span className="hidden shrink-0 @[540px]:inline" data-compacted>
                  · compacted{context.compacted.times > 1 ? ` ${context.compacted.times}×` : ''}
                </span>
              ) : null}
            </button>
          )}
          {props.children}
          <span className="flex shrink-0 gap-1" title={ready ?? undefined}>
            <Button
              size="sm"
              variant="outline"
              className="h-5 px-1.5 text-[11px] aria-disabled:opacity-50"
              aria-disabled={ready ? true : undefined}
              title={ready ? `Compact waits: ${ready}` : COMPACT_MEANS}
              onClick={() => press('compact')}
              data-command="compact"
            >
              Compact
            </Button>
            <Button
              size="sm"
              variant={armed ? 'destructive' : 'outline'}
              className="h-5 px-1.5 text-[11px] aria-disabled:opacity-50"
              aria-disabled={ready ? true : undefined}
              aria-pressed={armed || undefined}
              title={ready ? `Clear waits: ${ready}` : armed ? CLEAR_ARMED : CLEAR_MEANS}
              onClick={() => press('clear')}
              onBlur={() => setArmed(false)}
              data-command="clear"
            >
              {armed ? 'Clear: sure?' : 'Clear'}
            </Button>
          </span>
        </div>
      </div>
    )
  }
}

/** Token counts reported for the most recent request or answer. */
export function requestRows(context: {
  model?: { name: string; id: string } | null
  split?: { input: number; cacheRead: number; cacheWrite: number; output: number } | null
  afterCompact?: boolean
}, label: string, after: string) {
  const rows: [string, string][] = []
  const number = (value: number) => value.toLocaleString('en-US')
  if (context.model) rows.push(['Model', `${context.model.name} (${context.model.id})`])
  if (context.split) {
    rows.push([label, `new input ${number(context.split.input)} · read from the cache ${number(context.split.cacheRead)} · written to the cache ${number(context.split.cacheWrite)} · output ${number(context.split.output)}`])
  } else if (context.afterCompact) {
    rows.push([label, after])
  }
  return rows
}

export function inUse(context: FooterContext, percent: string, empty: string) {
  const number = (value: number) => value.toLocaleString('en-US')
  return context.tokens === null ? empty : `${context.afterCompact ? 'about ' : ''}${number(context.tokens)} of ${number(context.window)} tokens (${percent})`
}

export function compactionRow(compacted: {
  times: number
  last: { trigger: string; at: number | null; before: number | null; after: number | null }
} | null | undefined, tokensSaid: (tokens: number) => string, empty: string): [string, string] {
  const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return ['Compacted', compacted
      ? `${compacted.times === 1 ? 'once' : `${compacted.times} times`} — last ${compacted.last.trigger === 'manual' ? 'by /compact' : 'by itself'}${compacted.last.at ? ` at ${clock(compacted.last.at)}` : ''}${compacted.last.before !== null && compacted.last.after !== null ? `, ${tokensSaid(compacted.last.before)} → ${tokensSaid(compacted.last.after)}` : ''}`
    : empty]
}
