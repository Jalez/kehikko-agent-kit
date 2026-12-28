export declare class StatusStream {
    private readonly limit;
    constructor(limit: number);
    private carry;
    feed(chunk: string): string[];
}
