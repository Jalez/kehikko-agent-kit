/** @jsxRuntime classic */
/** @jsx React.createElement */
import * as React from 'react';
import { useContextControls } from './context-controls.js';
/** One accessible meter and command pair. Each program explains its own accounting. */
export function contextLine({ Button, program, empty, describe, tick = context => context.compactAt, percentOf, contextWords, tokensSaid, costSaid, CLEAR_ARMED, NO_SPLIT, COMPACT_MEANS, CLEAR_MEANS, }) {
    function Bar({ context, wide = false }) {
        const pct = context.percent ?? 0;
        const at = percentOf(tick(context), context.window);
        return (React.createElement("span", { "aria-hidden": true, className: `bg-muted relative inline-block shrink-0 overflow-hidden rounded-full align-middle ${wide ? 'h-2 w-full' : 'h-1.5 w-12'}`, "data-meter-bar": pct },
            React.createElement("span", { className: `absolute inset-y-0 left-0 rounded-full ${context.soon ? 'bg-[var(--needs-you)]' : 'bg-foreground/60'}`, style: { width: `${pct}%` } }),
            React.createElement("span", { className: "bg-foreground/50 absolute inset-y-0 w-px", style: { left: `${at}%` } })));
    }
    function Breakdown({ context, ready, id }) {
        if (!context) {
            return (React.createElement("div", { id: id, role: "dialog", "aria-label": "Context window", className: "space-y-1.5", "data-breakdown": true },
                React.createElement("p", { className: "text-foreground font-medium" }, "Context window"),
                React.createElement("p", null, empty),
                ready ? React.createElement("p", null,
                    "Compact and Clear: ",
                    ready) : null));
        }
        const rows = describe(context);
        return (React.createElement("div", { id: id, role: "dialog", "aria-label": "Context window", className: "space-y-1.5", "data-breakdown": true },
            React.createElement("p", { className: "text-foreground font-medium" }, "Context window"),
            context.window ? React.createElement(Bar, { context: context, wide: true }) : null,
            React.createElement("dl", { className: "grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5" }, rows.map(([term, said]) => (React.createElement("div", { key: term, className: "contents" },
                React.createElement("dt", { className: "text-foreground" }, term),
                React.createElement("dd", { className: "min-w-0" }, said))))),
            React.createElement("p", null, NO_SPLIT),
            ready ? React.createElement("p", null,
                "Compact and Clear: ",
                ready) : React.createElement("p", null,
                COMPACT_MEANS,
                " ",
                CLEAR_MEANS)));
    }
    return function ContextLine(props) {
        const { context, ready } = props;
        const { open, setOpen, armed, setArmed, panel, trigger, box, message, press } = useContextControls(props, program, CLEAR_ARMED);
        const words = context ? contextWords(context) : null;
        return (React.createElement("div", { ref: box, className: "@container relative border-t text-[11px]", "data-context-line": true, "data-ready": ready ? 'no' : 'yes' },
            open ? (React.createElement("div", { className: "bg-popover text-popover-foreground text-muted-foreground absolute right-2 bottom-full left-2 z-10 mb-1 max-h-[70vh] overflow-auto rounded-md border p-2 text-[11px] shadow-md @[420px]:left-auto @[420px]:w-[400px]" },
                React.createElement(Breakdown, { context: context, ready: ready, id: panel }))) : null,
            React.createElement("div", { className: "flex h-6 items-center gap-1.5 px-2" },
                message ? (React.createElement("span", { className: "text-foreground min-w-0 flex-1 truncate", role: "status", title: message, "data-context-said": true }, message)) : (React.createElement("button", { ref: trigger, type: "button", className: "text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center gap-1.5 rounded-sm text-left outline-none focus-visible:ring-2", "aria-expanded": open, "aria-controls": panel, title: words ? `${words.title}. Press for the breakdown.` : 'Context: nothing sent yet. Press for the breakdown.', onClick: () => setOpen((was) => !was), "data-context-trigger": true },
                    React.createElement("span", { className: "text-foreground shrink-0" }, "Context"),
                    context && context.tokens !== null && context.window ? React.createElement(Bar, { context: context }) : null,
                    React.createElement("span", { className: "shrink-0 tabular-nums", "data-context-percent": true }, words?.warning ?? (context?.tokens != null ? (context.window ? words.percent : `${tokensSaid(context.tokens)} tokens`) : 'nothing sent yet')),
                    context && context.tokens !== null && context.window ? (React.createElement("span", { className: "hidden min-w-0 truncate tabular-nums @[300px]:inline" }, `${context.afterCompact ? '≈' : ''}${tokensSaid(context.tokens)} / ${tokensSaid(context.window)}`)) : null,
                    context?.model ? React.createElement("span", { className: "hidden truncate @[420px]:inline" },
                        "\u00B7 ",
                        context.model.name) : null,
                    context?.cost ? React.createElement("span", { className: "hidden shrink-0 tabular-nums @[480px]:inline" },
                        "\u00B7 ",
                        costSaid(context.cost.usd),
                        context.cost.live ? '' : ' (last stop)') : null,
                    context?.compacted ? (React.createElement("span", { className: "hidden shrink-0 @[540px]:inline", "data-compacted": true },
                        "\u00B7 compacted",
                        context.compacted.times > 1 ? ` ${context.compacted.times}×` : '')) : null)),
                props.children,
                React.createElement("span", { className: "flex shrink-0 gap-1", title: ready ?? undefined },
                    React.createElement(Button, { size: "sm", variant: "outline", className: "h-5 px-1.5 text-[11px] aria-disabled:opacity-50", "aria-disabled": ready ? true : undefined, title: ready ? `Compact waits: ${ready}` : COMPACT_MEANS, onClick: () => press('compact'), "data-command": "compact" }, "Compact"),
                    React.createElement(Button, { size: "sm", variant: armed ? 'destructive' : 'outline', className: "h-5 px-1.5 text-[11px] aria-disabled:opacity-50", "aria-disabled": ready ? true : undefined, "aria-pressed": armed || undefined, title: ready ? `Clear waits: ${ready}` : armed ? CLEAR_ARMED : CLEAR_MEANS, onClick: () => press('clear'), onBlur: () => setArmed(false), "data-command": "clear" }, armed ? 'Clear: sure?' : 'Clear')))));
    };
}
/** Token counts reported for the most recent request or answer. */
export function requestRows(context, label, after) {
    const rows = [];
    const number = (value) => value.toLocaleString('en-US');
    if (context.model)
        rows.push(['Model', `${context.model.name} (${context.model.id})`]);
    if (context.split) {
        rows.push([label, `new input ${number(context.split.input)} · read from the cache ${number(context.split.cacheRead)} · written to the cache ${number(context.split.cacheWrite)} · output ${number(context.split.output)}`]);
    }
    else if (context.afterCompact) {
        rows.push([label, after]);
    }
    return rows;
}
export function inUse(context, percent, empty) {
    const number = (value) => value.toLocaleString('en-US');
    return context.tokens === null ? empty : `${context.afterCompact ? 'about ' : ''}${number(context.tokens)} of ${number(context.window)} tokens (${percent})`;
}
export function compactionRow(compacted, tokensSaid, empty) {
    const clock = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return ['Compacted', compacted
            ? `${compacted.times === 1 ? 'once' : `${compacted.times} times`} — last ${compacted.last.trigger === 'manual' ? 'by /compact' : 'by itself'}${compacted.last.at ? ` at ${clock(compacted.last.at)}` : ''}${compacted.last.before !== null && compacted.last.after !== null ? `, ${tokensSaid(compacted.last.before)} → ${tokensSaid(compacted.last.after)}` : ''}`
            : empty];
}
