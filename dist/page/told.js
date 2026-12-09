import { createElement as h } from 'react';
/** When a note was told, as a person reads it beside it: `14:05`. */
const clock = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
/** The whole of it as one text: the full notes, then each change under the time it was told. */
export function toldText(told) {
    const parts = [`Told at its start (${clock(told.start.at)}):`, told.start.text];
    for (const change of told.changes)
        parts.push('', `Told at a prompt (${clock(change.at)}):`, change.text);
    return parts.join('\n');
}
export const TOLD_NOTHING = 'Nothing was kept of what this conversation was told: it was started outside this kehikko, or before this module kept it. It is told again at its next start.';
/** The panel over the terminal: the text, and a way to close it. `told` undefined: still being read. */
export function ToldPanel({ told, error, onClose, Button }) {
    const body = error ? error : told === undefined ? 'Reading…' : told === null ? TOLD_NOTHING : toldText(told);
    return h('div', { className: 'bg-background absolute inset-0 z-20 flex min-h-0 flex-col', role: 'dialog', 'aria-label': 'What this conversation was told', 'data-told': true }, h('div', { className: 'flex items-center gap-2 border-b px-2 py-1 text-xs' }, h('span', { className: 'min-w-0 flex-1 font-medium' }, 'What this conversation was told'), h(Button, { size: 'sm', variant: 'outline', className: 'h-6 shrink-0 px-2 text-xs', 'data-told-close': true, onClick: onClose }, 'Close')), h('pre', { className: 'min-h-0 flex-1 overflow-auto p-2 text-[11px] leading-snug whitespace-pre-wrap break-words', 'data-told-text': true }, body));
}
