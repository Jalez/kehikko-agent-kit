export declare function callTool(said: string, doors: ReadonlyMap<string, string>, client: string, out: (text: string) => void, metadata?: Record<string, unknown>): Promise<void>;
export declare function terminalReports(app: string, enabled: boolean, write: (text: string) => void): {
    last: () => string;
    report(state: string): void;
};
export declare function progressDots(out: (text: string) => void): {
    start(): void;
    quiet(): void;
};
export declare function trustLine(buffer: string, typed: AsyncIterator<unknown>, eof: () => never): Promise<{
    answer: string;
    rest: string;
}>;
/** Help and tool calls stay on the terminal. Only ordinary input starts a turn. */
export declare function terminalInput(said: string, doors: ReadonlyMap<string, string>, client: string, out: (text: string) => void, turn: (said: string) => Promise<void>): Promise<void>;
