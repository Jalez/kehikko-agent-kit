import { LAND_WITHIN_MS, NOT_OPENED } from './session-view.js';
import { spaceHereCommand, spaceHereEmpty } from './space-here.js';
/** The words for a program called `program` whose command is `command`, as a person reads them. */
export function hereWords(program, commandOrPrefix) {
    const prefix = commandOrPrefix === '/' || commandOrPrefix === '$' ? commandOrPrefix : null;
    const command = prefix ? spaceHereCommand(prefix) : commandOrPrefix;
    return {
        HERE_COMMAND: command,
        NONE_CONNECTED: prefix ? spaceHereEmpty(program, prefix)
            : `No conversation is connected to this space. Type ${command} in the ${program} conversation you want here.`,
        STARTED_HERE: `A new ${program} conversation: it becomes this space’s own once you say something in it. For one started elsewhere, type ${command} in it.`,
        disconnectedLine: (title) => `Disconnected ${title ? `“${cut(title, 40)}” ` : 'the conversation '}from this space — it is kept, and typing ${command} in it connects it here again.`,
    };
}
/** The chooser: the View menu's switch. Its id is the one the View switch always had. */
export const VIEW = 'conversation';
/** A chooser option: start a new conversation here. */
export const NEW = 'new-conversation';
/** A chooser option: take the conversation on screen off this space's list. Not confirmed: it is kept, and can be connected again. */
export const DISCONNECT = 'disconnect-conversation';
/** A Run: the conversation on screen becomes this space's own. */
export const MAKE_OWN = 'make-own';
/** The switch's value while what is on screen is a new conversation that is not connected yet. */
export const NOT_CONNECTED = 'not-connected';
/** A Run for the one on screen: show what its hooks last told it (its place, the modules around it). */
export const TOLD = 'told';
export const TOLD_LABEL = 'What this conversation was told';
/**
 * The project's setting: wake a conversation a restart cut off mid-turn, and tell it so (the module's
 * `recover`). A toggle that says nothing about agents, so only a person can press it.
 */
export const RESUME = 'resume-cut-off';
export const RESUME_LABEL = 'Resume conversations cut off by a restart';
/** The setting's toggle, for the View menu; nothing while the setting is not known. */
export function resumeToggle(checked) {
    return checked === null ? [] : [{ kind: 'toggle', id: RESUME, label: RESUME_LABEL, icon: 'refresh', checked }];
}
/** The protocol's limits (`HEADER_LABEL`, `HEADER_OPTIONS`, `HEADER_OPTION_DETAIL`). */
const LABEL = 48;
const OPTIONS = 64;
const DETAIL = 64;
export const OWN_GROUP = 'This space’s conversation';
export const OTHERS_GROUP = 'Other conversations here';
export const NEW_LABEL = 'New conversation';
export const DISCONNECT_LABEL = 'Disconnect this conversation';
export const MAKE_OWN_LABEL = 'Make this the space’s own';
/** What a conversation with no title yet is called. */
export const UNTITLED = 'No prompt yet';
const cut = (text, most) => (text.length > most ? `${text.slice(0, Math.max(1, most - 1)).trimEnd()}…` : text);
/** The conversations connected here that this computer can open: the own one first, then the most recently active. */
export function connected(listing) {
    if (!listing)
        return [];
    const here = listing.sessions.filter((one) => !one.missing);
    const own = here.find((one) => one.id === listing.own);
    const rest = here.filter((one) => one !== own).sort((a, b) => (b.lastActive ?? 0) - (a.lastActive ?? 0));
    return own ? [own, ...rest] : rest;
}
/** What a conversation is doing, in words: working, needs you, finished — or idle when it has not said. */
export function stateWord(state) {
    return state ? MARKS[state].word : 'idle';
}
/** The chooser's label: the conversation on screen, by its title, cut to the protocol's 48 characters. */
export function chooserLabel(title) {
    return cut(`Conversation: ${title || UNTITLED}`, LABEL);
}
/**
 * One conversation's second line: what it is doing, when it was last active, and "(running
 * elsewhere)" when another process has it.
 */
export function optionDetail(row, now) {
    const when = row.lastActive ? ago(row.lastActive, now) : '';
    /* Another process has it: one this module only looks at (a background session, a copy), or one it is not running at all. */
    const away = row.as || (row.elsewhere && !row.running) ? '(running elsewhere)' : '';
    return cut([stateWord(row.attention ? 'needs-you' : row.state), when, away].filter(Boolean).join(' · '), DETAIL);
}
/**
 * The header: the chooser over this place's conversations and, for the one on screen, the runs beside
 * it. Nothing at all while nothing is connected and a new conversation is on screen: the footer (or
 * the bar) says so.
 */
export function viewHeader(o) {
    if (!o.rows.length && o.viewing === null)
        return [];
    /* One option is kept for New, and one for what is on screen: past the limit it
       takes the last row's place, and when it is not connected, an option of its own. */
    const room = OPTIONS - 2;
    const viewed = o.rows.find((one) => one.id === o.viewing);
    const first = o.rows.slice(0, room);
    const shown = viewed && !first.includes(viewed) ? [...first.slice(0, -1), viewed] : first;
    const on = o.viewing !== null && shown.some((one) => one.id === o.viewing);
    const isOwn = (row) => o.own !== undefined && o.own !== null && o.own === row.id;
    const detail = (row) => optionDetail(row.id === o.viewing && o.viewingElsewhere && !row.as ? { ...row, as: 'background' } : row, o.now);
    const options = [
        ...shown.filter(isOwn).map((row) => ({ ...o.optionAction?.(row), id: row.id, label: cut(row.customName || row.label || UNTITLED, LABEL), group: OWN_GROUP, detail: detail(row) })),
        ...shown.filter((row) => !isOwn(row)).map((row) => ({ ...o.optionAction?.(row), id: row.id, label: cut(row.customName || row.label || UNTITLED, LABEL), group: OTHERS_GROUP, detail: detail(row) })),
    ];
    /* A switch's value is one of its options. What is on screen and not connected — a new one, a moment
       before it is — is an option too, under the heading it will be filed under. */
    if (o.choosing && o.viewing === null) {
        options.push({ id: NOT_CONNECTED, label: 'Choose a conversation' });
    }
    else if (!on) {
        const hasOwn = shown.some(isOwn);
        options.push({
            id: o.viewing ?? NOT_CONNECTED,
            label: cut(o.viewing === null ? NEW_LABEL : o.viewingLabel || UNTITLED, LABEL),
            group: hasOwn ? OTHERS_GROUP : OWN_GROUP,
            detail: o.viewing === null ? 'new · joins this space once you say something' : 'not connected to this space',
        });
        options.sort((a, b) => Number(b.group === OWN_GROUP) - Number(a.group === OWN_GROUP));
    }
    if (o.viewing !== null || o.choosing)
        options.push({ id: NEW, label: NEW_LABEL });
    const title = on ? viewed.customName || viewed.label : o.viewing === null ? (o.choosing ? 'Choose a conversation' : NEW_LABEL) : o.viewingLabel || '';
    const items = [{ kind: 'switch', id: VIEW, label: chooserLabel(title), icon: 'list', options, value: on ? o.viewing : (o.viewing ?? NOT_CONNECTED) }];
    if (on) {
        if (o.own !== undefined && o.own !== o.viewing)
            items.push({ kind: 'run', id: MAKE_OWN, label: MAKE_OWN_LABEL, icon: 'check' });
        /* What its hooks told it, on screen as plain text. A person's look; not for agents. */
        items.push({ kind: 'run', id: TOLD, label: TOLD_LABEL, icon: 'scroll-text' });
    }
    return items;
}
export function showStep(show, actedOn, listing, isNews) {
    if (!show || !isNews(show, actedOn))
        return { do: 'none' };
    if (show.subject !== 'agent-session')
        return { do: 'not-here' };
    if (!listing)
        return { do: 'wait' };
    return !Object.hasOwn(listing.homes ?? {}, show.id) && connected(listing).some((one) => one.id === show.id) ? { do: 'switch', session: show.id } : { do: 'not-here' };
}
/**
 * The conversation an Inbox item of this module is about, from the item's id as `activityRows` and
 * `recordRows` in the module's live.ts write it: the session itself, `cut-off:<session>`, `resumed:<session>`,
 * `<session>:decision[:id]`, `<session>:refused` or `<session>:agent:<agent>`. What the host’s opened message (protocol 2.35.0) is turned into: that
 * conversation put on screen, which is the person looking at it (`saw` in the module's live.ts).
 */
export function itemSession(item) {
    const bare = item.replace(/^(?:cut-off|resumed):/, '').replace(/:(?:decision(?::[^:]+)?|refused|agent:.*)$/, '');
    return bare.length > 0 && !bare.includes(':') ? bare : null;
}
/**
 * Whether an item's question is drawn by the program NOW, at the foot of its screen (protocol 2.120.0,
 * Go to it): the session's own item while it waits for the person (a permission dialog). A decision or
 * a refused action (`:decision`, `:refused`) was asked in the agent's reply, further up: it is searched for.
 */
export const asksLive = (item) => itemSession(item) === item;
/** How long Go to it waits for its conversation to be on screen, in ms, and what it says when it did not come: the agent kit's (`page/session-view`). */
export { LAND_WITHIN_MS, NOT_OPENED };
/**
 * One look while Go to it waits for its conversation (protocol 2.120.0): `landed` is what the view on
 * screen did (`landOn`), null while the conversation is not on screen yet. Null back is "look again";
 * past `LAND_WITHIN_MS` with nothing landed it is `none`, said, and never cleared by the host.
 */
export function landingStep(landed, waited) {
    if (landed)
        return landed.landed === 'question' ? { landed: 'question' } : { landed: 'conversation', why: landed.why };
    return waited < LAND_WITHIN_MS ? null : { landed: 'none', why: NOT_OPENED };
}
/** How a conversation's state is marked, in words and a glyph. */
export const MARKS = {
    working: { glyph: '●', word: 'working', colour: 'text-muted-foreground' },
    'needs-you': { glyph: '◆', word: 'needs you', colour: 'text-needs-you' },
    finished: { glyph: '○', word: 'finished', colour: 'text-done' },
};
/** The mark's `title`: the word, and since when. */
export function since(state, at, now) {
    const when = at ? ago(at, now) : '';
    return when && when !== 'just now' ? `${MARKS[state].word} · ${when}` : MARKS[state].word;
}
/** When something last happened, in the fewest words that are still true. */
export function ago(at, now) {
    if (at === null)
        return '';
    const seconds = Math.max(0, Math.round((now - at) / 1000));
    if (seconds < 60)
        return 'just now';
    const minutes = Math.round(seconds / 60);
    if (minutes < 60)
        return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24)
        return `${hours} h ago`;
    const days = Math.round(hours / 24);
    if (days < 30)
        return `${days} d ago`;
    return new Date(at).toISOString().slice(0, 10);
}
/** Bind an option to its project and space without sending the path to the host. */
export async function conversationScope(projectPath, key) {
    const data = new TextEncoder().encode(JSON.stringify([projectPath, key]));
    const bytes = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
}
