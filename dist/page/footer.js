/**
 * The footer the host draws for an agent module (its declared footer, protocol 2.38.0): the same things the
 * module's own bottom rows say — the context meter, the model, Compact and Clear, and the one-line
 * notes along the bottom (folder renamed, the kehikko's modules changed, the session ended, the install
 * did not finish) — as items, from the same state.
 *
 * Declared only when the host says it draws a footer (`drawsFooter === true`); with any other host
 * the page draws its own rows exactly as before. The module owns every bit of state: the host draws the
 * latest list and reports a press, and the page declares the footer again after it. Pure, so that what
 * is declared is what is tested.
 *
 * The same in every agent module; what differs is handed in as `FooterWords`: the program's name in its
 * sentences, what its Compact and Clear do, the command that connects a conversation, its marks, and how
 * it says a context.
 */
/**
 * The protocol's limits the footer is cut to (`LIMITS`): page code imports only the protocol's client, which
 * does not carry them, so they are said here, and a test holds them equal to the protocol's.
 */
export const FOOTER_LIMITS = { FOOTER_TEXT: 120, FOOTER_METER_TEXT: 24, FOOTER_TOOLTIP: 240, REASON: 400 };
const LIMITS = FOOTER_LIMITS;
/** The ids of what can be pressed in the footer. */
export const FOOT = {
    COMPACT: 'compact',
    CLEAR: 'clear',
    RESTART_MOVED: 'restart-moved',
    DISMISS_MOVED: 'dismiss-moved',
    RESTART_DOORS: 'restart-doors',
    RESTART_FOLDERS: 'restart-folders',
    RESUME: 'resume',
    START_NEW: 'start-new',
    TRY_AGAIN: 'try-again',
    COPY_HERE: 'copy-here',
    DISMISS_DISCONNECTED: 'dismiss-disconnected',
    INSTALL_LOG: 'install-log',
};
/** How long a sentence about the last press stays in the footer. */
export const SAID_MS = 6_000;
/** Why a restart waits, said on the button. */
export const WORKING = 'It is working. Restart it when it is idle.';
/** One line of text, cut to fit with an ellipsis. */
export function clip(text, most) {
    const one = text.replace(/\s+/g, ' ').trim();
    return one.length <= most ? one : `${one.slice(0, most - 1)}…`;
}
const tip = (text) => clip(text, LIMITS.FOOTER_TOOLTIP);
const said = (text) => clip(text, LIMITS.FOOTER_TEXT);
/** How worried the context meter is: amber from where the module says "soon", red from where it compacts. */
export function contextLevel(context) {
    if (context.tokens === null || !context.soon)
        return 'normal';
    return context.tokens >= context.compactAt ? 'critical' : 'warn';
}
/** What the conversation on screen is doing, as the footer says it: the menu's mark and a word. */
export const STATE_WORDS = { working: 'Working', 'needs-you': 'Needs you', finished: 'Finished' };
/**
 * The line offering a restart for a session's doors: modules added to or gone from the kehikko, and
 * doors whose connection moved (protocol 2.95.0) — its process holds an address that is not where
 * the host's door is now, and a program reconnects only to what it read when it started.
 */
export function doorsWords(added, removed, moved = []) {
    return [
        moved.length ? `${moved.join(', ')} ${moved.length === 1 ? 'is' : 'are'} at an old address in this session. Restart it to reconnect.` : '',
        added.length ? `Restart to load ${added.join(', ')}’s tools.` : '',
        removed.length ? `${removed.join(', ')} left this kehikko; its tools stay until a restart.` : '',
    ]
        .filter(Boolean)
        .join(' ');
}
/**
 * The conversation on screen, as one text: what it is doing, what it is called, and what it is
 * besides this module's own. The first thing a person glances at, so it leads the row.
 */
export function sessionItem(session, marks) {
    const name = session.label || 'A new conversation';
    const doing = session.state ? `${marks[session.state].glyph} ${STATE_WORDS[session.state]}` : null;
    const words = [doing, name, session.how?.word].filter(Boolean).join(' · ');
    const about = [session.state ? `${STATE_WORDS[session.state]}: ${name}` : name, session.how?.means].filter(Boolean).join('. ');
    return { kind: 'text', id: 'session', text: said(words), level: session.state === 'needs-you' ? 'warn' : 'normal', tooltip: tip(about) };
}
/** The footer's items for a state, in the module's words; `[]` when there is nothing to show. */
export function footerItems(state, words) {
    const items = [];
    const { line } = state;
    const { contextWords, tokensSaid, costSaid } = words;
    if (line?.said)
        items.push({ kind: 'text', id: 'said', text: said(line.said), tooltip: tip(line.said) });
    if (state.session)
        items.push(sessionItem(state.session, words.marks));
    if (line) {
        const { context } = line;
        if (context && context.tokens !== null && context.window > 0) {
            const told = contextWords(context);
            const warning = words.meterWarning ? words.meterWarning(context) : told.warning;
            items.push({
                kind: 'meter',
                id: 'context',
                label: 'Context',
                value: Math.min(1, Math.max(0, (context.percent ?? 0) / 100)),
                level: contextLevel(context),
                text: clip(warning ?? `${context.afterCompact ? '≈' : ''}${tokensSaid(context.tokens)} / ${tokensSaid(context.window)}`, LIMITS.FOOTER_METER_TEXT),
                tooltip: tip(told.title),
            });
        }
        else if (context && context.tokens !== null) {
            /* A window that is not known cannot be a share: the figure is said as words. */
            items.push({ kind: 'text', id: 'context', text: said(`Context: ${tokensSaid(context.tokens)} tokens`), tooltip: tip(contextWords(context).title) });
        }
        else {
            items.push({ kind: 'text', id: 'context', text: 'Context: nothing sent yet', tooltip: tip(`Nothing has been sent in this conversation yet: ${words.program} counts the window from its first request.`) });
        }
        const about = [
            context?.model?.name,
            context?.cost ? `${costSaid(context.cost.usd)}${context.cost.live ? '' : ' (last stop)'}` : null,
            context?.compacted ? `compacted${context.compacted.times > 1 ? ` ${context.compacted.times}×` : ''}` : null,
        ].filter(Boolean);
        if (about.length)
            items.push({ kind: 'text', id: 'model', text: said(about.join(' · ')), optional: true, ...(context ? { tooltip: tip(contextWords(context).title) } : {}) });
        if (line.extra)
            items.push(...line.extra);
        const ready = line.ready;
        items.push({ kind: 'run', id: FOOT.COMPACT, label: 'Compact', icon: 'refresh', align: 'end', tooltip: tip(words.compactMeans), disabled: ready ? clip(`Compact waits: ${ready}`, LIMITS.REASON) : null });
        items.push({ kind: 'run', id: FOOT.CLEAR, label: 'Clear', icon: 'x', align: 'end', confirm: true, tooltip: tip(words.clearMeans), disabled: ready ? clip(`Clear waits: ${ready}`, LIMITS.REASON) : null });
    }
    if (state.moved) {
        const { to, notMoved, working, canRestart } = state.moved;
        const renamed = `This folder was renamed to ${to}. ${words.runs} still uses the old path; restart in the new folder when it's idle.${notMoved ? ` ${notMoved}` : ''}`;
        items.push({ kind: 'text', id: 'moved', text: said(renamed), level: 'warn', tooltip: tip(renamed) });
        items.push({
            kind: 'run',
            id: FOOT.RESTART_MOVED,
            label: 'Restart in the new folder',
            icon: 'refresh',
            align: 'end',
            tooltip: 'Ends this session and resumes it in the new folder',
            disabled: working ? WORKING : canRestart ? null : 'There is no session here to restart.',
        });
        items.push({ kind: 'run', id: FOOT.DISMISS_MOVED, label: 'Dismiss', icon: 'x', align: 'end', optional: true });
    }
    if (state.folders) {
        const changed = 'The folders sessions may work in changed. That applies when the session restarts.';
        items.push({ kind: 'text', id: 'folders', text: said(changed), tooltip: tip(changed) });
        items.push({
            kind: 'run',
            id: FOOT.RESTART_FOLDERS,
            label: 'Restart',
            icon: 'refresh',
            align: 'end',
            tooltip: 'Ends this session and resumes it with the folders set now',
            disabled: state.folders.working ? WORKING : null,
        });
    }
    if (state.doors) {
        const { added, removed, moved = [], working } = state.doors;
        const doors = doorsWords(added, removed, moved);
        if (doors) {
            items.push({ kind: 'text', id: 'doors', text: said(doors), tooltip: tip(doors) });
            items.push({
                kind: 'run',
                id: FOOT.RESTART_DOORS,
                label: 'Restart',
                icon: 'refresh',
                align: 'end',
                tooltip: 'Ends this session and resumes it with the doors of this kehikko now',
                disabled: working ? WORKING : null,
            });
        }
    }
    if (state.ended) {
        const why = state.ended.why || 'The session ended.';
        items.push({ kind: 'text', id: 'ended', text: said(why), tooltip: tip(why) });
        if (state.ended.fresh)
            items.push({ kind: 'run', id: FOOT.START_NEW, label: 'Start a new conversation', icon: 'play', align: 'end' });
        else
            items.push({ kind: 'run', id: FOOT.RESUME, label: 'Resume', icon: 'play', align: 'end' });
    }
    if (state.installFailed) {
        const failed = state.installFailed.failed || 'The install did not finish.';
        items.push({ kind: 'text', id: 'install-failed', text: said(failed), level: 'critical', tooltip: tip(failed) });
        items.push({ kind: 'toggle', id: FOOT.INSTALL_LOG, label: 'See the log', checked: state.installFailed.log, actsOn: 'install-failed', align: 'end', optional: true, tooltip: 'Shows what the installer printed.' });
        items.push({ kind: 'run', id: FOOT.TRY_AGAIN, label: 'Try again', icon: 'refresh', align: 'end' });
    }
    if (state.disconnected) {
        items.push({ kind: 'text', id: 'disconnected', text: said(state.disconnected), tooltip: tip(state.disconnected) });
        items.push({ kind: 'run', id: FOOT.DISMISS_DISCONNECTED, label: 'Dismiss', icon: 'x', align: 'end' });
    }
    if (state.unconnected) {
        const none = state.unconnected.started ? words.startedHere : words.noneConnected;
        items.push({ kind: 'text', id: 'unconnected', text: said(none), tooltip: tip(none) });
        if (state.unconnected.copy) {
            const { copied } = state.unconnected;
            const command = words.hereCommand;
            items.push({
                kind: 'run',
                id: FOOT.COPY_HERE,
                label: copied === 'yes' ? 'Copied' : `Copy ${command}`,
                align: 'end',
                copy: { plain: command },
                tooltip: copied === 'failed' ? `Could not copy: select ${command} and copy it` : `Copy ${command}, to type in the conversation you want here`,
            });
        }
    }
    return items;
}
export function sessionFooter(words) {
    return {
        footerWords: words,
        sessionItem: (session) => sessionItem(session, words.marks),
        footerItems: (state) => footerItems(state, words),
    };
}
/** The common command descriptions for programs using /compact and /clear. */
export function commandWords(program) {
    return {
        COMPACT_MEANS: `Compact: ${program}’s own /compact, typed at the prompt — the conversation so far is summarised, and the window holds the summary.`,
        CLEAR_MEANS: `Clear: ${program}’s own /clear, typed at the prompt — a new conversation starts here. This one is kept and can be reopened.`,
    };
}
/** Keep exceptional recovery notices and transient feedback below the chat. */
export function chatControls(items) {
    const header = items.flatMap(one => {
        if (one.kind !== 'run' || !isChatCommand(one.id))
            return [];
        const { kind, id, label, disabled, confirm, copy } = one;
        return [{ kind, id, label, disabled, confirm, copy }];
    });
    const footer = items.filter(one => !isChatCommand(one.id) &&
        !['session', 'context', 'model', 'unconnected'].includes(one.id));
    return { header, footer };
}
export function isChatCommand(id) {
    return id === FOOT.COMPACT || id === FOOT.CLEAR || id === FOOT.COPY_HERE;
}
