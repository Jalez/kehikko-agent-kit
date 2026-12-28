import { promises } from 'node:fs';
/* ------------------------------------------------------------------------ *
 * Reading a transcript as it grows: only what is new, never the whole file
 * ------------------------------------------------------------------------ */
/** How much of the end of a transcript is read the first time, and after it was replaced. */
export const TAIL = 1024 * 1024;
/** Past this much growth between two reads, only the last `TAIL` of it is read. */
const LEAP = 4 * TAIL;
/** How many transcripts are remembered. */
const KEPT = 256;
/**
 * Transcripts read incrementally: the first look reads the last megabyte, every later one reads
 * only what was appended since (one `stat` when nothing was). Only whole lines are read; a line
 * still being written is read once it ends. A file that shrank or was replaced is read afresh.
 * Never throws: a file that cannot be read is null.
 */
export class TranscriptGauges {
    empty;
    consume;
    constructor(empty, consume) {
        this.empty = empty;
        this.consume = consume;
    }
    files = new Map();
    async read(file) {
        if (!file)
            return null;
        let info;
        try {
            info = await promises.stat(file);
        }
        catch {
            this.files.delete(file);
            return null;
        }
        let was = this.files.get(file);
        if (was && was.ino === info.ino && was.size === info.size && was.mtimeMs === info.mtimeMs)
            return was.gauge;
        if (!was || was.ino !== info.ino || info.size < was.offset)
            was = { ino: info.ino, size: 0, mtimeMs: 0, offset: Math.max(0, info.size - TAIL), gauge: this.empty() };
        else if (info.size - was.offset > LEAP)
            was = { ...was, offset: info.size - TAIL };
        const from = was.offset;
        try {
            const handle = await promises.open(file, 'r');
            try {
                const buffer = Buffer.alloc(info.size - from);
                const { bytesRead } = await handle.read(buffer, 0, buffer.length, from);
                const end = bytesRead > 0 ? buffer.lastIndexOf(0x0a, bytesRead - 1) : -1;
                if (end >= 0) {
                    was.gauge = this.consume(buffer.subarray(0, end).toString('utf8'), was.gauge);
                    was.offset = from + end + 1;
                }
            }
            finally {
                await handle.close();
            }
        }
        catch {
            return was.gauge;
        }
        was.ino = info.ino;
        was.size = info.size;
        was.mtimeMs = info.mtimeMs;
        this.files.delete(file);
        this.files.set(file, was);
        while (this.files.size > KEPT)
            this.files.delete(this.files.keys().next().value);
        return was.gauge;
    }
}
