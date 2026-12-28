/** Publish before starting delivery, which may re-enter through the host. */
export function processRuns(key, options) {
    const held = globalThis;
    if (held[key])
        return held[key];
    const runs = options.create(async (file, args, settings) => {
        const { spawnPty } = await options.load();
        return spawnPty(file, args, { name: options.terminal, ...settings });
    });
    held[key] = runs;
    const delivery = options.delivery(runs);
    runs.delivery = delivery;
    delivery.start();
    options.projects(runs).start();
    options.afterProjects?.();
    const reminder = options.remind;
    if (reminder)
        setInterval(() => reminder.tick(runs), reminder.every).unref?.();
    try {
        const count = options.sweep();
        if (count)
            options.swept(count);
    }
    catch {
        // Best effort. The next process can sweep leftovers.
    }
    options.ready?.();
    process.on('exit', () => runs.endAll());
    for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
        process.once(signal, () => {
            runs.endAll();
            if (process.listenerCount(signal) === 0)
                process.exit(0);
        });
    }
    return runs;
}
function recorded(read, project, id) {
    const result = read(project);
    return result.ok && Object.hasOwn(result.value.sessions, id) ? result.value.sessions[id] : undefined;
}
/** Opening consumes the interrupted turn, even when the provider cannot send a prompt. */
export function openedTurn(project, id, read, mark, now, prompt) {
    if (!id)
        return;
    const entry = recorded(read, project, id);
    const line = entry?.resumeLine ? prompt() : undefined;
    if (entry?.resumeLine || entry?.cutOff?.open.some(one => one.kind === 'turn')) {
        mark(project, id, one => {
            if (line)
                one.resumed = { at: new Date(now()).toISOString(), told: true };
            delete one.resumeLine;
            if (one.cutOff)
                one.cutOff = { ...one.cutOff, open: one.cutOff.open.filter(cut => cut.kind !== 'turn') };
            return true;
        });
    }
    return line;
}
export function foregroundSession(options) {
    const { where, folders, refused, ...session } = options;
    return {
        ...session, cwd: where.cwd, folder: where.folder,
        ...(folders.length ? { folders } : {}),
        ...(refused.length ? { leftOut: refused } : {}),
        joined: null, config: null, owned: false, kept: null, status: null, idleAt: 0,
    };
}
export function announceSession(run, port) {
    const { settled, copyOf, unchecked, leftOut } = run;
    if (settled && recorded(port.readPlaces, run.projectPath, settled)?.turned)
        run.turned = true;
    port.watch();
    const { file, tells, skills, line, brief, folders } = port;
    const label = settled ? `resume ${settled}` : brief ? '(new, a task with its brief)' : '(new)';
    const count = (n, what) => n ? `, ${n} ${what}${n === 1 ? '' : 's'}` : '';
    const details = (tells ? ', asked to report' : '') + count(run.doors.length, 'door') + count(skills, 'skill')
        + (line ? ', told it was cut off' : '') + (folders?.length ? `, with ${folders.join(', ')}` : '');
    port.log(`${file} ${label}${details} in ${run.projectPath} (pid ${run.pty.pid})`);
    if (copyOf)
        port.log(`${settled} is open in another process (pid ${copyOf.pid ?? '?'}) and a person chose to open it here anyway`);
    if (unchecked) {
        port.log(`${settled} was resumed without asking whether it is open elsewhere — ${unchecked === 'too-old' ? 'this copy cannot be asked' : 'the asking failed'}`);
        run.screen.write(port.uncheckedLine(unchecked));
    }
    if (leftOut?.length) {
        port.log(`${settled ?? run.id} was started without folders on its project's list — ${leftOut.join(' ')}`);
        run.screen.write(port.refusedLine(leftOut));
    }
}
