/**
 * The restarts of the Runs core: what tells a person a running session would be started differently now, and a
 * restart on their press — the same in every agent module, moved here from each module's `live.ts` (its `Runs`).
 * Whether the project's other folders changed since a run started (`foldersChanged`, `settingsSaved`), which doors
 * it would be given now (`doorsChanged`), ending one to be resumed (`restartIn`), and what the program says is
 * running beside it (`running`, `others`).
 *
 * Driven through the module's port (`RestartsPort`): the project's folders, the host's doors, the program's list of
 * processes. The process is ended with the kit's `kill`; the module resumes it as it resumes any.
 */
import { runHome } from './project.js';
import { kill } from './pty.js';
export class Restarts {
    port;
    constructor(port) {
        this.port = port;
    }
    get listing() {
        if (!this.port.listing)
            throw new Error('this module asks what is running its own way');
        return this.port.listing;
    }
    /**
     * Whether the project's other folders are not the ones `run` was started with: a change the person made applies
     * when the session restarts. Compared as a start gives them (its project's, wherever it runs). Never for a view
     * of a session started elsewhere: it was given no folders of this module's.
     */
    foldersChanged(run) {
        if (run.what !== 'session' || run.ended || (run.joined && !run.owned))
            return false;
        const now = this.port.folders(run.projectPath);
        const had = run.folders ?? [];
        return !(now.length === had.length && now.every((one, n) => one === had[n]));
    }
    /**
     * The person saved the project's settings: each running session of that project whose other folders are now not
     * the ones it has is told so, for the line that offers a restart, and told again when they are the same once more.
     */
    settingsSaved(projectPath) {
        for (const run of this.port.runs()) {
            if (run.what !== 'session' || run.projectPath !== projectPath)
                continue;
            const changed = this.foldersChanged(run);
            for (const viewer of run.viewers)
                viewer.say({ session: run.settled ?? run.id, folders: changed ? 'changed' : 'same' });
        }
    }
    /**
     * Which doors a running session would be given now that it was not, and which it has that its kehikko no longer
     * holds — by name, for the line that offers a restart. Null when it was given none, or the host does not answer.
     */
    async doorsChanged(id) {
        const run = this.port.find(id);
        if (!run?.token)
            return null;
        const kehikko = run.at?.kehikko && 'key' in run.at.kehikko ? run.at.kehikko.key : null;
        const now = await this.port.doorsAt(run, kehikko).catch(() => null);
        if (!now)
            return null;
        const had = new Set(run.doors.map((door) => door.name));
        /* As a session would be given them now: with this module's own. */
        const has = new Set(this.port.withOwn(now, run.token).map((door) => door.name));
        return { added: [...has].filter((name) => !had.has(name)), removed: [...had].filter((name) => !has.has(name)) };
    }
    /**
     * End a session whose project's folder was renamed under it, so that it is resumed in the new folder: only on a
     * person's press, and never while it is working. Its viewers are closed and open it again, which resumes the same
     * session with the new folder as its working directory. A sentence when it is not done.
     */
    restartIn(id, why = 'moved') {
        const run = this.port.find(id);
        if (!run)
            return 'That session is not running.';
        if (why === 'moved' && run.cwd === runHome(run))
            return 'That session already runs in its project’s folder.';
        const refused = this.port.refuses?.(run, why);
        if (refused)
            return refused;
        if (run.state === 'working')
            return 'It is working. Restart it when it is idle.';
        run.restarting = true;
        this.port.log(`${run.settled ?? run.id} is ended by a person to be resumed ${why === 'doors' ? 'with the doors of its kehikko now' : why === 'folders' ? 'with the project’s other folders now' : `in ${run.projectPath}`}`);
        const stopping = this.port.stops?.(run);
        if (stopping)
            void stopping.finally(() => kill(run.pty));
        else
            kill(run.pty);
        return true;
    }
    /** What the program says is running, asked now. Not asked of a copy that cannot answer, and that is said as what it is. */
    async running(file = this.listing.located()) {
        if (!file)
            return { known: false, why: 'failed' };
        if (!(await this.listing.supports(file)).lists)
            return { known: false, why: 'too-old' };
        return this.listing.active(file).catch(() => ({ known: false, why: 'failed' }));
    }
    /**
     * Of what is running, the processes that hold this session and are not this module's own: the background one if
     * there is one — a view of it starts nothing, so it is always the one to take — and otherwise a process with a
     * terminal of its own.
     */
    others(running, session) {
        if (!running.known)
            return { background: null, open: null };
        const mine = new Set([...this.port.runs()].map((run) => run.pty.pid));
        const there = running.active.filter((one) => one.session === session && !(one.pid !== null && mine.has(one.pid)));
        return { background: there.find((one) => one.kind === 'background' && one.handle) ?? null, open: there.find((one) => !(one.kind === 'background' && one.handle)) ?? null };
    }
}
