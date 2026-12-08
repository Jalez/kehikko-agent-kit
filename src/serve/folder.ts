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

/** What a check of a folder says (the protocol's `taskFolder`, bound to the project). */
export type FolderCheck = (folder: string) => { ok: true; folder: string; env: Readonly<Record<string, string>> } | { ok: false; why: string }

/** Where a run goes: its working folder and what it adds to the environment, and the folder to record (null: the project). Or why not. */
export type RunFolder = { ok: true; cwd: string; env: Readonly<Record<string, string>>; folder: string | null } | { ok: false; why: string }

/** Said when a conversation is resumed and the folder it ran in can no longer be used. A close reason: short. */
export function folderGone(folder: string, why: string): string {
  return `This conversation ran in ${folder}, which cannot be used now: ${why} Nothing was started.`.slice(0, 600)
}

/** Where a start runs: the project with no folder, else the folder the host sent if the check takes it. */
export function startFolder(project: string, asked: unknown, check: FolderCheck): RunFolder {
  if (asked === undefined || asked === null) return { ok: true, cwd: project, env: {}, folder: null }
  if (typeof asked !== 'string' || asked === '') return { ok: false, why: 'The folder this was sent to is not a folder.' }
  const checked = check(asked)
  return checked.ok ? { ok: true, cwd: checked.folder, env: checked.env, folder: checked.folder } : { ok: false, why: checked.why }
}

/** Where a resume runs: where the conversation was started (checked again), or the project when it was started there. */
export function resumeFolder(project: string, recorded: string | null | undefined, check: FolderCheck): RunFolder {
  if (!recorded) return { ok: true, cwd: project, env: {}, folder: null }
  const checked = check(recorded)
  return checked.ok ? { ok: true, cwd: checked.folder, env: checked.env, folder: checked.folder } : { ok: false, why: folderGone(recorded, checked.why) }
}

/** The folder kept beside a conversation in a record, as read back: an absolute path, or none. */
export function folderOf(raw: { folder?: unknown } | null | undefined): { folder?: string } {
  const folder = raw?.folder
  return typeof folder === 'string' && folder.startsWith('/') && folder.length <= 1024 && !/[\u0000-\u001f]/.test(folder) ? { folder } : {}
}
