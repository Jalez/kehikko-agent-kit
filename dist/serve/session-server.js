import { wakeMessages, TURN_EVENTS } from 'kehikot-module-protocol';
import { answersQuestion } from './answer-wake.js';
import { deliveryOf } from './delivery.js';
import { sessionServers } from './sockets.js';
import { fenced } from '../run/fence.js';
import { CLOSED } from '../run/opening.js';
import {} from '../run/pty.js';
import { askHost, hostPlace, watchKnownProjects } from 'kehikot-module-protocol/serve';
import { stepRecorder } from '../record/turns.js';
import { processRuns } from '../run/session.js';
import { ACTIVITY_LABEL, clip } from '../run/rows.js';
export function noticeAsks(end) {
    const says = TURN_EVENTS.find((one) => one.id === end.event)?.says ?? 'Waiting for you';
    return clip(end.label ? `${says}: ${end.label}` : says, ACTIVITY_LABEL);
}
export const SOCKET = '/session';
export const TERM = 'xterm-256color';
export const SCROLLBACK = 5000;
export const REMIND_EVERY = 5_000;
export const ASLEEP_FOR = 24 * 60 * 60_000;
export const CUTOFF_TAIL = 1024 * 1024;
export const RESUME_SETTING = 'Resume conversations cut off by a restart';
/** Libraries are loaded by the module, so server startup never needs a terminal. */
export async function screenOf(cols, rows, libraries) {
    const [xterm, addon] = await libraries;
    const { Terminal } = xterm.default ?? xterm;
    const { SerializeAddon } = addon.default ?? addon;
    const terminal = new Terminal({ cols, rows, scrollback: SCROLLBACK, allowProposedApi: true });
    const serializer = new SerializeAddon();
    terminal.loadAddon(serializer);
    return {
        write: (data, done) => terminal.write(data, done),
        resize: (c, r) => terminal.resize(c, r),
        serialize: () => serializer.serialize(),
        dispose: () => terminal.dispose(),
    };
}
export function projectWatcher(module, projectRoot) {
    return function keptProjects(runs, options = {}) {
        return watchKnownProjects({
            module,
            know: (path) => {
                const root = projectRoot(path);
                if (root.ok)
                    runs.know(root.value);
            },
            ...options,
        });
    };
}
export function sessionProcess(key, module, log, port) {
    return processRuns(key, {
        terminal: TERM,
        load: port.load,
        create: (spawn) => new port.Runs({
            log,
            spawn,
            screen: port.headless,
            services: port.askedProviders(module),
            recorder: stepRecorder({ module, hostPlace, askHost }),
        }),
        delivery: (runs) => port.deliveryOf(runs, log),
        projects: (runs) => port.keptProjects(runs, { log }),
        afterProjects: port.afterProjects,
        remind: { every: REMIND_EVERY, tick: (runs) => runs.remindStalls() },
        sweep: port.sweepKits,
        swept: (swept) => log(`${module.slice(module.lastIndexOf('.') + 1)}: removed ${swept} session folder${swept === 1 ? '' : 's'} a stopped process left behind`),
    });
}
export function serverFor(module, port) {
    const key = Symbol.for(module + '.runs');
    const headless = (cols, rows) => screenOf(cols, rows, port.libraries());
    const theRuns = (log = () => { }) => sessionProcess(key, module, log, { ...port, headless });
    return { theRuns, headless };
}
export const TELL_ENV = { port: 'KEHIKOT_TELL_PORT', secret: 'KEHIKOT_TELL_SECRET', session: 'KEHIKOT_TELL_SESSION' };
export const quoted = (text) => `'${text.replace(/'/g, `'\\''`)}'`;
export function tellCommand(defaultScript) {
    return (event, script = defaultScript) => `/bin/sh ${quoted(script)} ${event}`;
}
export function localServer(module, opening, port) {
    const server = serverFor(module, port);
    const name = module.slice(module.lastIndexOf('.') + 1);
    const sockets = sessionServers(name, SOCKET, fenced, server.theRuns, opening, async (runs, said, viewer) => {
        if (said.what === 'install')
            return runs.install(said, viewer);
        if (said.what === 'watch')
            return runs.watchOne?.(said, viewer) ?? { code: CLOSED.refused, why: 'This module does not support a terminal watch.' };
        return runs.open(said, viewer);
    });
    return { ...server, ...sockets };
}
export function localDelivery(module) {
    return (runs, log = () => { }, sessions = () => runs.deliverySessions(), ask = askHost) => deliveryOf(module, runs, log, sessions, ask);
}
export function terminalLibraries(load, serialize) {
    return () => Promise.all([load(), serialize()]);
}
export function terminalServer(module, opening, root, port) {
    const keptProjects = projectWatcher(module, root);
    const deliveryOf = localDelivery(module);
    const server = localServer(module, opening, { ...port, keptProjects, deliveryOf });
    return { ...server, keptProjects, deliveryOf };
}
/** Limit a question-only wake to a direct answer. Each module still owns its writer and acknowledgement policy. */
export function questionFilter(runs) {
    return (token, data) => {
        if (!runs.answersOnly.has(token))
            return data;
        const once = runs.wakes.mayWakeFor(token);
        const messages = wakeMessages(data).filter((one) => answersQuestion(one, once));
        return { ...data, messages, unread: messages.length };
    };
}
