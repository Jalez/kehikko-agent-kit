/**
 * A file is written only when its bytes change. A work machine's antivirus scans every file that changes,
 * so a module that rewrites a record with what it already holds, or writes twice where once would do, costs
 * the person time for nothing. Two rules, the same in every module:
 *
 * - No change, no write: what would be written is compared with what the file holds, and an equal one is
 *   not written (`writeWhenChanged`).
 * - One write per change: everything a module changes in one file while it handles one event is written
 *   once, at the end of that event (`HeldWrites`), not once per edit.
 *
 * Where the files are, and how they are read and written (a temporary file and a rename, a mode), are the
 * module's (`TextFiles`): this file reads and writes nothing itself.
 */

/** How a module reads and writes one of its files. `read` is null for a file that is not there or cannot be read; `write` throws when it cannot write. */
export interface TextFiles {
  read(file: string): string | null
  write(file: string, text: string): void
}

/** Write `text` into `file` unless the file already holds exactly that. True when it was written. Throws what `write` throws. */
export function writeWhenChanged(files: TextFiles, file: string, text: string): boolean {
  if (files.read(file) === text) return false
  files.write(file, text)
  return true
}

/** Runs `flush` once the event being handled is over: by default after the code running now, before any timer or I/O. */
export type Later = (flush: () => void) => void

/**
 * Writes held until the event being handled is over, then each file written once, and only when what it
 * would hold differs from what it holds.
 *
 * `read` answers what was last given to `write`, held or not, so a module that reads, changes and writes
 * again in the same event sees its own change: a read-modify-write stays one, with nothing awaited in the
 * middle. A write that fails is said to `failed` (the module logs it) and is let go of: what is read then
 * is what the file holds, as if the change had never been made.
 *
 * `flush` writes everything held now: a module calls it before it exits, so nothing held is lost.
 */
export class HeldWrites {
  private readonly held = new Map<string, string>()
  private due = false

  constructor(
    private readonly files: TextFiles,
    private readonly failed: (file: string, error: unknown) => void = () => {},
    private readonly later: Later = queueMicrotask,
  ) {}

  /** What `file` holds, or will once what is held is written. */
  read(file: string): string | null {
    return this.held.has(file) ? this.held.get(file)! : this.files.read(file)
  }

  /** Hold `text` for `file`, to be written once the event is over. Nothing is held when the file already holds it. */
  write(file: string, text: string): void {
    if (this.read(file) === text) return
    this.held.set(file, text)
    if (this.due) return
    this.due = true
    this.later(() => this.flush())
  }

  /** Whether anything is waiting to be written. */
  pending(): boolean {
    return this.held.size > 0
  }

  /** Write what is held now, each file once; a file whose bytes are already those is left as it is. */
  flush(): void {
    this.due = false
    for (const [file, text] of [...this.held]) {
      this.held.delete(file)
      try {
        writeWhenChanged(this.files, file, text)
      } catch (error) {
        this.failed(file, error)
      }
    }
  }
}
