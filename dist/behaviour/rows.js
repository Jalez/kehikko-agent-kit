import { resumeToggle, viewHeader } from '../page/conversations.js';
export const NOW = Date.UTC(2026, 10, 10, 12);
/** Exercise the real footer and menu at a fixed time, including provider controls. */
export function conversationRows(footerItems, extra, live) {
    const row = (id, label, state) => ({
        id, label, lastActive: NOW - 5 * 60_000, running: true, ...(state && { state }),
    });
    const quiet = { line: null, moved: null, doors: null, ended: null, installFailed: null };
    const header = (viewing) => [
        ...viewHeader({ rows: [row('a1', 'Write the intro', 'working'), row('b2', 'Fix the build')], own: 'a1', viewing, now: NOW }),
        ...resumeToggle(true),
        ...extra,
    ];
    return [
        {
            name: 'a conversation on screen, live',
            header: header('a1'),
            footer: footerItems({ ...quiet, session: { state: 'working', label: 'Write the intro', how: null }, line: live }),
            state: true,
        },
        {
            name: 'a new conversation, not connected yet',
            header: header(null),
            footer: footerItems({ ...quiet, session: { state: null, label: '', how: null }, unconnected: { copy: true, copied: null, started: true } }),
            state: true,
        },
        {
            name: 'the session ended, its folder renamed',
            header: header('b2'),
            footer: footerItems({ ...quiet, session: { state: null, label: 'Fix the build', how: null }, moved: { to: '/p/new', notMoved: null, working: false, canRestart: true }, ended: { why: 'The session ended.' } }),
            state: true,
        },
        {
            name: 'nothing connected, the program missing',
            header: [],
            footer: footerItems({ ...quiet, installFailed: { failed: 'exit 1', log: false } }),
            state: true,
        },
    ];
}
