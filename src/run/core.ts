/**
 * The least of a module's port that every class of the Runs core drives: the clock, the log, the module's runs,
 * a run's state and the record. Not about watching, so the classes that come after the watch (viewers, tokens, a
 * run's lifecycle) take the same members through their own ports, each `extends CorePort<R, P>`.
 *
 * Types only: the members are `WatchPort`'s as they were, under the same names and signatures, so a module's port
 * that implements `WatchPort` implements this too. The record's shapes (`Read`, `Written`, `Edit`) and `State` are
 * still `run/watch`'s and are read from there.
 */

import type { Edit, Read, State, Written } from './watch.js'

/** What every class of the Runs core needs of the module: its clock and log, its runs and its record. */
export interface CorePort<R, P> {
  now(): number
  /** One line of the module's log, without its prefix. */
  log(line: string): void
  /** Run `run` once in `ms`, not holding the process open; the returned function cancels it. */
  schedule(run: () => void, ms: number): () => void

  /* The module's runs. */
  runs(): Iterable<R>
  find(id: string): R | null
  /** The activity list may have changed: said where it differs. */
  changed(): void
  /** Make that the run's state. */
  become(run: R, state: State | null): void

  /* The record, at the paths the module's record code keeps. */
  read(projectPath: string): Read<P>
  mark(projectPath: string, id: string, edit: Edit): Written
  markAll(projectPath: string, edits: Map<string, Edit>): Written
}
