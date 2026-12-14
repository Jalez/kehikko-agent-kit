/**
 * Which project a run belongs to, where it runs, and where a conversation is running that the module did not
 * start: the same in every agent module, moved here from each module's `live.ts`. Pure: what is read off the
 * disk (a project's id, whether a folder is there) is the module's, passed in.
 */
/**
 * Whether a run belongs to the project at `root` (resolved), asked by `id` when the asker knows it.
 *
 * ## A project whose folder is renamed while a session runs
 *
 * The host gives every project a permanent id (protocol 2.1.0) and, after a rename, sends the new
 * folder with the same id. The process keeps running — macOS keeps its working directory through the
 * rename — so the run is still this project's, at a new path. The path alone cannot say so, and a
 * path alone can also be wrong the other way: another project put where an old one was. So:
 *
 *   - both ids known: the ids decide, and nothing else;
 *   - the same folder, with an id missing on one side: the same project, as before ids;
 *   - otherwise only when the run's folder is gone AND the asked folder's `.kehikot/project.json`
 *     names the run's id — the case of an asker that sent no id (an agent through the MCP door, an
 *     older host).
 *
 * Never by string equality alone when both sides have an id. `idAt` reads a folder's project id and
 * `there` says whether a folder exists: the module's, which reads the disk.
 */
export function sameProject(run, root, id, idAt, there) {
    if (id && run.projectId)
        return id === run.projectId;
    if (run.projectPath === root)
        return true;
    if (!run.projectId)
        return false;
    if (there(run.projectPath))
        return false;
    return idAt(root) === run.projectId;
}
/** The sentence for a session whose project's folder was renamed under it: the run's word to its viewers. */
export function movedWord(run) {
    return { moved: run.cwd && run.cwd !== runHome(run) ? run.projectPath : null, cwd: run.cwd };
}
/** Where a run belongs: the folder it was started in (a task's worktree), else its project's. */
export const runHome = (run) => run.folder ?? run.projectPath;
export const elsewhereOf = (one) => ({ kind: one.kind, called: one.called, pid: one.pid, cwd: one.cwd, since: one.startedAt, name: one.name });
