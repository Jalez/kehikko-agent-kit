import { doors, originFor, serves } from 'kehikot-module-protocol/serve';
/** Keep host-only routes ahead of the page doors. Only the listening socket knows
 * the origin against which the session handshake must check Origin and Host. */
export function devServer(src, prefer, options, servingAt, serveSessions, plugins) {
    const { id, name } = options.manifest;
    const slug = name.toLowerCase();
    let bound = prefer;
    const sockets = {
        name: `${slug}-sessions`,
        apply: 'serve',
        configureServer(server) {
            const { logger } = server.config;
            plugins.start?.(line => logger.warn(line));
            const http = server.httpServer;
            if (!http) {
                logger.error(`${slug}: no HTTP server to attach the session socket to. The container will load and no session will ever open.`);
                return;
            }
            http.once('listening', () => {
                const address = http.address();
                if (address && typeof address === 'object')
                    bound = address.port;
                servingAt(originFor(bound));
                serveSessions(http, bound, line => logger.info(line));
            });
        },
    };
    return {
        base: './',
        plugins: [serves({ id, prefer }), sockets, plugins.host, doors(options), ...plugins.page],
        resolve: { alias: { '@': src } },
        server: { host: '127.0.0.1', cors: false },
    };
}
