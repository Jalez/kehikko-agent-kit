export declare function windowFor(said: number | null): {
    window: number;
    sure: boolean;
};
export declare const windowPercent: (tokens: number, window: number) => number;
export declare const percentOf: (tokens: number, window: number) => number;
/** One request's own numbers. `input` is what was sent new, `cacheRead` and `cacheWrite` what the prompt cache read and wrote. */
export interface Usage {
    input: number;
    cacheRead: number;
    cacheWrite: number;
    output: number;
}
export interface Compaction {
    at: number | null;
    trigger: string;
    before: number | null;
    after: number | null;
}
/** Last request and compaction state for records that carry their own token total. */
export interface Gauge {
    model: string | null;
    usage: Usage | null;
    tokens: number | null;
    window: number | null;
    usageAt: number | null;
    compactions: number;
    last: Compaction | null;
    compactedSince: boolean;
    personTurn: boolean;
    cost: number | null;
    costSince: boolean;
}
export declare const emptyGauge: () => Gauge;
export declare const count: (value: unknown) => number;
export declare const timeOf: (value: unknown) => number | null;
export declare function readTranscript<Gauge>(text: string, gauge: Gauge, pattern: RegExp, readRow: (gauge: Gauge, row: Record<string, unknown>) => Gauge): Gauge;
export interface Context<Source extends string = string> {
    tokens: number | null;
    window: number;
    windowSure: boolean;
    percent: number | null;
    compactAt: number;
    warnAt: number;
    effective: number;
    soon: boolean;
    model: {
        id: string;
        name: string;
    } | null;
    cost: {
        usd: number;
        live: boolean;
    } | null;
    compacted: {
        times: number;
        last: Compaction;
    } | null;
    afterCompact: boolean;
    split: Usage | null;
    from: Source;
    at: number | null;
}
export declare function gaugeContext<Source extends string>(gauge: Gauge | null, from: Source, thresholds: (window: number) => Pick<Context, 'compactAt' | 'warnAt' | 'effective'>, modelName: (id: string) => string): Context<Source> | null;
export declare function tokensSaid(tokens: number): string;
export declare function costSaid(usd: number): string;
interface MeterWords {
    empty?: string;
    emptyTitle?: string;
    modelWindow?: boolean;
    tokensOnly?: boolean;
    unknownThreshold?: boolean;
    cost?: string;
}
export declare function meterWords(context: Context, words?: MeterWords): {
    percent: string;
    line: string;
    warning: string | null;
    title: string;
};
export {};
