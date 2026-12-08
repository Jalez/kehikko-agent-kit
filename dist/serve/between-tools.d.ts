/** How long a session goes between tool calls without being told, at most, when no knock came. */
export declare const BETWEEN_TOOLS_EVERY_MS = 60000;
export interface BetweenTools {
    /** The host knocked for this project (`deliver`): every session of it asks at its next tool call. */
    knocked(project: string): void;
    /** Whether a session (by its token) in a project should ask the host now, between two tool calls. */
    due(token: string, project: string): boolean;
    /** The session was just told (at a start, a prompt or between tool calls). */
    told(token: string): void;
}
/** One per module process. `now` and `everyMs` for tests. */
export declare function betweenTools(options?: {
    now?: () => number;
    everyMs?: number;
}): BetweenTools;
