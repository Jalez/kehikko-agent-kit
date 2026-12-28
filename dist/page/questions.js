/** @jsxRuntime classic */
/** @jsx React.createElement */
import * as React from 'react';
import { useLayoutEffect, useRef, useState } from 'react';
function age(since) {
    if (!since || since > Date.now())
        return '';
    const minutes = Math.floor((Date.now() - since) / 60000);
    if (minutes < 1)
        return 'Just now';
    if (minutes < 60)
        return minutes + ' min ago';
    if (minutes < 1440)
        return Math.floor(minutes / 60) + ' h ago';
    return Math.floor(minutes / 1440) + ' d ago';
}
export function Questions({ items, session, opened, ready, send }) {
    const prefix = session + ':decision:';
    const pending = items.filter(item => item.state === 'attention' && item.id.startsWith(prefix)
        && (!item.session || item.session === session) && item.question && item.question.to.session === session
        && /^[\w.-]+$/.test(item.id.slice(prefix.length)))
        .sort((a, b) => Number(b.id === opened) - Number(a.id === opened));
    if (!pending.length)
        return null;
    return React.createElement("section", { "aria-label": "Questions for you", className: "max-h-[35vh] shrink-0 overflow-auto border-b px-3 py-2 text-sm" },
        React.createElement("h2", { className: "font-semibold" },
            "Questions for you (",
            pending.length,
            ")"),
        React.createElement("p", { className: "text-muted-foreground text-xs" }, "Older saved questions may be out of date. Check the conversation before replying."),
        pending.map(({ id, question, since }) => React.createElement("article", { key: JSON.stringify([id, since, question?.text, question?.choices]), "aria-current": id === opened, className: "border-t py-2 break-words" },
            React.createElement("p", { className: "font-medium" }, question.text),
            React.createElement("small", null, age(since)),
            React.createElement(Reply, { id: id.slice(prefix.length), question: question, ready: ready, send: send }))));
}
function Reply({ id, question, ready, send }) {
    const [draft, edit] = useState(null);
    const [status, report] = useState('');
    const generation = useRef(0);
    const busy = useRef(false);
    useLayoutEffect(() => {
        return () => { generation.current++; };
    }, [!!send]);
    const text = draft?.trim();
    function submit() {
        if (!ready || !send || busy.current || !text || /[\x00-\x1f\x7f]/.test(text))
            return;
        busy.current = true;
        report('Sending…');
        const finish = (ok) => {
            busy.current = ok;
            report(ok ? 'Reply sent to the terminal.' : 'Reply interrupted. Check the terminal before trying again.');
        };
        // Pasting our own text changes readiness to typing. Only the same mounted
        // question in the same live view may follow that paste with Enter.
        const started = generation.current;
        if (!send('reply ' + id + ' ' + text, () => generation.current === started, finish))
            finish(false);
    }
    return React.createElement("div", { className: "mt-1 flex flex-wrap items-center gap-2" }, draft === null
        ? React.createElement("button", { type: "button", className: "underline", "aria-label": 'Reply to ' + question.text, onClick: () => edit('') }, "Reply")
        : React.createElement(React.Fragment, null,
            question.choices?.map((choice, i) => React.createElement("button", { key: i, type: "button", className: "rounded border px-2 py-1", disabled: busy.current, "aria-pressed": draft === choice, onClick: () => edit(choice) }, choice)),
            React.createElement("input", { autoFocus: true, className: "w-full rounded border bg-transparent px-2 py-1", "aria-label": 'Your reply to ' + question.text, placeholder: "Choose an answer or write your own", value: draft, disabled: busy.current, onChange: e => edit(e.target.value) }),
            React.createElement("button", { type: "button", className: "rounded border px-2 py-1 disabled:opacity-50", disabled: !ready || !send || !text || busy.current || /[\x00-\x1f\x7f]/.test(text), onClick: submit }, "Send reply"),
            (!ready || !send) && !busy.current && React.createElement("small", null, "Wait for the conversation to be ready."),
            React.createElement("span", { role: "status" }, status)));
}
