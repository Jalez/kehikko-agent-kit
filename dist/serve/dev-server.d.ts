import { doors } from 'kehikot-module-protocol/serve';
import type { Upgradable } from './sockets.js';
interface DevServer {
    httpServer: (Upgradable & {
        once(event: 'listening', listener: () => void): unknown;
        address(): string | null | {
            port: number;
        };
    }) | null;
    config: {
        logger: {
            error(line: string): void;
            info(line: string): void;
            warn(line: string): void;
        };
    };
}
/** Keep host-only routes ahead of the page doors. Only the listening socket knows
 * the origin against which the session handshake must check Origin and Host. */
export declare function devServer<P>(src: string, prefer: number, options: Parameters<typeof doors>[0], servingAt: (origin: string) => void, serveSessions: (server: Upgradable, port: number, log: (line: string) => void) => void, plugins: {
    host: P;
    page: P[];
    start?: (warn: (line: string) => void) => void;
}): {
    base: string;
    plugins: (P | {
        name: string;
        apply: "serve";
        configureServer(server: DevServer): void;
    } | import("kehikot-module-protocol/serve").ServesPlugin | import("kehikot-module-protocol/serve").DoorsPlugin)[];
    resolve: {
        alias: {
            '@': string;
        };
    };
    server: {
        host: string;
        cors: false;
    };
};
export {};
