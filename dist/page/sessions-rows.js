import { createElement as h } from 'react';
import { doorsWords } from './footer.js';
/** Why a restart waits, on its button. */
const WAITS = 'It is working. Restart it when it is idle.';
const ROW = 'flex items-center justify-between gap-2 border-t px-2 py-1';
const WORDS = 'text-muted-foreground min-w-0 text-[11px]';
const SMALL = 'h-6 px-2 text-xs';
const button = (Button, props, label) => h(Button, { size: 'sm', ...props }, label);
/** A conversation was just disconnected from this kehikko: the sentence, and Dismiss. Above the terminal. */
export function DisconnectedRow({ Button, said, onDismiss }) {
    return h('div', { className: 'flex items-center gap-2 border-b px-2 py-1 text-[11px]', role: 'status', 'data-disconnected': true }, h('span', { className: 'text-muted-foreground min-w-0 flex-1' }, said), button(Button, { variant: 'outline', className: `${SMALL} shrink-0`, 'data-dismiss-disconnected': true, onClick: onDismiss }, 'Dismiss'));
}
/** The program is not installed, or too old: what is true, and the one press that installs or updates it. */
export function InstallAsk({ Button, Cover, name, program, onInstall }) {
    return h('div', { className: 'flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-4', 'data-install': program.lacks ? 'update' : 'install' }, h('div', { title: program.lacks ? (program.found ?? '') : program.looked.join('\n') }, h(Cover, { state: 'empty', name }, program.lacks ? `${program.name} at ${program.foundAt} is too old for this: it has no ${program.lacks}.` : `${program.name} is not installed — looked in ${program.where}.`)), button(Button, { variant: 'outline', className: 'h-7 px-3 text-xs', title: `Runs, in a terminal here: ${program.install.line}`, onClick: onInstall }, program.lacks ? 'Update' : 'Install'));
}
/**
 * "Leave it": nothing was started and nothing is on screen. One quiet line says where the conversation is,
 * with two plain actions: a copy here (`copy`, its sentence `means`) and a new conversation.
 */
export function LeftAloneLine({ said, copy, onCopy, onNew }) {
    const action = 'hover:text-foreground underline-offset-2 hover:underline';
    return h('div', { className: 'text-muted-foreground flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2 text-xs', 'data-left-alone': true }, h('span', { className: 'min-w-0' }, said), h('button', { type: 'button', className: action, 'data-left-action': 'copy', title: copy.means, onClick: onCopy }, copy.word), h('button', { type: 'button', className: action, 'data-left-action': 'new', onClick: onNew }, copy.fresh));
}
/**
 * The project's folder was renamed while this session ran. It goes on working there, under the old name;
 * restarting it in the new folder is the person's to press, never done by itself.
 */
export function MovedRow(props) {
    const { Button, runs, to, notMoved, working, canRestart } = props;
    return h('div', { className: ROW, role: 'status', 'data-moved': to }, h('span', { className: WORDS }, `This folder was renamed to ${to}. ${runs} still uses the old path; restart in the new folder when it's idle.`, notMoved ? ` ${notMoved}` : ''), h('span', { className: 'flex shrink-0 gap-1' }, button(Button, { variant: 'outline', className: SMALL, disabled: working || !canRestart, title: working ? WAITS : 'Ends this session and resumes it in the new folder', onClick: props.onRestart }, 'Restart in the new folder'), button(Button, { variant: 'ghost', className: SMALL, onClick: props.onDismiss }, 'Dismiss')));
}
/** The kehikko's modules changed while this session ran (or its doors are at an old address): its tools are the old ones until it restarts. */
export function DoorsRow({ Button, added, removed, moved = [], working, onRestart }) {
    return h('div', { className: ROW, role: 'status', 'data-doors': true }, h('span', { className: WORDS }, doorsWords(added, removed, moved)), button(Button, { variant: 'outline', className: `${SMALL} shrink-0`, disabled: working, title: working ? WAITS : 'Ends this session and resumes it with the doors of this kehikko now', onClick: onRestart }, 'Restart'));
}
/** The person changed the project's other folders while this session ran: it has the old ones until it restarts. */
export function FoldersRow({ Button, working, onRestart }) {
    return h('div', { className: ROW, role: 'status', 'data-folders': true }, h('span', { className: WORDS }, 'The folders sessions may work in changed. That applies when the session restarts.'), button(Button, { variant: 'outline', className: `${SMALL} shrink-0`, disabled: working, title: working ? WAITS : 'Ends this session and resumes it with the folders set now', onClick: onRestart }, 'Restart'));
}
/** The session on screen ended: why, and Resume — or, `fresh`, a new conversation where it cannot be resumed. */
export function EndedRow({ Button, why, fresh = false, onResume, onNew }) {
    return h('div', { className: ROW, 'data-ended': true }, h('span', { className: 'text-muted-foreground truncate text-[11px]' }, why), h('span', { className: 'flex shrink-0 gap-1' }, fresh ? button(Button, { variant: 'outline', className: SMALL, 'data-start-new': true, onClick: onNew }, 'Start a new conversation') : button(Button, { variant: 'outline', className: SMALL, onClick: onResume }, 'Resume')));
}
/** The install did not finish: why, its log shown or hidden, and Try again. */
export function InstallFailedRow({ Button, failed, log, onLog, onTryAgain }) {
    return h('div', { className: ROW, 'data-install-failed': true }, h('span', { className: WORDS, 'data-install-why': true }, failed), button(Button, { variant: 'ghost', className: `${SMALL} shrink-0`, onClick: onLog }, log ? 'Hide the log' : 'See the log'), button(Button, { variant: 'outline', className: `${SMALL} shrink-0`, onClick: onTryAgain }, 'Try again'));
}
