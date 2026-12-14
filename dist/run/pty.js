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
