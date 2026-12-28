/**
 * The least of a terminal the Runs core drives, and of a socket that watches one: the same in every agent
 * module, moved here from each module's `live.ts`. The module's pty spawns; the kit never does — it is handed
 * a `Spawn`, and ends only a pty it was handed.
 */
/** The process and everything it started: the group first, then the pty. */
export function kill(pty) {
    try {
        if (pty.pid > 1)
            process.kill(-pty.pid, 'SIGHUP');
    }
    catch {
        /* Already gone, or never had its own group. */
    }
    try {
        pty.kill();
    }
    catch {
        /* Same. */
    }
}
/** Whether this process is Bun, which is what decides the pty. */
export const underBun = typeof globalThis.Bun !== 'undefined';
/** Bun's own pty. Output arrives as bytes and is decoded as a stream, so a character split across two reads is whole. */
export function bunPty(spawn, exposeClosed, file, args, options, missingTerminal) {
    const decoder = new TextDecoder('utf-8');
    const data = [];
    const exits = [];
    /* Output that arrives before anyone listens is held, not lost: the prompt is printed at once. */
    const early = [];
    const env = {};
    for (const [key, value] of Object.entries(options.env))
        if (value !== undefined)
            env[key] = value;
    const proc = spawn([file, ...args], {
        cwd: options.cwd,
        env,
        terminal: {
            name: options.name,
            cols: options.cols,
            rows: options.rows,
            data: (_terminal, bytes) => {
                const chunk = decoder.decode(bytes, { stream: true });
                if (!chunk)
                    return;
                if (data.length === 0)
                    early.push(chunk);
                else
                    for (const listener of data)
                        listener(chunk);
            },
        },
    });
    const terminal = proc.terminal;
    if (!terminal)
        throw new Error(missingTerminal);
    void proc.exited.then((code) => {
        const exitCode = typeof code === 'number' ? code : 1;
        for (const listener of exits)
            listener({ exitCode });
        try {
            terminal.close();
        }
        catch {
            /* Closed already. */
        }
    });
    const pty = {
        pid: proc.pid,
        write: (text) => {
            if (!terminal.closed)
                terminal.write(text);
        },
        resize: (cols, rows) => terminal.resize(cols, rows),
        kill: (signal = 'SIGHUP') => {
            try {
                proc.kill(signal);
            }
            catch {
                /* Gone. */
            }
            try {
                terminal.close();
            }
            catch {
                /* Closed. */
            }
        },
        onData: (listener) => {
            data.push(listener);
            for (const chunk of early.splice(0))
                listener(chunk);
        },
        onExit: (listener) => {
            exits.push(listener);
        },
    };
    if (exposeClosed)
        Object.defineProperty(pty, 'closed', { enumerable: true, configurable: true, get: () => terminal.closed });
    return pty;
}
/** Keep native return values and extra exit fields out of the public adapter. */
export function nodePty(pty) {
    return {
        pid: pty.pid,
        write: (text) => pty.write(text),
        resize: (cols, rows) => pty.resize(cols, rows),
        kill: (signal) => pty.kill(signal),
        onData: (listener) => {
            pty.onData(listener);
        },
        onExit: (listener) => {
            pty.onExit(({ exitCode }) => listener({ exitCode }));
        },
    };
}
