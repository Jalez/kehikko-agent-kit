import { contextSpace, kehikkoOf } from './place.js';
/**
 * What the host said, as a place — or null when there is nothing to open:
 * the page has not been greeted, nothing is framing it, or no project is
 * open. A session with no project is a session in no folder, which nobody
 * asked for; a plain terminal falls back to a home shell there, and this does not.
 *
 * The kehikko is named by its `key` whenever the host sends one (protocol
 * 1.1.0), because the key is the same after the project is removed and added
 * again and on another machine, and the `id` is a row number that is not. A
 * host that sends no key is an older one, and the place falls back to the id.
 */
export function standing(host, placeKey) {
    if (host.where !== 'hosted' || !host.projectPath)
        return null;
    /* Filed under the space it stands in, at any depth (the kit's `contextSpace`): never the kehikko, and picks make no other place. */
    const ids = contextSpace(host);
    const named = host.space?.path ?? [];
    const root = ids.length === 0;
    const place = {
        /* The epic and parts a host that reads them is told; none at the root, the project itself. */
        epic: root ? null : host.epic,
        parts: root ? [] : host.parts.filter((part) => part.picked).map((part) => part.id).sort(),
        kehikko: kehikkoOf(host.kehikko),
        space: ids.map((id, at) => (named[at]?.id === id && named[at]?.name ? { id, name: named[at].name } : { id })),
    };
    return {
        ...place,
        projectPath: host.projectPath,
        ...(host.projectId ? { projectId: host.projectId } : {}),
        kehikkoName: host.kehikko?.name ?? '',
        partNames: Object.fromEntries(host.parts.filter((part) => part.picked && part.heading).map((part) => [part.id, part.heading])),
        space: place.space,
        kehikkoId: host.kehikko?.id ?? null,
        key: placeKey(place),
    };
}
/** How many terminal views the page keeps mounted. A view let go is only a viewer: its session runs on. */
export const MOST_VIEWS = 8;
/**
 * A notice as the line a panel draws and the level it draws it at, in the
 * protocol's own format. Null when it cannot be filed: the format files
 * every line under an epic, and a session in a place with no epic, noticed
 * while the canvas is on none, has nothing true to be filed under.
 *
 * It says which of the two it is first, then which session, then where —
 * and nothing about who is speaking: the panel says that itself. Where is
 * the module's `placeWords`, the place in a person's words.
 */
export function noticeLine(placeWords, notice, canvasEpic) {
    const epic = notice.epic ?? canvasEpic;
    if (!epic)
        return null;
    const what = notice.state === 'finished' ? 'Finished' : 'Waiting for you';
    const which = notice.label ? `“${notice.label}”` : 'a session with no prompt yet';
    const where = placeWords(notice);
    return {
        epic,
        /* What it needs, when its turn ended needing the person (protocol 2.55.0), before which session. */
        message: notice.asks ? `${notice.asks} (${which})${where ? ` — ${where}` : ''}` : `${what}: ${which}${where ? ` — ${where}` : ''}`,
        level: notice.state === 'finished' && !notice.asks ? 'done' : 'attention',
        /* Where a press on this line goes (protocol 1.4.0): the session's own epic, the parts' ids and the
           kehikko's key. Only for a session that has an epic of its own; more parts than a place may hold
           are left out, so that a press goes to the epic rather than to a cut-down selection. */
        ...(notice.epic
            ? {
                place: {
                    epic: notice.epic,
                    ...(notice.partIds?.length && notice.partIds.length <= 16 ? { parts: notice.partIds } : {}),
                    ...(notice.kehikkoKey ? { kehikko: notice.kehikkoKey } : {}),
                },
            }
            : {}),
    };
}
/**
 * The word beside a session opened in a way a person should know, and what it means; null when it was opened plainly.
 * What is the module's is passed in: where another process has it, in words (`where`), what opening a copy means
 * (`copyMeans`) and the word for folders left out (`leftOut`).
 */
export function standingWords(how, program, now, words) {
    if (how?.background) {
        return { word: 'background', means: `Attached to ${words.where(how.background, now)}: no second process was started, and Remote Control is where it was. Closing this view leaves the session running.` };
    }
    if (how?.copyOf) {
        return { word: 'also open', means: `Opened here while another ${program} process has it (${words.where(how.copyOf, now)}). ${words.copyMeans}` };
    }
    if (how?.unchecked) {
        return {
            word: 'unchecked',
            means: how.unchecked === 'too-old'
                ? `Resumed without checking whether it is already open somewhere else: this ${program} cannot be asked. Update it to have that checked.`
                : `Resumed without checking whether it is already open somewhere else: which process holds it could not be asked.`,
        };
    }
    if (how?.leftOut?.length)
        return { word: words.leftOut, means: `Not given to this session: ${how.leftOut.join(' ')}` };
    return null;
}
