/** @jsxRuntime classic */
/** @jsx React.createElement */
import * as React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LAND_WITHIN_MS } from './session-view.js';
import { held, probeServer } from 'kehikot-module-protocol/client';
import { answers as keptAnswers, answerFor, stillAnswered } from './answers.js';
import { DISCONNECT, MAKE_OWN, NOT_CONNECTED, RESUME, TOLD, VIEW, asksLive, connected, itemSession, landingStep, resumeToggle, showStep, viewHeader, NEW, UNTITLED } from './conversations.js';
import { MOST_VIEWS, relinked, surplus, brief, leftSaid, COPY_HERE, NEW_HERE, SETTLE_MS } from './places.js';
import { onOpenedLand, NOT_OPENED } from './session-view.js';
import { SessionsPage } from './sessions-page.js';
import { keyGate, findSlot } from './terminal-view.js';
export const TRYING = 'Trying…';
/** Bind the host, page and optional capabilities once for an agent module. */
export function sessionApp(module) {
    const { id: ID, name, icon, notices, places, decisions, toggles = [], footer, disconnectedLine } = module;
    const { useHost, useFocus, useServerStanding, coverFor, showIsNews, tileItemOf } = module.protocol;
    const { placeId, projectOf, standing, decide, noticeLine, COPY, LEAVE, LEFT_OUT, standingWords, elsewhereSaid } = places;
    const parts = {
        id: ID, notices, name, icon, mostViews: MOST_VIEWS,
        codes: { moved: 4002, rested: 4001, elsewhere: 4409, missing: 4404 },
        closed: { installed: 4010, orphaned: module.orphaned },
        placeId, projectOf, relinked, surplus, decide, connected, noticeLine,
        showStep: (show, acted, listing) => showStep(show, acted, listing, showIsNews),
        answers: keptAnswers(`${ID}.elsewhere`), answerFor, stillAnswered,
        remembered: held(`${ID}.showing`, stored => typeof stored === 'string' && stored ? stored : null),
        knock: () => void probeServer(), trying: TRYING, itemSession,
        tileItem: items => tileItemOf(decisions ? items.filter(item => !(item.state === 'done' && item.id.includes(':decision:'))) : items),
        components: module.components,
        useExtra: module.useExtra,
        words: {
            footer, bar: { command: footer.hereCommand, none: footer.noneConnected, started: footer.startedHere },
            compactSent: `Compact sent: ${name} is compacting the conversation.`,
            notReady: `It is not known yet whether ${name} is waiting at its prompt.`,
            program: name, leave: LEAVE, copy: COPY, copyHere: COPY_HERE, newHere: NEW_HERE, leftOut: LEFT_OUT,
            disconnected: disconnectedLine, standing: standingWords, elsewhere: elsewhereSaid, left: leftSaid, brief,
        },
        header: {
            untitled: UNTITLED, reviewOthers: module.reviewOthers,
            ids: { view: VIEW, fresh: NEW, disconnect: DISCONNECT, notConnected: NOT_CONNECTED, told: TOLD, makeOwn: MAKE_OWN },
            toggles: [{ id: RESUME, key: 'resumeCutOff', ask: 'Say whether conversations cut off by a restart are resumed.', items: resumeToggle }, ...toggles],
            items: viewHeader,
        },
    };
    function Sessions({ api = module.api, settleMs = SETTLE_MS, ...props }) {
        const pageApi = useMemo(() => api.setResume && !api.setSetting ? {
            ...api, setSetting: (project, change) => api.setResume(project, change.resumeCutOff),
        } : api, [api]);
        return React.createElement(SessionsPage, { ...props, openedItem: decisions ? props.openedItem ?? null : undefined, parts: parts, api: pageApi, settleMs: settleMs });
    }
    function App() {
        const task = useMemo(() => module.task?.session(window.location.search), []);
        const presses = useRef(null);
        /** The search of the session on screen, for the host's find bar (`TerminalView`). */
        const finder = useMemo(findSlot, []);
        /* What to show: the newest of the host's `context.show` and an item the person opened. */
        const openedSeq = useRef(0);
        const [shown, setShown] = useState(null);
        /* Go to it (protocol 2.120.0): what lands on the question in the view on screen (`TerminalView`), and
           what the page and the Inbox's item last said, read when the conversation has come on screen. */
        const goTo = useMemo(() => ({ lander: { current: null }, view: { current: null }, doings: { current: [] } }), []);
        const { lander, view: viewNow, doings: doingsNow } = goTo;
        const landingTimer = useRef(null);
        /* One conversation on its own, for one of Kehikot's tasks or the host's Spaces Map (`agent.tasks`' view): no greeting needed. */
        const [openedItem, setOpenedItem] = useState(null);
        useEffect(() => () => { if (landingTimer.current)
            clearInterval(landingTimer.current); }, []);
        const stopTaskLanding = useRef(null);
        useEffect(() => () => stopTaskLanding.current?.(), []);
        const host = useHost(ID, {
            /* Answered at once and always no: a terminal holds a session, not a
               document with anchors, and silence would make every reference pointing
               here sit out the host's timeout first. */
            onGoto: (_goto, answer) => {
                answer(false, 'A terminal holds a session, not a document: there is nothing here to walk to.');
            },
            onPress: (press) => (presses.current ? presses.current(press) : 'There is no conversation here yet.'),
            /* The host's find bar (protocol 2.69.0): the session on screen searches its screen and scrollback
               (`xtermFind`, protocol 2.74.0, set in the slot by `TerminalView`). No session on screen is nothing to search. */
            onFind: finder.onFind,
            /* The person opened one of this module's Inbox items and the host has come to its place (protocol
               2.35.0): that conversation is put on screen, as an ask to show it is — which is them looking at
               it, and its "needs you" goes. One of another place is left alone. */
            onOpened: (opened) => {
                const { item, go, land } = opened;
                /* The view of one conversation (protocol 2.121.0): the host sends it only its own conversation's items. The
                   question is at the foot for the session's own item; anything else is landed in the conversation, saying where
                   the question is. Once it is on screen (`onOpenedLand`), or said why not. Nothing is typed. */
                if (task) {
                    stopTaskLanding.current?.();
                    stopTaskLanding.current = null;
                    if (!go)
                        return;
                    const live = itemSession(item) === task && asksLive(item);
                    stopTaskLanding.current = onOpenedLand(opened, () => lander.current?.(null, live) ?? null, { gate: keyGate, notOpened: NOT_OPENED, within: LAND_WITHIN_MS });
                    return;
                }
                if (decisions)
                    setOpenedItem(item);
                const session = itemSession(item);
                if (session)
                    setShown({ subject: 'agent-session', id: session, at: `opened-${Date.now()}-${++openedSeq.current}` });
                /* Go to it (protocol 2.120.0): once that conversation is on screen, the question is landed on where
                   its screen allows, and where it landed is said, once. Nothing is typed. */
                if (!go)
                    return;
                keyGate.arm();
                if (landingTimer.current)
                    clearInterval(landingTimer.current);
                if (!session) {
                    land('none', NOT_OPENED);
                    return;
                }
                const started = Date.now();
                landingTimer.current = setInterval(() => {
                    const question = doingsNow.current.find((one) => one.id === item)?.question?.text ?? null;
                    const landed = viewNow.current === session && lander.current ? lander.current(question, asksLive(item)) : null;
                    const said = landingStep(landed, Date.now() - started);
                    if (!said)
                        return;
                    if (landingTimer.current)
                        clearInterval(landingTimer.current);
                    landingTimer.current = null;
                    if (said.landed === 'question')
                        land('question');
                    else
                        land(said.landed, said.why);
                }, 250);
            },
        }, {
            /* The kept view (protocol 2.70.0): every switch and toggle here is either which conversation is on
               screen (which this module keeps per place itself) or a project setting a press writes, so none is
               pressed back by the client. The scroll is the document's, which does not move: the session's
               scrollback is the emulator's own, drawn again from the session on every attach, and is not marked
               `data-kehikot-scroll`. */
            keepView: { except: [VIEW, RESUME, ...toggles.map(toggle => toggle.id)] },
        });
        const contextShow = host.context?.show ?? null;
        useEffect(() => setShown(contextShow), [contextShow]);
        /* The parts as one steady value: the same array until the list changes by
           value, so the place below moves when a part is picked and not every time
           the host speaks. */
        const { parts } = useFocus(host);
        const { where, projectPath, projectId, epic, kehikko } = host;
        /* The kehikko by its `key` when the host sends one, and by its `id` when it
           does not (see `standing`). All three are dependencies: the key is what the
           place is, and the id and the name are written beside it. */
        const space = host.context?.space ?? null;
        const spaceSaid = space ? JSON.stringify(space.path) : '';
        /* The instance the host says this is (protocol 2.133.0), and the mode's scope: at `project` the root space. */
        const instance = host.context?.instance ?? null;
        const instanceSaid = instance?.space ? instance.space.join('/') : null;
        const scope = host.context?.scope ?? null;
        const at = useMemo(() => standing({ where, projectPath, projectId, epic, parts, kehikko, space, instance, scope }), [where, projectPath, projectId, epic, parts, kehikko?.key, kehikko?.id, kehikko?.name, spaceSaid, instanceSaid, scope]);
        const server = useServerStanding();
        const cover = coverFor({ where, projectPath, server });
        const { request, header, footer, drawsFooter, activity, answers, hostCarries } = host;
        const hosted = useMemo(() => where === 'hosted'
            ? {
                emit: (extension, payload) => request('events.emit', { extension, payload }),
                activity,
                answers,
                header,
                footer,
                drawsFooter,
                carries: hostCarries,
                presses,
                ...(answers?.includes('view.expand') ? { expand: () => request('view.expand', { expand: true }) } : {}),
            }
            : null, [where, request, header, footer, drawsFooter, activity, answers, hostCarries]);
        /* The modules on this kehikko, as one steady string: a change is what offers "Restart to load …". */
        const containers = host.containers.map((one) => one.module).sort().join(',');
        if (task && module.task)
            return React.createElement(module.task.View, { session: task, theme: host.theme, onDrawn: host.ready, projectPath: projectPath ?? null, lander: lander });
        return React.createElement(Sessions, { openedItem: openedItem, theme: host.theme, at: at, cover: cover, hosted: hosted, canvasEpic: epic, containers: containers, show: shown, covered: host.covered, visible: host.visible, finder: finder, onFound: host.findResult, onDrawn: host.ready, goTo: goTo });
    }
    return { App, Sessions };
}
/** A single task has no session switcher. Land only after its terminal mounts. */
export function useTaskHost(useHost, id, session) {
    const lander = useRef(null);
    const stop = useRef(null);
    const host = useHost(id, {
        onOpened(opened) {
            stop.current?.();
            stop.current = null;
            if (!opened.go)
                return;
            const live = itemSession(opened.item) === session && asksLive(opened.item);
            stop.current = onOpenedLand(opened, () => lander.current?.(null, live) ?? null, { gate: keyGate, notOpened: NOT_OPENED, within: LAND_WITHIN_MS });
        },
    });
    useEffect(() => () => stop.current?.(), [session]);
    return { host, lander };
}
