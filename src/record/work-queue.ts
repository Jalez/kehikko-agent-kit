import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

import type { WorkQueue } from 'kehikot-module-protocol'

import { readWorkQueue, type KeptWorkQueue } from '../serve/work-queue.js'

/**
 * Where the last work queue found is kept on disk (`KeptWorkQueue` of `serve/work-queue`), so a process
 * that starts while the host is still away still knows it for the note after a restart. The file is
 * the module's: it passes its path in, and nothing else is read or written.
 */

/** The work queue kept on disk; null when none is, or it does not parse. Never throws. */
export function readKeptWorkQueue(file: string): WorkQueue | null {
  try {
    return readWorkQueue(JSON.parse(readFileSync(file, 'utf8')))
  } catch {
    return null
  }
}

/** The work queue kept in `file`, for the lookup: read at start, written when it changes; kept in memory only when the write fails. */
export function keptAt(file: string): KeptWorkQueue {
  return {
    read: () => readKeptWorkQueue(file),
    write: (queue) => {
      try {
        mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
        const temporary = `${file}.${process.pid}.tmp`
        writeFileSync(temporary, JSON.stringify(queue), { mode: 0o600 })
        renameSync(temporary, file)
      } catch {
        /* Kept in memory only. */
      }
    },
  }
}
