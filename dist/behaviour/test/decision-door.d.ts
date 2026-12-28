type HookAnswer = (method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | null, ticket: string | null) => Promise<{
    raw?: {
        bytes: unknown;
    } | null;
    status: number;
} | null>;
/** Record what the real context hook allowed to leave the shell, including empty requests. */
export declare function decisionDoor<Server>(answer: HookAnswer, serve: (options: {
    hostname: string;
    port: number;
    fetch(request: Request): Promise<Response>;
}) => Server): {
    server: Server;
    bodies: string[];
    replies: string[];
};
export {};
