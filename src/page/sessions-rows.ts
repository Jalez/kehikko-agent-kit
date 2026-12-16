import { createElement as h, type ComponentType, type ReactNode } from 'react'

import { doorsWords } from './footer.js'
import type { PageButtonProps } from './told.js'

/**
 * The rows an agent module's Sessions page draws itself when the host does not draw its footer: the folder
 * renamed, the kehikko's modules changed, the folders changed, the session ended and the install that
 * failed along the bottom; the disconnect above; and, where the terminal would be, the install asked for
 * and the quiet line after "Leave it". The same in every agent module, said as the footer says them
 * (`page/footer`); the module's `Button` and `Cover` draw them, and the program's name is its words.
 */

/** What a row gives the module's button: the panel's, and a quiet `ghost`, and a disabled one. */
export type RowButtonProps = Omit<PageButtonProps, 'variant'> & { variant: 'outline' | 'ghost'; disabled?: boolean }
/** The module's own button. */
export type RowButton = ComponentType<RowButtonProps>
/** The protocol's `Cover` (`kehikot-module-protocol/client/react`), handed in: page code imports only the protocol's client. */
export type RowCover = ComponentType<{ state: 'empty'; name: string; children?: ReactNode }>

/** Why a restart waits, on its button. */
const WAITS = 'It is working. Restart it when it is idle.'
const ROW = 'flex items-center justify-between gap-2 border-t px-2 py-1'
const WORDS = 'text-muted-foreground min-w-0 text-[11px]'
const SMALL = 'h-6 px-2 text-xs'
const button = (Button: RowButton, props: Omit<RowButtonProps, 'size'> & { [data: `data-${string}`]: unknown }, label: string) => h(Button, { size: 'sm', ...props } as RowButtonProps, label)

/** A conversation was just disconnected from this kehikko: the sentence, and Dismiss. Above the terminal. */
export function DisconnectedRow({ Button, said, onDismiss }: { Button: RowButton; said: string; onDismiss(): void }) {
  return h(
    'div',
    { className: 'flex items-center gap-2 border-b px-2 py-1 text-[11px]', role: 'status', 'data-disconnected': true },
    h('span', { className: 'text-muted-foreground min-w-0 flex-1' }, said),
    button(Button, { variant: 'outline', className: `${SMALL} shrink-0`, 'data-dismiss-disconnected': true, onClick: onDismiss }, 'Dismiss'),
  )
}

/** The program, as far as the install asked for reads it (the module's `program` in a place's list). */
export interface Wanted {
  name: string
  found: string | null
  foundAt?: string | null
  lacks: string | null
  looked: readonly string[]
  where: string
  install: { line: string }
}

/** The program is not installed, or too old: what is true, and the one press that installs or updates it. */
export function InstallAsk({ Button, Cover, name, program, onInstall }: { Button: RowButton; Cover: RowCover; name: string; program: Wanted; onInstall(): void }) {
  return h(
    'div',
    { className: 'flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-4', 'data-install': program.lacks ? 'update' : 'install' },
    h(
      'div',
      { title: program.lacks ? (program.found ?? '') : program.looked.join('\n') },
      h(Cover, { state: 'empty', name }, program.lacks ? `${program.name} at ${program.foundAt} is too old for this: it has no ${program.lacks}.` : `${program.name} is not installed — looked in ${program.where}.`),
    ),
    button(Button, { variant: 'outline', className: 'h-7 px-3 text-xs', title: `Runs, in a terminal here: ${program.install.line}`, onClick: onInstall }, program.lacks ? 'Update' : 'Install'),
  )
}

/**
 * "Leave it": nothing was started and nothing is on screen. One quiet line says where the conversation is,
 * with two plain actions: a copy here (`copy`, its sentence `means`) and a new conversation.
 */
export function LeftAloneLine({ said, copy, onCopy, onNew }: { said: string; copy: { word: string; means: string; fresh: string }; onCopy(): void; onNew(): void }) {
  const action = 'hover:text-foreground underline-offset-2 hover:underline'
  return h(
    'div',
    { className: 'text-muted-foreground flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2 text-xs', 'data-left-alone': true },
    h('span', { className: 'min-w-0' }, said),
    h('button', { type: 'button', className: action, 'data-left-action': 'copy', title: copy.means, onClick: onCopy }, copy.word),
    h('button', { type: 'button', className: action, 'data-left-action': 'new', onClick: onNew }, copy.fresh),
  )
}

/**
 * The project's folder was renamed while this session ran. It goes on working there, under the old name;
 * restarting it in the new folder is the person's to press, never done by itself.
 */
export function MovedRow(props: { Button: RowButton; runs: string; to: string; notMoved: string | null; working: boolean; canRestart: boolean; onRestart(): void; onDismiss(): void }) {
  const { Button, runs, to, notMoved, working, canRestart } = props
  return h(
    'div',
    { className: ROW, role: 'status', 'data-moved': to },
    h('span', { className: WORDS }, `This folder was renamed to ${to}. ${runs} still uses the old path; restart in the new folder when it's idle.`, notMoved ? ` ${notMoved}` : ''),
    h(
      'span',
      { className: 'flex shrink-0 gap-1' },
      button(Button, { variant: 'outline', className: SMALL, disabled: working || !canRestart, title: working ? WAITS : 'Ends this session and resumes it in the new folder', onClick: props.onRestart }, 'Restart in the new folder'),
      button(Button, { variant: 'ghost', className: SMALL, onClick: props.onDismiss }, 'Dismiss'),
    ),
  )
}

/** The kehikko's modules changed while this session ran (or its doors are at an old address): its tools are the old ones until it restarts. */
export function DoorsRow({ Button, added, removed, moved = [], working, onRestart }: { Button: RowButton; added: readonly string[]; removed: readonly string[]; moved?: readonly string[]; working: boolean; onRestart(): void }) {
  return h(
    'div',
    { className: ROW, role: 'status', 'data-doors': true },
    h('span', { className: WORDS }, doorsWords(added, removed, moved)),
    button(Button, { variant: 'outline', className: `${SMALL} shrink-0`, disabled: working, title: working ? WAITS : 'Ends this session and resumes it with the doors of this kehikko now', onClick: onRestart }, 'Restart'),
  )
}

/** The person changed the project's other folders while this session ran: it has the old ones until it restarts. */
export function FoldersRow({ Button, working, onRestart }: { Button: RowButton; working: boolean; onRestart(): void }) {
  return h(
    'div',
    { className: ROW, role: 'status', 'data-folders': true },
    h('span', { className: WORDS }, 'The folders sessions may work in changed. That applies when the session restarts.'),
    button(Button, { variant: 'outline', className: `${SMALL} shrink-0`, disabled: working, title: working ? WAITS : 'Ends this session and resumes it with the folders set now', onClick: onRestart }, 'Restart'),
  )
}

/** The session on screen ended: why, and Resume — or, `fresh`, a new conversation where it cannot be resumed. */
export function EndedRow({ Button, why, fresh = false, onResume, onNew }: { Button: RowButton; why: string; fresh?: boolean; onResume(): void; onNew(): void }) {
  return h(
    'div',
    { className: ROW, 'data-ended': true },
    h('span', { className: 'text-muted-foreground truncate text-[11px]' }, why),
    h(
      'span',
      { className: 'flex shrink-0 gap-1' },
      fresh ? button(Button, { variant: 'outline', className: SMALL, 'data-start-new': true, onClick: onNew }, 'Start a new conversation') : button(Button, { variant: 'outline', className: SMALL, onClick: onResume }, 'Resume'),
    ),
  )
}

/** The install did not finish: why, its log shown or hidden, and Try again. */
export function InstallFailedRow({ Button, failed, log, onLog, onTryAgain }: { Button: RowButton; failed: string; log: boolean; onLog(): void; onTryAgain(): void }) {
  return h(
    'div',
    { className: ROW, 'data-install-failed': true },
    h('span', { className: WORDS, 'data-install-why': true }, failed),
    button(Button, { variant: 'ghost', className: `${SMALL} shrink-0`, onClick: onLog }, log ? 'Hide the log' : 'See the log'),
    button(Button, { variant: 'outline', className: `${SMALL} shrink-0`, onClick: onTryAgain }, 'Try again'),
  )
}
