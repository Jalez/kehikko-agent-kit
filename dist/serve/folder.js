/**
 * Where a conversation runs (protocol 2.117.0, `agent.tasks` `takes: ['folder']`): in the folder the host sent
 * for it — the space's worktree — and, every time it is resumed, in that same folder again. The same rule in
 * every agent module, with the check of a folder passed in (the protocol's `taskFolder`, which reads the disk;
 * nothing here does):
 *
 * - a start with no folder runs in the project, as a start always did;
 * - a start with a folder runs there, with the environment the check gives (`GIT_CEILING_DIRECTORIES`, so git
 *   there can never act on the checkout above), or is DECLINED in the check's words — never run elsewhere
 *   instead;
 * - a resume runs where the conversation was started, checked again (a worktree is removed, what is at a path
 *   changes), or is refused in plain words naming the folder — never resumed in the project instead, where it
 *   would see another branch's files as its own.
 *
 * What the module records is the folder (`folder` beside the conversation in its record), never its checkout's
 * `.kehikot`: a project's data is the project's, read from the project folder alone.
 */
/** Said when a conversation is resumed and the folder it ran in can no longer be used. A close reason: short. */
export function folderGone(folder, why) {
    return `This conversation ran in ${folder}, which cannot be used now: ${why} Nothing was started.`.slice(0, 600);
}
/** Where a start runs: the project with no folder, else the folder the host sent if the check takes it. */
export function startFolder(project, asked, check) {
    if (asked === undefined || asked === null)
        return { ok: true, cwd: project, env: {}, folder: null };
    if (typeof asked !== 'string' || asked === '')
        return { ok: false, why: 'The folder this was sent to is not a folder.' };
    const checked = check(asked);
    return checked.ok ? { ok: true, cwd: checked.folder, env: checked.env, folder: checked.folder } : { ok: false, why: checked.why };
}
/** Where a resume runs: where the conversation was started (checked again), or the project when it was started there. */
export function resumeFolder(project, recorded, check) {
    if (!recorded)
        return { ok: true, cwd: project, env: {}, folder: null };
    const checked = check(recorded);
    return checked.ok ? { ok: true, cwd: checked.folder, env: checked.env, folder: checked.folder } : { ok: false, why: folderGone(recorded, checked.why) };
}
/** The folder kept beside a conversation in a record, as read back: an absolute path, or none. */
export function folderOf(raw) {
    const folder = raw?.folder;
    return typeof folder === 'string' && folder.startsWith('/') && folder.length <= 1024 && !/[\u0000-\u001f]/.test(folder) ? { folder } : {};
}
/**
 * The module's program, asked about each conversation in the folder it ran in: `folderFor` says it (the folder
 * recorded on the conversation at birth, `folderOf`, or the one its live run has), and the project is the fallback
 * for a conversation with none — every record from before a module took a folder. The one rule in every module:
 * a program files a conversation by the folder it ran in, so it is found there and nowhere else.
 *
 * `sessions(project, ids)` lists the project's own as before, and adds each asked id that ran elsewhere, asked
 * of its folder. Everything else of the program is as it was.
 */
export function inFolders(program, folderFor) {
    const where = (project, id) => folderFor(project, id) ?? project;
    const wrapped = Object.create(program);
    wrapped.settled = (project, id, since) => program.settled(where(project, id), id, since);
    if (program.topOf)
        wrapped.topOf = (project, id) => program.topOf(where(project, id), id);
    wrapped.sessions = (async (project, also = []) => {
        /* Each id's folder asked ONCE: `folderFor` reads the module's record, and a project with hundreds of spaces
           names hundreds of conversations. Asking twice per id doubled a cost that grows with the project. */
        const away = new Map();
        const own = [];
        for (const id of also) {
            const folder = folderFor(project, id);
            if (folder && folder !== project)
                away.set(folder, [...(away.get(folder) ?? []), id]);
            else
                own.push(id);
        }
        const listed = await program.sessions(project, own);
        if (!away.size)
            return listed;
        const seen = new Set(listed.map((one) => one.id));
        const out = [...listed];
        for (const [folder, ids] of away) {
            for (const one of await program.sessions(folder, ids)) {
                if (ids.includes(one.id) && !seen.has(one.id)) {
                    seen.add(one.id);
                    out.push(one);
                }
            }
        }
        return out;
    });
    return wrapped;
}
