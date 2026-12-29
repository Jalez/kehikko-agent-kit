import { conversationActions } from '../page/conversation-actions.js';
import { resumeToggle, viewHeader } from '../page/conversations.js';
export const NOW = Date.UTC(2026, 10, 10, 12);
/** Stable tokens let a scenario press the exact options declared in the rows file. */
export function conversationMenu() {
    const changes = [];
    const row = (id, label, state) => ({
        id, label, lastActive: NOW - 5 * 60_000, running: true, ...(state && { state }),
    });
    const rows = [row('a1', 'Write the intro', 'working'), row('b2', 'Fix the build')];
    const actions = conversationActions({
        at: { projectPath: '/project', key: 'space' }, rows,
        api: { async rename(_project, _key, id, label) { changes.push(['edit', id, label]); } },
        async detach(id) { changes.push(['delete', id]); },
        refresh() { },
    }, { current: false }, 'fixture');
    return { rows, actions, changes };
}
export function conversationHeader(viewing) {
    const { rows, actions } = conversationMenu();
    return viewHeader({ rows, own: 'a1', viewing, now: NOW, optionAction: actions.option });
}
/** Exercise the real footer and menu at a fixed time, including provider controls. */
export function conversationRows(footerItems, extra, live) {
    const quiet = { line: null, moved: null, doors: null, ended: null, installFailed: null };
    const header = (viewing) => [
        ...conversationHeader(viewing),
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
/** Exercise the consuming module's actual record policy and storage with its own session ids. */
export function checkConversationRows({ project, target, active, placeKey, assign, attach, detach, note, readPlaces, rename, change, expect, }) {
    const root = { epic: null, parts: [], kehikko: null };
    const key = placeKey(root);
    const elsewhere = placeKey({ ...root, epic: 'elsewhere' });
    expect(assign(project, root, active, { own: true }).ok).toBe(true);
    expect(attach(project, root, active, { label: 'Original' }).ok).toBe(true);
    // Earlier versions listed multiple conversations at one place.
    expect(change(project, places => {
        places.places[key].sessions.push(target);
        places.sessions[target] = { added: new Date().toISOString(), label: 'Original', lastActive: null };
    }, true).ok).toBe(true);
    function read() {
        const result = readPlaces(project);
        if (!result.ok)
            throw new Error(result.error);
        return structuredClone(result.value);
    }
    const before = read();
    expect(rename(project, elsewhere, target, 'Wrong').ok).toBe(false);
    expect(detach(project, elsewhere, target).ok).toBe(false);
    expect(rename(project, key, target, '  Saved name  ').ok).toBe(true);
    note(project, target, { label: 'New automatic title' });
    expect(read().sessions[target]?.customName).toBe('Saved name');
    expect(change(project, places => { places.sessions[target].working = 'busy'; }, true).ok).toBe(true);
    expect(detach(project, key, target).ok).toBe(false);
    expect(change(project, places => {
        delete places.sessions[target].working;
        places.sessions[target].decisions = [{ id: 'one', at: 123, text: 'Ready?', choices: [] }];
    }, true).ok).toBe(true);
    expect(detach(project, key, target).ok).toBe(false);
    expect(change(project, places => {
        delete places.sessions[target].decision;
        delete places.sessions[target].decisions;
    }, true).ok).toBe(true);
    expect(detach(project, key, target).ok).toBe(true);
    expect(rename(project, key, target, 'Stale').ok).toBe(false);
    const after = read();
    expect(after.places[key]?.sessions).toEqual([active]);
    expect(after.places[key]?.own).toBe(active);
    expect(after.places[key]?.current).toBe(before.places[key]?.current);
    expect(after.sessions[active]).toEqual(before.sessions[active]);
    expect(after.sessions[target]?.customName).toBe('Saved name');
}
