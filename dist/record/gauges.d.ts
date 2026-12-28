/** How much of the end of a transcript is read the first time, and after it was replaced. */
export declare const TAIL: number;
/**
 * Transcripts read incrementally: the first look reads the last megabyte, every later one reads
 * only what was appended since (one `stat` when nothing was). Only whole lines are read; a line
 * still being written is read once it ends. A file that shrank or was replaced is read afresh.
 * Never throws: a file that cannot be read is null.
 */
export declare class TranscriptGauges<Gauge> {
    private readonly empty;
    private readonly consume;
    constructor(empty: () => Gauge, consume: (text: string, gauge: Gauge) => Gauge);
    private readonly files;
    read(file: string | null): Promise<Gauge | null>;
}
