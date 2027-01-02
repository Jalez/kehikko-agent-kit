import { recoveryScope, useRecovery } from './recovery.js';
import { WORKING_ELSEWHERE, workingItem, workingPress } from './working-elsewhere.js';
import { optionDetail } from './conversations.js';
import { deletionFor, detachmentFor, useConversationActions, useConversationMenu } from './others-here.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { chatControls, isChatCommand, SAID_MS, footerItems } from './footer.js';
import { needsAttachmentChoice, useSessionsCore } from './sessions-core.js';
import { footerPress, headerPress } from './sessions-press.js';
/**
 * The state of an agent module's Sessions page beyond its core, and what it declares: the core
 * (`page/sessions-core`) with what the page keeps itself — the doors and folders lines, the project's
 * switches, the farewell, what a press of Compact or Copy came to, the panel of what it was told — and the
 * header and the footer declared from it, each press answered (`page/sessions-press`). `page/sessions-page`
 * draws it. The same in every agent module; what is the module's is handed in
 * (`SessionsPageParts`): its types, its rules for a place, its words, its components (its `Button`, the
 * protocol's `Cover` and `AgentTile`, its terminal view and its context line), and its server.
 */
/** The page's state, and what it declares, for the props the module's `App` hands its page. */
export function useSessionsPage(props) {
    const { parts, at, cover = null, api, settleMs, hosted = null, canvasEpic = null, containers = '', show = null, tileSize = null, onDrawn, goTo } = props;
    const { words, components: c, closed } = parts;
    const drawsFooter = hosted?.drawsFooter === true;
    const extra = parts.useExtra?.(drawsFooter) ?? {};
    /** The project's switches, by project; absent until read. */
    const [settings, setSettings] = useState(null);
    const size = c.useTileSize(tileSize);
    /** "Show here", on a host that cannot show the container large: the conversation in the small box, until it grows. */
    const [inPlace, setInPlace] = useState(false);
    useEffect(() => {
        if (!size.tile)
            setInPlace(false);
    }, [size.tile]);
    const { views, standings, labels, states, setListing, markDetached, awaitingChoice, recovery, refusal, blocked, setBlocked, hows, moves, dismissed, setDismissed, notMoved, setNotMoved, log, setLog, installing, setInstalling, setAgain, contexts, readies, commanded, commands, typer, doings, refolded, setRefolded, trying, count, id, here, view, drop, tryAgain, open, copyHere, stood, said, } = useSessionsCore({ at, api, settleMs, hosted, canvasEpic, containers, show, goTo }, extra.onSaid ? { ...parts, onSaid: extra.onSaid } : parts);
    const step = here && !view ? parts.decide(here, null) : null;
    const standingNow = view ? standings[view.n] : undefined;
    const ended = standingNow?.at === 'closed' ? standingNow : null;
    const program = here?.program.name ?? words.program;
    /* The question about a session that is open elsewhere, for this place, until it is answered. */
    const stuck = blocked && blocked.place === id && !view ? blocked : null;
    const questioning = Boolean(at && here && !installing && stuck && !stuck.left && !stuck.copy);
    /* Answered "Leave it": nothing is on screen, and one sentence says so. */
    const leftAlone = Boolean(at && here && !installing && stuck?.left);
    const stuckLabel = stuck ? labels[stuck.session] || [...(here?.sessions ?? []), ...(here?.others ?? [])].find((one) => one.id === stuck.session)?.label || '' : '';
    const choosingTask = step?.do === 'choose';
    const wanting = Boolean(at && here && !installing && !view && step?.do === 'install');
    /* Drawn without a terminal (protocol 2.70.0): what is on screen is words, not a session to wait for. */
    const wordsOnly = Boolean((cover && cover !== 'waiting' && !(view || installing)) || (!cover && at && !view && (refusal || awaitingChoice || needsAttachmentChoice(here))) || wanting || questioning || leftAlone || choosingTask || (here && !view && show?.subject === 'agent-session'));
    useEffect(() => {
        if (wordsOnly)
            onDrawn?.();
    }, [wordsOnly, onDrawn]);
    const terminal = Boolean(at && view && !installing);
    const label = view ? words.brief((view.session && (here?.sessions.find(one => one.id === view.session)?.customName || labels[view.session] || here?.sessions.find((one) => one.id === view.session)?.label)) || '') : '';
    /* What the session on screen is besides this module's own: a view of a background one, a copy, or unchecked. */
    const how = view ? words.standing(hows[view.n], program, Date.now()) : null;
    const doing = ((view?.session && Object.hasOwn(states, view.session) ? states[view.session] : undefined) ?? null);
    /* The session on screen runs in a folder its project has left: the line saying so, until dismissed. */
    const movedTo = view && at && moves[view.n] && dismissed[view.n] !== moves[view.n] ? at.projectPath : null;
    const working = doing?.state === 'working';
    /* Drawn as the tile: too small, a session view on screen, and not shown in place by the person's press. */
    const tiled = Boolean(size.tile && terminal && view && !inPlace);
    /* The kehikko gained or lost a module since the session on screen was started (or its doors moved): its doors
       are not the kehikko's any more. Asked when the containers change, and said in one line with a restart. */
    const [doorsNow, setDoorsNow] = useState(null);
    const viewed = view?.session ?? null;
    const seenContainers = useRef('');
    useEffect(() => {
        /* Asked as well when a session comes on screen: its doors may have changed while another was. */
        const key = `${containers}|${viewed ?? ''}`;
        if (seenContainers.current === key)
            return;
        seenContainers.current = key;
        if (!viewed || !api.doors)
            return;
        let live = true;
        void api
            .doors(viewed)
            .then((changed) => {
            if (live)
                setDoorsNow(changed && (changed.added.length || changed.removed.length || changed.moved?.length) ? { session: viewed, added: changed.added, removed: changed.removed, moved: changed.moved ?? [] } : null);
        })
            .catch(() => { });
        return () => {
            live = false;
        };
    }, [containers, viewed, api]);
    const doorsLine = doorsNow && doorsNow.session === viewed ? doorsNow : null;
    const restartForDoors = () => {
        if (!viewed || !api.restart || working)
            return;
        setDoorsNow(null);
        void api.restart(viewed, 'doors').catch(() => { });
    };
    /* The project's other folders changed since the session on screen started: they apply when it restarts. */
    const foldersLine = Boolean(view && refolded[view.n]);
    const restartForFolders = () => {
        if (!viewed || !view || !api.restart || working)
            return;
        setRefolded((all) => ({ ...all, [view.n]: false }));
        void api.restart(viewed, 'folders').catch(() => { });
    };
    const restartHere = () => {
        const session = view?.session;
        if (!session || !api.restart || working)
            return;
        setNotMoved(null);
        void api.restart(session).catch((error) => setNotMoved(error instanceof Error ? error.message : String(error)));
    };
    /* This kehikko's conversations, as the program can open them here: what the bar and the View menu are about.
       Nothing while the program is missing or being installed. */
    const usable = Boolean(at && here && here.program.found && !here.program.lacks && !installing);
    const rows = (usable ? parts.connected(here) : []);
    /* What each row says, with what has been said since the list was read. */
    const worded = rows.map((one) => (!one.customName && labels[one.id] ? { ...one, label: labels[one.id] } : one));
    /* Said after a disconnect, in full, until dismissed or another conversation is connected. */
    const [farewell, setFarewell] = useState(null);
    /* The project's settings, read when the project changes. */
    const settingsOf = at?.projectPath ?? null;
    useEffect(() => {
        if (!settingsOf || !api.settings)
            return;
        let live = true;
        void api
            .settings(settingsOf)
            .then((values) => live && setSettings({ project: settingsOf, values }))
            .catch(() => { });
        return () => {
            live = false;
        };
    }, [settingsOf]);
    const held = settings && settings.project === settingsOf ? settings.values : null;
    const switches = parts.header.toggles.map((one) => (held && typeof held[one.key] === 'boolean' ? held[one.key] : null));
    const signal = parts.header.untitled ? workingItem(worded, view?.session ?? null, states, parts.header.untitled) : [];
    /*
     * The footer, when the host draws it (protocol 2.38.0): what the rows below say, declared from the same state,
     * and the rows themselves left undrawn. With any other host nothing is declared and the rows are drawn.
     */
    const lineShown = Boolean(terminal && view && view.session && !ended && !cover && standingNow?.at === 'live');
    /* What the last Compact or Clear came to, for the view it was pressed in, for a while. */
    const [footSaid, setFootSaid] = useState(null);
    useEffect(() => {
        if (!footSaid)
            return;
        const off = setTimeout(() => setFootSaid(null), SAID_MS);
        return () => clearTimeout(off);
    }, [footSaid]);
    const answered = view ? commanded[view.n] : undefined;
    useEffect(() => {
        if (view && answered && !answered.ok && answered.why)
            setFootSaid({ n: view.n, text: answered.why });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [answered?.at]);
    const footReady = view && Object.hasOwn(readies, view.n) ? (readies[view.n] ?? null) : words.notReady;
    /* How the last Copy of the command went, for a while. The host wrote the clipboard (protocol 2.40.0). */
    const [copied, setCopied] = useState(null);
    useEffect(() => {
        if (!copied)
            return;
        const off = setTimeout(() => setCopied(null), SAID_MS);
        return () => clearTimeout(off);
    }, [copied]);
    /* Copy is a footer run only where the host writes the clipboard itself: a relayed press has no click to write it with. */
    const hostCopies = Boolean(hosted?.carries?.includes('copy'));
    const farewellHere = Boolean(!cover && usable && farewell && farewell.place === id);
    const unconnected = Boolean(!cover && usable && rows.length === 0 && !farewellHere);
    /* What is on screen is the new conversation this module started for this place: it is filed under the place by
       itself, as its own, once its person speaks to it, so the bar says that rather than that nothing is connected. */
    const startedHere = Boolean(unconnected && terminal && view?.started);
    const contextOf = (session) => (Object.hasOwn(contexts, session) ? (contexts[session] ?? null) : (here?.sessions.find((one) => one.id === session)?.context ?? null));
    const fresh = closed.orphaned !== undefined && ended?.code === closed.orphaned;
    const footState = {
        session: terminal && view && !cover ? { state: doing?.state ?? null, label, how: how ? { word: how.word, means: how.means } : null } : null,
        unconnected: unconnected ? { copy: hostCopies, copied, ...(startedHere ? { started: true } : {}) } : null,
        disconnected: farewellHere && farewell ? words.disconnected(farewell.title) : null,
        line: lineShown && view?.session ? { context: contextOf(view.session), ready: footReady, said: footSaid && footSaid.n === view.n ? footSaid.text : null, ...(extra.footer ? { extra: extra.footer } : {}) } : null,
        moved: terminal && view && movedTo && !ended && !cover ? { to: movedTo, notMoved, working, canRestart: Boolean(view.session && api.restart) } : null,
        doors: terminal && view && doorsLine && !ended && !cover ? { added: doorsLine.added, removed: doorsLine.removed, moved: doorsLine.moved, working } : null,
        folders: terminal && view && foldersLine && !ended && !cover ? { working } : null,
        ended: terminal && ended && !cover && view ? { why: ended.why, ...(fresh ? { fresh: true } : {}) } : null,
        installFailed: installing?.failed && !cover && here ? { failed: installing.failed, log } : null,
    };
    const controls = chatControls(hosted ? footerItems(footState, words.footer) : []);
    const footer = drawsFooter ? controls.footer : null;
    const footerSaid = footer ? JSON.stringify(footer) : null;
    useEffect(() => {
        if (footer)
            hosted?.footer?.(footer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hosted, footerSaid]);
    const startNew = () => open(null, false, true);
    const again = () => {
        setInstalling(null);
        setLog(false);
        setAgain((n) => n + 1);
    };
    const dismissMoved = () => {
        const was = view ? moves[view.n] : null;
        if (!view || !was)
            return false;
        setDismissed((all) => ({ ...all, [view.n]: was }));
        return true;
    };
    const pressFooter = (item, value, carried) => footerPress(item, value, carried, {
        state: footState,
        view: Boolean(view),
        ready: footReady,
        working,
        canRestart: Boolean(view?.session && api.restart),
        copied: setCopied,
        dismissDisconnected: () => setFarewell(null),
        command: (which) => commands.current?.(which) ?? false,
        said: (text) => view && setFootSaid({ n: view.n, text }),
        compactSent: words.compactSent,
        restartMoved: restartHere,
        dismissMoved,
        restartFolders: restartForFolders,
        restartDoors: restartForDoors,
        resume: () => view && open(view.session),
        startNew,
        tryAgain: again,
        showLog: setLog,
    });
    /* "What this conversation was told": the panel over the terminal, for the session it was asked about. */
    const [toldOpen, setToldOpen] = useState(null);
    const showTold = (session) => {
        if (!at || !api.told)
            return;
        setToldOpen({ session, told: undefined, error: null });
        void api
            .told(at.projectPath, session)
            .then((told) => setToldOpen((was) => (was?.session === session ? { session, told, error: null } : was)))
            .catch((error) => setToldOpen((was) => (was?.session === session ? { session, told: null, error: error instanceof Error ? error.message : String(error) } : was)));
    };
    const opens = here ? parts.decide(here) : null;
    const others = here && api.deleteOther && (here.attached?.length ?? 0) <= 1
        ? parts.connected(here).filter(one => !one.task && !here.attached?.includes(one.id) && one.id !== (opens?.do === 'open' ? opens.session : null)).map(one => ({
            id: one.id,
            title: one.label,
            detail: [one.origin, optionDetail(one, Date.now())].filter(Boolean).join(' · '),
            busy: parts.header.reviewOthers ? null : one.state === 'working' ? 'Working — delete it once it has finished' : one.state === 'needs-you' ? 'Waiting for you — answer it first' : null,
        }))
        : [];
    const askDelete = deletionFor(at, api.deleteOther?.bind(api), () => setAgain(n => n + 1));
    // The press may finish after a switch. Match the removed row against the view
    // shown at completion, including a row that was in the background when pressed.
    const current = useRef({ id, views, drop, markDetached, view });
    current.current = { id, views, drop, markDetached, view };
    const detach = detachmentFor(at, api.detach.bind(api), session => {
        if (!at || id === null)
            return;
        const remembered = parts.remembered.at(parts.projectOf(at));
        if (remembered.read(at.key) === session)
            remembered.keep(at.key, null);
        const now = current.current;
        const removed = now.views.find(one => one.session === session && parts.placeId(one.at) === id);
        if (removed)
            now.drop(removed.n);
        if (now.id !== id)
            return;
        if (!now.view)
            now.markDetached();
        if (removed) {
            setFarewell({ place: id, title: worded.find(one => one.id === session)?.label || label });
        }
        setBlocked(was => was?.place === id && was.session === session ? null : was);
        setListing(was => was?.id === id ? null : was);
        setAgain(n => n + 1);
    });
    const scope = recoveryScope([at?.projectPath, at?.key, id, cover, view?.n, view?.session], here);
    const manageable = Boolean(at && here && !cover && !installing);
    const menu = useConversationMenu(scope, manageable);
    const actions = useConversationActions({ at: manageable ? at : null, rows: worded, api, detach, refresh: () => setAgain(n => n + 1) });
    const items = useMemo(() => usable
        ? [
            ...parts.header.items({ choosing: !view, optionAction: actions.option, rows: worded, own: here ? here.own : undefined, viewing: view?.session ?? null, viewingLabel: label, viewingElsewhere: Boolean(how) && how?.word !== 'unchecked' && how?.word !== words.leftOut, now: Date.now() }),
            ...signal,
            ...parts.header.toggles.flatMap((one, n) => one.items(switches[n])),
        ]
        : [], 
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [usable, actions.nonce, JSON.stringify(signal), JSON.stringify(worded.map((one) => [one.id, one.label, one.attention, one.state ?? '', one.lastActive, one.running, one.elsewhere ?? null, one.as ?? null])), here?.own, view?.session, label, how?.word, switches.join()]);
    const header = [...items, ...(manageable ? [menu.item] : []), ...controls.header];
    const headerSaid = JSON.stringify(header);
    useEffect(() => {
        hosted?.header(header);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hosted, headerSaid]);
    const { ask, prompt } = useRecovery(JSON.stringify([scope, menu.open]), here?.attached ?? (here?.own ? [here.own] : []), async (action, session) => {
        if (!at || !here)
            throw new Error('Refresh the conversation list.');
        if (action === 'Detach') {
            try {
                return await detach(session);
            }
            catch (error) {
                setAgain(n => n + 1);
                throw error;
            }
        }
        if (!api.assign)
            throw new Error('Assignment unavailable.');
        try {
            await api.assign(at.projectPath, at.key, session, true, at.kehikkoName, here.attached);
        }
        finally {
            setAgain(n => n + 1);
        }
    });
    const makeOwn = (session) => ask('Keep', session);
    const requestDetach = (session) => ask('Detach', session);
    if (hosted) {
        hosted.presses.current = press => {
            if (actions.handles(press))
                return actions.press(press);
            const { item, value, place, carried } = press;
            if (place !== 'footer' && item === menu.item.id) {
                if (!manageable)
                    return 'Refresh the conversation list.';
                menu.toggle();
                return true;
            }
            if (place === 'footer' || isChatCommand(item))
                return pressFooter(item, value, carried);
            const session = view?.session ?? null;
            if (parts.header.untitled && item === WORKING_ELSEWHERE) {
                const to = workingPress(worded, session, states);
                if ('why' in to)
                    return to.why;
                open(to.open);
                return true;
            }
            return headerPress(item, value, {
                ids: parts.header.ids,
                session,
                closed: Boolean(ended),
                rows,
                placed: Boolean(at && view && id !== null),
                at: Boolean(at),
                toggles: parts.header.toggles,
                canSet: Boolean(api.setSetting),
                canTell: Boolean(api.told),
                canAssign: Boolean(api.assign),
                open: (one) => open(one),
                openNew: startNew,
                disconnect: () => {
                    if (session && view && at && id !== null) {
                        requestDetach(session);
                    }
                },
                set: (key, on) => {
                    if (!at || !api.setSetting)
                        return;
                    const project = at.projectPath;
                    const toggle = parts.header.toggles.find((one) => one.id === key);
                    void api
                        .setSetting(project, { [toggle.key]: on })
                        .then((values) => setSettings({ project, values }))
                        .catch(() => { });
                },
                tell: showTold,
                makeOwn,
            });
        };
    }
    return {
        drawsFooter, extra, size, inPlace, setInPlace, views, standings, labels, refusal, setBlocked, log, setLog, installing, setInstalling,
        setAgain, readies, commanded, commands, typer, doings, trying, count, id, here, view, tryAgain, open, copyHere, stood, said, ended,
        standingNow, stuck, questioning, leftAlone, choosingTask, stuckLabel, wanting, terminal, label, working, movedTo, tiled, doorsLine, restartForDoors,
        foldersLine, restartForFolders, restartHere, notMoved, farewell, setFarewell, farewellHere, unconnected, hostCopies, startedHere,
        menu, manageable, others, askDelete, detach, recovery, makeOwn, requestDetach, prompt, contextOf, fresh, footState, startNew, again, dismissMoved, pressFooter, toldOpen, setToldOpen,
    };
}
