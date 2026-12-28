import { attachedIds, AttachmentConflict } from '../record/belong.js';
import { ORPHANED } from '../serve/top.js';
/** One per run manager. Concurrent viewers share parent lookup and launch, but attach separately. */
export class SessionOpener {
    resolving = new Map();
    starting = new Map();
    async open(asked, viewer, port) {
        const { projectRoot, readPlaces, placeKey, CLOSED } = port;
        const root = projectRoot(asked.projectPath);
        if (!root.ok)
            return { code: CLOSED.refused, why: root.error };
        const projectPath = root.value;
        if (!asked.session) {
            const read = readPlaces(projectPath);
            if (!read.ok)
                return { code: CLOSED.refused, why: read.error };
            const attached = attachedIds(read.value, placeKey(asked.place));
            if (attached.length > 1)
                return { code: CLOSED.refused, why: new AttachmentConflict().message };
            if (attached.length)
                asked = { ...asked, session: attached[0] };
        }
        port.know(projectPath);
        /* A sub-agent's conversation recorded as the place's (the kit's rule, the same in every agent module): never
           resumed by itself but as the conversation that spawned it, which the record is rewritten to; one whose parent
           is not here is said in plain words. */
        if (asked.session && !port.find(asked.session)) {
            const key = JSON.stringify([projectPath, asked.session]);
            const lookup = this.resolving.get(key) ?? port.topOf(projectPath, asked.session);
            this.resolving.set(key, lookup);
            const top = await lookup.finally(() => {
                if (this.resolving.get(key) === lookup)
                    this.resolving.delete(key);
            });
            if (top && 'code' in top)
                return top;
            if (top && 'orphan' in top)
                return { code: CLOSED.orphaned, why: ORPHANED };
            if (top && top.id !== asked.session) {
                viewer.say({ session: top.id });
                asked = { ...asked, session: top.id };
            }
        }
        const running = asked.session ? port.find(asked.session) : null;
        if (running) {
            if (running.switchedTo)
                return { code: CLOSED.refused, why: 'This terminal switched conversations. Close it before reopening the original conversation.' };
            if (!port.claim(running, projectPath, asked.projectId ?? null))
                return { code: CLOSED.refused, why: 'That session is running in another project.' };
            port.remember(running, asked.place);
            port.attach(running, viewer, asked.cols, asked.rows, 'attached', !asked.unwatched);
            return running;
        }
        const id = asked.session ?? port.newId();
        const inFlight = this.starting.get(id);
        const started = inFlight ?? port.start(projectPath, id, asked);
        if (!inFlight) {
            this.starting.set(id, started);
            const release = () => this.starting.delete(id);
            void started.then(release, release);
        }
        const run = await started;
        if ('code' in run) {
            /* Said before the socket closes: a close reason is 123 bytes, and this is what the page asks its person with. */
            if (run.elsewhere)
                viewer.say({ elsewhere: run.elsewhere, session: id });
            return run;
        }
        port.attach(run, viewer, asked.cols, asked.rows, inFlight ? 'attached' : run.joined && !run.owned ? 'background' : run.copyOf ? 'copy' : run.settled ? 'resumed' : 'new', !asked.unwatched);
        return run;
    }
}
