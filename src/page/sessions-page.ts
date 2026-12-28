import { OthersHere } from './others-here.js'
import { createElement as h } from 'react'
import { NOT_COVERED } from 'kehikot-module-protocol/client'

import { ElsewhereQuestion } from './elsewhere.js'
import { FOOT } from './footer.js'
import { NoConversationBar } from './no-conversation.js'
import type { PageTypes, SessionsPageProps } from './sessions-page-parts.js'
import { useSessionsPage } from './sessions-page-state.js'
import { DisconnectedRow, DoorsRow, EndedRow, FoldersRow, InstallAsk, InstallFailedRow, LeftAloneLine, MovedRow } from './sessions-rows.js'
import { ToldPanel } from './told.js'

/**
 * An agent module's Sessions page, drawn from its state (`page/sessions-page-state`) for the parts the module hands in (`page/sessions-page-parts`): the cover and the refused
 * list, the panel of what a conversation was told, the bar while nothing is connected, the install asked for
 * and the installer, the question about a conversation open elsewhere and the line after "Leave it", the tile
 * in a small box, the views kept mounted, and the context line and the rows along the bottom where the host
 * draws no footer. The same in every agent module.
 */
export function SessionsPage<M extends PageTypes, I = unknown>(props: SessionsPageProps<M, I>) {
  const { parts, theme, at, cover = null, api, hosted = null, covered = NOT_COVERED, visible = true, finder, onFound, onDrawn, goTo } = props
  const { words, components: c, closed, name } = parts
  const { Button, Cover } = c
  const {
    others, askDelete, makeOwn, drawsFooter, extra, size, setInPlace, views, refusal, setBlocked, log, setLog, installing, setInstalling, setAgain, readies, commanded,
    commands, typer, doings, trying, count, here, view, tryAgain, open, copyHere, stood, said, ended, standingNow, stuck, questioning,
    leftAlone, stuckLabel, wanting, terminal, label, working, movedTo, tiled, doorsLine, restartForDoors, foldersLine, restartForFolders,
    restartHere, notMoved, farewell, setFarewell, farewellHere, unconnected, hostCopies, startedHere, contextOf, fresh, footState,
    startNew, again, dismissMoved, pressFooter, toldOpen, setToldOpen,
  } = useSessionsPage(props)
  const decisions = props.openedItem === undefined ? [] : (doings as readonly Parameters<import('kehikot-module-protocol/client').HostActions['activity']>[0][number][])
    .filter(item => view?.session && item.id.startsWith(`${view.session}:decision:`) && item.question)
    .sort((a, b) => Number(b.id === props.openedItem) - Number(a.id === props.openedItem))
  const bottom = !drawsFooter && terminal && view && !cover
  return h(
    'div',
    { 'data-kehikot-page': true, className: 'text-foreground relative flex h-dvh min-h-0 flex-col' },
    /* The shared cover, whole, only while there is no session to look at. Once one has been on screen its last
       screen stays there when this module's server stops, and the words go in the strip below. */
    cover && cover !== 'waiting' && !(view || installing) && h(Cover, { state: cover, name, onRetry: parts.knock }),
    toldOpen && toldOpen.session === (view?.session ?? null) && h(ToldPanel, { told: toldOpen.told, error: toldOpen.error, onClose: () => setToldOpen(null), Button }),
    !cover && at && refusal && !view && (trying ? h(Cover, { state: 'loading', name, detail: refusal }, parts.trying) : h(Cover, { state: 'refused', name, detail: refusal, onRetry: tryAgain })),
    /* No conversation is connected to this kehikko yet: one slim line above the program. Gone once the record lists one. */
    !drawsFooter && farewellHere && farewell && h(DisconnectedRow, { Button, said: words.disconnected(farewell.title), onDismiss: () => setFarewell(null) }),
    unconnected && !(drawsFooter && hostCopies) && h(NoConversationBar, { words: words.bar, Button, started: startedHere }),
    at && here?.attached && here.attached.length > 1 && api.assign &&
      h('div', { role: 'group', 'aria-label': 'Choose the attached conversation', className: 'flex flex-col gap-2 overflow-auto p-3' },
        'Several conversations are attached. Choose one to keep. All histories will remain available.',
        ...here.attached.map(session => h('button', { type: 'button', className: 'border p-2 text-left', key: session, onClick: () => makeOwn(session) },
          here.sessions.find(one => one.id === session)?.label, ' ', session))),
    at && others.length > 0 && h(OthersHere, { key: parts.placeId(at), others, Button, ask: askDelete, onOpen: parts.header.reviewOthers ? session => open(session) : undefined }),
    wanting &&
      here &&
      h(InstallAsk, {
        Button,
        Cover,
        name,
        program: here.program,
        onInstall: () => {
          count.current += 1
          setInstalling({ n: count.current, failed: null })
        },
      }),
    /* A session another process has open: nothing was started, and the two answers are put in words where the terminal would be. */
    questioning &&
      here &&
      stuck &&
      h(
        'div',
        { className: 'min-h-0 flex-1' },
        h(ElsewhereQuestion, {
          said: words.elsewhere(here.program.name, stuckLabel, stuck.there, Date.now()),
          kind: stuck.there?.kind ?? undefined,
          leave: words.leave,
          copy: words.copy,
          onLeave: () => {
            if (at) parts.answers.keep(parts.projectOf(at), stuck.session, parts.answerFor('leave', stuck.there))
            setBlocked((was) => (was ? { ...was, left: true } : was))
            setAgain((n) => n + 1)
          },
          onCopy: () => copyHere(stuck),
        }),
      ),
    /* "Leave it": nothing was started and nothing is on screen; the place opens nothing by itself while the same process has it. */
    leftAlone &&
      here &&
      stuck &&
      h(LeftAloneLine, { said: words.left(here.program.name, stuckLabel ? words.brief(stuckLabel, 60) : '', stuck.there), copy: { word: words.copyHere, means: words.copy.means, fresh: words.newHere }, onCopy: () => copyHere(stuck), onNew: startNew }),
    /* The installer, in a terminal of its own: the command on its first line, then everything it prints. */
    installing &&
      h(
        'div',
        { className: 'min-h-0 flex-1', 'data-installing': true, hidden: Boolean(installing.failed) && !log },
        h(c.TerminalView, {
          onDrawn,
          key: installing.n,
          theme,
          target: { what: 'install' },
          shown: true,
          covered,
          onStanding: (next) => {
            if (next.at !== 'closed') return
            if (next.code === closed.installed) {
              /* Found. Carry on to the session for this place, without another press. */
              setInstalling(null)
              setAgain((n) => n + 1)
            } else {
              setInstalling((was) => (was ? { ...was, failed: next.why } : was))
            }
          },
        }),
      ),
    /* Too small for a terminal (protocol 2.58.0): the tile, over everything. The terminal stays mounted under it, `hidden`. */
    tiled &&
      view &&
      h(
        'div',
        { className: 'absolute inset-0 z-10', 'data-tile': view.session ?? 'new' },
        h(c.AgentTile, {
          name,
          icon: parts.icon,
          title: label,
          item: parts.tileItem(doings.filter((one) => view.session !== null && parts.itemSession((one as { id: string }).id) === view.session)),
          size,
          onExpand: hosted?.expand ? () => void hosted.expand?.().catch(() => undefined) : () => setInPlace(true),
          expandWord: hosted?.expand ? undefined : 'Show here',
          onAnswer: (text) => typer.current?.(text) ?? false,
          ...(footState.line ? { onCompact: () => void pressFooter(FOOT.COMPACT), onClear: () => void pressFooter(FOOT.CLEAR) } : {}),
        }),
      ),
    terminal && !tiled && decisions.length > 0 && h('div', {
      key: props.openedItem, className: 'max-h-24 shrink-0 overflow-auto border-b px-3 py-1 text-xs', 'aria-label': 'Pending decisions',
    }, decisions.map(item => h('div', {
      key: item.id, 'aria-current': item.id === props.openedItem, className: 'flex flex-wrap gap-x-2 py-1 aria-[current=true]:font-semibold',
    }, h('code', { className: 'shrink-0 select-text' }, item.detail?.replace('In chat, type ', '')),
    h('span', { className: 'min-w-0 break-words' }, item.question?.text)))),
    h(
      'div',
      { className: 'flex min-h-0 flex-1', hidden: !terminal || tiled },
      h(
        'div',
        { className: 'relative h-full min-w-0 flex-1' },
        views.map((one) => {
          const shown = terminal && one.n === view?.n
          /* `hidden` rather than unmounted: the wrapper carries the attribute so the view's own holder keeps its size the moment it is shown. */
          return h(
            'div',
            { key: one.n, hidden: !shown, className: 'h-full w-full', 'data-view': one.session ?? 'new', 'data-place': one.at.key },
            h(c.TerminalView, {
              theme,
              target: {
                what: 'session',
                projectPath: one.at.projectPath,
                ...(one.at.projectId ? { projectId: one.at.projectId } : {}),
                place: {
                  epic: one.at.epic,
                  parts: [...one.at.parts],
                  kehikko: one.at.kehikko ?? null,
                  kehikkoName: one.at.kehikkoName,
                  ...(one.at.kehikkoId === null ? {} : { kehikkoId: one.at.kehikkoId }),
                  ...(Object.keys(one.at.partNames).length ? { partNames: one.at.partNames } : {}),
                  ...(one.at.space ? { space: one.at.space } : {}),
                },
                session: one.session,
                ...(one.copy ? { copy: true } : {}),
              },
              shown,
              covered: shown ? covered : undefined,
              watched: visible && one.n === view?.n,
              onStanding: (next) => stood(one, next),
              onSaid: (heard) => said(one, heard),
              ...(shown ? { commands, typer, finder, onFound, ...(goTo ? { lander: goTo.lander } : {}) } : {}),
              onDrawn,
              background: shown && tiled,
            }),
          )
        }),
      ),
    ),
    cover && (view || installing) && h(Cover, { strip: true, state: cover, name, onRetry: parts.knock }),
    /* The context meter, and Compact and Clear, for the session on screen: one thin line, once the conversation exists. */
    bottom &&
      view.session &&
      !ended &&
      standingNow?.at === 'live' &&
      h(c.ContextLine, {
        key: `${view.n}:${view.session}`,
        context: contextOf(view.session),
        ready: Object.hasOwn(readies, view.n) ? (readies[view.n] ?? null) : words.notReady,
        answer: commanded[view.n] ?? null,
        onCommand: (which) => commands.current?.(which) ?? false,
        ...extra.line,
      }),
    /* The project's folder was renamed while this session ran: restarting it in the new folder is the person's to press. */
    bottom && movedTo && !ended && h(MovedRow, { Button, runs: words.footer.runs, to: movedTo, notMoved, working, canRestart: Boolean(view.session && api.restart), onRestart: restartHere, onDismiss: () => void dismissMoved() }),
    bottom && doorsLine && !ended && h(DoorsRow, { Button, added: doorsLine.added, removed: doorsLine.removed, moved: doorsLine.moved, working, onRestart: restartForDoors }),
    bottom && foldersLine && !ended && h(FoldersRow, { Button, working, onRestart: restartForFolders }),
    bottom && ended && h(EndedRow, { Button, why: ended.why, fresh, onResume: () => open(view.session), onNew: startNew }),
    !drawsFooter && installing?.failed && !cover && here && h(InstallFailedRow, { Button, failed: installing.failed, log, onLog: () => setLog((on) => !on), onTryAgain: again }),
  )
}
