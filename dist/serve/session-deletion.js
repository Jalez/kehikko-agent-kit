import { pendingDecisions } from '../run/decisions.js';
/** Read afresh on each check, including the final check before disconnect. */
export function sessionDeletion(options) {
    const entryOf = (path, id) => {
        const read = options.readPlaces(path);
        return read.ok && Object.hasOwn(read.value.sessions, id) ? read.value.sessions[id] : undefined;
    };
    return {
        program: options.program,
        place(path, key) {
            const read = options.readPlaces(path);
            if (!read.ok)
                return null;
            return { sessions: options.sessionsAt(read.value, key), own: options.ownOf(read.value, key) };
        },
        async title(path, id) {
            const one = entryOf(path, id);
            const kept = one?.customName || options.find(id)?.label || (one && options.savedTitle ? options.savedTitle(one) : one?.title || one?.label);
            if (kept)
                return kept;
            return (await options.sessions(path, [id])).find(said => said.id === id)?.label ?? '';
        },
        doing: options.doing ?? ((path, id) => {
            const run = options.find(id);
            const state = run?.state ?? null;
            const one = entryOf(path, id);
            if (state === 'working' || (state === null && (one?.working || run && one?.stated?.state === 'working')))
                return 'working';
            if (state === 'needs-you' || (state === null && run && one?.stated?.state === 'needs-you'))
                return 'needs-you';
            return null;
        }),
        decisionWaiting(path, id) {
            const one = entryOf(path, id);
            return options.decisionWaiting ? options.decisionWaiting(path, id, one) : Boolean(one && pendingDecisions(one).length);
        },
        disconnect(path, id) {
            const written = options.disconnect(path, id);
            return written.ok ? { ok: true } : written;
        },
        wouldForget: options.wouldForget,
        forget: options.forget,
    };
}
/** A program with no deletion command reports the same retained files at both steps. */
export function retainedRecord(files) {
    const report = async (path, id) => ({ removed: [], left: await files(path, id) });
    return { wouldForget: report, forget: report };
}
