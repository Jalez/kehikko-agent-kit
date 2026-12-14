/**
 * Which project a run belongs to, where it runs, and where a conversation is running that the module did not
 * start: the same in every agent module, moved here from each module's `live.ts`. Pure: what is read off the
 * disk (a project's id, whether a folder is there) is the module's, passed in.
 */

import type { TaskStep } from 'kehikot-module-protocol'

/** A conversation's place, as the module's record says it: what `/api/kehikot/place` answers. */
export interface RecordedPlace {
  conversation: string
  epic: string | null
  parts: string[]
  /** The kehikko's key; null for a place with none, or filed under an older host's row number. */
  kehikko: string | null
  /** The whole space path by ids, root first (`[]` is Root): at every depth, never cut to its depth-2 ancestor (the kit's `placeAnswer`). */
  space: string[]
  /** The step it was started for (protocol 2.124.0): a hint the host checks against its own record of the start. Absent for none. */
  step?: TaskStep
}

export type Refusal = { code: number; why: string; elsewhere?: Elsewhere }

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
export function sameProject(
  run: { projectPath: string; projectId: string | null },
  root: string,
  id: string | null,
  idAt: (projectPath: string) => string | null,
  there: (path: string) => boolean,
): boolean {
  if (id && run.projectId) return id === run.projectId
  if (run.projectPath === root) return true
  if (!run.projectId) return false
  if (there(run.projectPath)) return false
  return idAt(root) === run.projectId
}

/** The sentence for a session whose project's folder was renamed under it: the run's word to its viewers. */
export function movedWord(run: { cwd: string; projectPath: string; folder?: string | null }): { moved: string | null; cwd: string } {
  return { moved: run.cwd && run.cwd !== runHome(run) ? run.projectPath : null, cwd: run.cwd }
}

/** Where a run belongs: the folder it was started in (a task's worktree), else its project's. */
export const runHome = (run: { projectPath: string; folder?: string | null }): string => run.folder ?? run.projectPath

/** What a program's list of processes calls one: a background session, one in a terminal, or something else. */
export type ActiveKind = 'background' | 'interactive' | 'other'

/**
 * Where a session is running that this module did not start, as a page is
 * told it: what the program said, and nothing read off a process table.
 */
export interface Elsewhere {
  kind: ActiveKind
  /** The program's own word for the kind. */
  called: string
  pid: number | null
  cwd: string
  /** Since when, in milliseconds, or null when the program did not say. */
  since: number | null
  name: string
}

export const elsewhereOf = (one: { kind: ActiveKind; called: string; pid: number | null; cwd: string; startedAt: number | null; name: string }): Elsewhere => ({ kind: one.kind, called: one.called, pid: one.pid, cwd: one.cwd, since: one.startedAt, name: one.name })
