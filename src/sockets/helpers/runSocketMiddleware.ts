import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ExpressSessionMiddleware } from '../types/socket.types.js';

/**
 * Runs an Express middleware against a Socket.IO handshake request.
 *
 * Used to attach express-session data to `socket.request` before accepting
 * the socket connection.
 */
export function runSocketMiddleware(middleware: ExpressSessionMiddleware, req: IncomingMessage) {
    return new Promise<void>((resolve, reject) => {
        middleware(
            req as Parameters<ExpressSessionMiddleware>[0],
            {} as ServerResponse as Parameters<ExpressSessionMiddleware>[1],
            (error?: unknown) => {
                if (error) reject(error);
                else resolve();
            },
        );
    });
}
