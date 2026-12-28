/**
 * Deleting one of a place's other conversations — one that is not the place's own — the same in every agent
 * module. The page's Delete beside each extra (`page/others-here`) asks this twice:
 *
 *  1. without `confirm`: nothing is changed, and the answer says what would be lost, in words, for the one
 *     confirmation the page asks (`outcome: 'ask'`);
 *  2. with `confirm: true`: it is taken off every place's list (the module's disconnect: it is never filed
 *     anywhere by itself again), and then the program's own record of it is deleted if the program's command line
 *     can (`forget`). What the program cannot delete is said, by where it is on disk.
 *
 * Refused, and nothing changed, while it is working or waiting on the person (a permission prompt, a question, a
 * decision it asked for): that is work going on, and deleting it would lose it. Also refused for the place's own
 * (Disconnect is for that one), and for a conversation the place does not list.
 *
 * Pure but for the module's port: what is running, the record and the program are the module's.
 */
const quoted = (title) => (title ? `“${title.length > 60 ? `${title.slice(0, 59).trimEnd()}…` : title}”` : 'this conversation');
/** What would be lost, in one paragraph: the conversation by name, its place in the list, and the program's record. */
export function lostWords(program, title, would) {
    const kept = would.left.length
        ? ` ${program} cannot delete it from its command line, so its record stays on disk: ${would.left.join(', ')}.`
        : '';
    const gone = would.removed.length ? ` ${would.removed.join(' and ')} ${would.removed.length === 1 ? 'is' : 'are'} deleted.` : '';
    return `Delete ${quoted(title)}? It leaves this space and is not filed anywhere again.${gone}${kept}`;
}
export async function deleteExtra(port, asked) {
    const { projectPath, key, session } = asked;
    const unlisted = { outcome: 'refused', why: 'This space does not list that conversation.' };
    if (!port.place(projectPath, key)?.sessions.includes(session))
        return unlisted;
    const title = await port.title(projectPath, session);
    // The conversation may have moved or become the space's own while resolving its title.
    const place = port.place(projectPath, key);
    if (!place?.sessions.includes(session))
        return unlisted;
    if (place.own === session)
        return { outcome: 'refused', why: `${quoted(title)} is this space’s own conversation: disconnect it instead.` };
    const doing = port.doing(projectPath, session);
    if (doing === 'working')
        return { outcome: 'refused', why: `${quoted(title)} is working. Delete it once it has finished.` };
    if (doing === 'needs-you' || port.decisionWaiting(projectPath, session)) {
        return { outcome: 'refused', why: `${quoted(title)} is waiting for you. Answer it, or let it finish, before deleting it.` };
    }
    if (!asked.confirm)
        return { outcome: 'ask', lost: lostWords(port.program, title, await port.wouldForget(projectPath, session)) };
    const off = port.disconnect(projectPath, session);
    if (!off.ok)
        return { outcome: 'refused', why: off.error };
    const done = await port.forget(projectPath, session).catch((error) => ({ removed: [], left: [`(${error instanceof Error ? error.message : String(error)})`] }));
    const gone = done.removed.length ? ` ${done.removed.join(' and ')} deleted.` : '';
    const left = done.left.length ? ` Left on disk: ${done.left.join(', ')}.` : '';
    return { outcome: 'deleted', said: `Deleted ${quoted(title)} from this space.${gone}${left}` };
}
