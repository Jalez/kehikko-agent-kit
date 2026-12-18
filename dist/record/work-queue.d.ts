import type { WorkQueue } from 'kehikot-module-protocol';
import { type KeptWorkQueue } from '../serve/work-queue.js';
/**
 * Where the last work queue found is kept on disk (`KeptWorkQueue` of `serve/work-queue`), so a process
 * that starts while the host is still away still knows it for the note after a restart. The file is
 * the module's: it passes its path in, and nothing else is read or written.
 */
/** The work queue kept on disk; null when none is, or it does not parse. Never throws. */
export declare function readKeptWorkQueue(file: string): WorkQueue | null;
/** The work queue kept in `file`, for the lookup: read at start, written when it changes; kept in memory only when the write fails. */
export declare function keptAt(file: string): KeptWorkQueue;
