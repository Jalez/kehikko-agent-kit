import { createElement as h, useState } from 'react';
/** A refusal at confirmation can mean the server now has a different question. */
export function deletionFor(at, remove, refresh) {
    return async (session, confirm, reviewed) => {
        if (!at || !remove)
            return { outcome: 'refused', why: 'No conversation to delete.' };
        const answer = await remove(at.projectPath, at.key, session, confirm, confirm ? reviewed : undefined);
        if (confirm || answer.outcome === 'deleted')
            refresh();
        return answer;
    };
}
/** The strip's line, word for word. */
export function othersLine(n) {
    return `This space has ${n} other conversation${n === 1 ? '' : 's'} besides its own. It opens its own; delete the ones you no longer need.`;
}
const button = (Button, props, label) => h(Button, { size: 'sm', variant: 'outline', className: `h-6 shrink-0 px-2 text-xs ${props.className ?? ''}`, title: props.title, onClick: props.onClick, ...(props.data ? { [props.data]: true } : {}) }, label);
export function OthersHere({ others, Button, ask, onOpen }) {
    const [open, setOpen] = useState(false);
    // The text and its exact review travel together. A late reply cannot replace only the snapshot.
    const [asking, setAsking] = useState(null);
    const [said, setSaid] = useState(null);
    if (!others.length && !said)
        return null;
    const press = (session, confirm) => void ask(session, confirm, confirm && asking?.session === session ? asking.reviewed : undefined).then((answer) => {
        if (answer.outcome === 'ask')
            return setAsking({ session, lost: answer.lost, reviewed: answer.reviewed });
        setAsking(null);
        setSaid(answer.outcome === 'deleted' ? answer.said : answer.why);
    }, (error) => {
        setAsking(null);
        setSaid(`Could not delete it: ${error instanceof Error ? error.message : String(error)}`);
    });
    return h('div', { className: 'border-b px-2 py-1 text-[11px]', role: 'region', 'aria-label': 'Other conversations here', 'data-others-here': true }, h('div', { className: 'flex items-center gap-2' }, h('span', { className: 'text-muted-foreground min-w-0 flex-1' }, others.length ? othersLine(others.length) : ''), others.length ? button(Button, { title: open ? 'Hide them' : 'Show them', onClick: () => setOpen(!open), data: 'data-others-toggle' }, open ? 'Hide' : 'Show') : null), said ? h('p', { className: 'text-foreground mt-1', role: 'status', 'data-others-said': true }, said) : null, open
        ? h('ul', { className: 'mt-1 flex flex-col gap-1' }, ...others.map((one) => h('li', { key: one.id, className: 'flex flex-col gap-1', 'data-other': one.id }, h('div', { className: 'flex items-center gap-2' }, h('span', { className: 'min-w-0 flex-1 truncate' }, onOpen ? h('button', { type: 'button', className: 'text-foreground hover:underline', onClick: () => onOpen(one.id) }, one.title || 'No prompt yet') : h('span', { className: 'text-foreground' }, one.title || 'No prompt yet'), h('span', { className: 'text-muted-foreground' }, ` — ${one.detail}`)), one.busy
            ? h('span', { className: 'text-muted-foreground shrink-0', 'data-delete-refused': true }, one.busy)
            : button(Button, { title: 'Delete this conversation', onClick: () => press(one.id, false), data: 'data-delete-other' }, 'Delete')), asking?.session === one.id
            ? h('div', { className: 'flex items-center gap-2 pl-2', role: 'alertdialog', 'aria-label': 'Delete this conversation?', 'data-delete-confirm': true }, h('span', { className: 'text-foreground min-w-0 flex-1' }, asking.lost), button(Button, { title: 'Delete it', onClick: () => press(one.id, true), data: 'data-delete-yes' }, 'Delete'), button(Button, { title: 'Keep it', onClick: () => setAsking(null), data: 'data-delete-no' }, 'Keep'))
            : null)))
        : null);
}
