import { originFor, registerAt } from 'kehikot-module-protocol/serve';
/** Registration is an explicit action, separate from starting the server. */
export function registerModule({ ID, PREFERRED_PORT }, dir, port, write = registerAt, log = line => console.log(line)) {
    const written = write({ id: ID, origin: originFor(Number(port ?? PREFERRED_PORT)), dir });
    log(`registered: ${written.file} -> ${written.url} (${written.dir})`);
    if (written.was)
        log(`  (was ${written.was.url} in ${written.was.dir})`);
    log('Start the app with ./run.sh, then reload the host; it sweeps the directory on every read.');
}
/** Keep the host-only handler ahead of ordinary doors. Session callbacks follow
 * the bound port even when the preferred port was occupied. */
export async function serveModule(run, dir, { ID, PREFERRED_PORT }, doors, live, host, start) {
    const log = (line) => console.log(line);
    start?.(log);
    let port = PREFERRED_PORT;
    const sessions = live.sessionSockets(() => port, log);
    const running = await run({
        id: ID, prefer: PREFERRED_PORT, dir,
        manifest: doors.MANIFEST, answer: doors.answer, stream: doors.stream,
        build: doors.BUILD, ticket: doors.TICKET, maxBodyBytes: doors.MOST_READ,
        ours: doors.ours, sockets: sessions.sockets, before: host(log),
        onStop: () => live.theRuns(log).endAll(),
    });
    port = running.port;
    doors.servingAt(originFor(port));
    sessions.listening(port);
}
