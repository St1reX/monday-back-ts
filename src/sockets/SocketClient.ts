import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';

import type {
    BroadcastOptions,
    ExpressSessionMiddleware,
    PresenceUpdate,
    SocketData,
    SocketRequest,
    SocketPresence,
} from './types/socket.types.js';
import { appLogger } from '../config/logger/appLogger.js';
import { allowedOrigins } from '../config/cors.js';
import { AppError, ErrorNames } from '../errors/errors.js';
import { getCurrentSessionUser } from '../middleware/auth/sessionUser.js';
import { normalizeRooms } from './helpers/normalizeRooms.js';
import { runSocketMiddleware } from './helpers/runSocketMiddleware.js';
import { presenceActions, presenceSocketEvents } from './socket.constants.js';
import { departmentPage, pageRoom, presenceRooms, userRoom, viewRoom } from './socketRooms.js';

export class SocketClient {
    private readonly io: Server;

    /**
     * Creates the Socket.IO server and protects connections with the Express session.
     */
    constructor(httpServer: HttpServer, sessionMiddleware: ExpressSessionMiddleware) {
        this.io = new Server(httpServer, {
            path: '/socket.io/',
            cors: {
                origin: allowedOrigins,
                methods: ['GET', 'POST'],
                credentials: true,
            },
            maxHttpBufferSize: 10 * 1024 * 1024,
            pingTimeout: 60000,
            pingInterval: 25000,
        });

        this.io.use(async (socket, next) => {
            try {
                await runSocketMiddleware(sessionMiddleware, socket.request);

                const request = socket.request as SocketRequest;
                if (!request.session?.user) {
                    next(new AppError(
                        ErrorNames.UNAUTHORIZED,
                        401,
                        'Unauthorized. Please login.',
                    ));
                    return;
                }

                socket.data.user = await getCurrentSessionUser({ session: request.session });
                next();
            } catch (error) {
                next(error instanceof Error ? error : new Error(String(error)));
            }
        });

        this.setupPresence();
    }

    /**
     * Exposes the raw Socket.IO server for shutdown or low-level module integrations.
     */
    getServer(): Server {
        return this.io;
    }

    /**
     * Emits an event to every connected socket.
     */
    broadcastToAll(eventName: string, payload?: unknown): void {
        this.io.emit(eventName, payload);
    }

    /**
     * Emits an event to one or many Socket.IO rooms.
     *
     * Supports excluding the source socket or a browser client instance id to
     * avoid echoing updates back to the originator.
     */
    broadcastToRooms(
        rooms: string | string[],
        eventName: string,
        payload?: unknown,
        options: BroadcastOptions = {},
    ): void {
        const targetRooms = normalizeRooms(rooms);
        if (targetRooms.length === 0) return;

        if (options.excludeSocket) {
            options.excludeSocket.to(targetRooms).emit(eventName, payload);
            return;
        }

        if (options.excludeClientId) {
            void this.broadcastToRoomsExcludingClient(targetRooms, eventName, payload, options.excludeClientId);
            return;
        }

        this.io.to(targetRooms).emit(eventName, payload);
    }

    /**
     * Emits an event to sockets subscribed to a page room.
     */
    broadcastToPage(
        page: string,
        eventName: string,
        payload?: unknown,
        options?: BroadcastOptions,
    ): void {
        this.broadcastToRooms(pageRoom(page), eventName, payload, options);
    }

    /**
     * Emits an event to sockets subscribed to any of the provided page rooms.
     */
    broadcastToPages(
        pages: string | string[],
        eventName: string,
        payload?: unknown,
        options?: BroadcastOptions,
    ): void {
        const targetPages = Array.isArray(pages) ? pages : [pages];
        this.broadcastToRooms(targetPages.map(pageRoom), eventName, payload, options);
    }

    /**
     * Emits an event to sockets viewing a concrete page and tab pair.
     */
    broadcastToView(
        page: string,
        tab: string,
        eventName: string,
        payload?: unknown,
        options?: BroadcastOptions,
    ): void {
        this.broadcastToRooms(viewRoom(page, tab), eventName, payload, options);
    }

    /**
     * Emits an event to a department-scoped page.
     */
    broadcastToDepartmentPage(
        department: string,
        page: string,
        eventName: string,
        payload?: unknown,
        options?: BroadcastOptions,
    ): void {
        this.broadcastToPage(departmentPage(department, page), eventName, payload, options);
    }

    /**
     * Emits to a room after fetching sockets and filtering out one browser client id.
     */
    private async broadcastToRoomsExcludingClient(
        rooms: string[],
        eventName: string,
        payload: unknown,
        excludeClientId: string,
    ): Promise<void> {
        try {
            const sockets = await this.io.in(rooms).fetchSockets();

            sockets.forEach((socket) => {
                const data = socket.data as SocketData;
                const clientId = data.presence?.clientId || data.clientInstanceId || null;

                if (clientId !== excludeClientId) {
                    socket.emit(eventName, payload);
                }
            });
        } catch (error) {
            appLogger.error('Failed to fetch sockets for rooms', {
                message: error instanceof Error ? error.message : String(error),
            });
        }
    }

    /**
     * Registers presence events used by the frontend shared socket client.
     */
    private setupPresence(): void {
        this.io.on('connection', (socket: Socket) => {
            socket.data.presence = null;
            socket.data.presenceSubscriptions = [];
            socket.data.clientInstanceId = null;
            socket.join(userRoom(socket.data.user.id));

            socket.on(presenceSocketEvents.update, (presenceUpdate: PresenceUpdate, acknowledge?: (result: unknown) => void) => {
                const presence = this.updateSocketPresence(socket, presenceUpdate || {});
                acknowledge?.({ success: true, presence });
            });

            socket.on(presenceSocketEvents.subscribe, (presenceUpdate: PresenceUpdate, acknowledge?: (result: unknown) => void) => {
                const presence = this.subscribeSocketPresence(socket, presenceUpdate || {});
                acknowledge?.({ success: Boolean(presence), presence });
            });
        });
    }

    /**
     * Removes the socket from its current active presence rooms.
     */
    private clearSocketPresence(socket: Socket): void {
        const previousPresence = socket.data.presence as SocketPresence | null | undefined;
        if (previousPresence) {
            presenceRooms(previousPresence.page, previousPresence.tab).forEach((room) => socket.leave(room));
        }

        socket.data.presence = null;
    }

    /**
     * Replaces the socket active presence with a new page/tab view.
     */
    private updateSocketPresence(socket: Socket, presenceUpdate: PresenceUpdate): SocketPresence | null {
        const action = presenceUpdate.action === presenceActions.leave ? presenceActions.leave : presenceActions.enter;
        const page = String(presenceUpdate.page || '');
        const tab = String(presenceUpdate.tab || '');
        const clientId = String(presenceUpdate.clientId || '');

        socket.data.clientInstanceId = clientId || socket.data.clientInstanceId || null;
        this.clearSocketPresence(socket);

        if (action === presenceActions.leave || !page || !tab) {
            return null;
        }

        const presence: SocketPresence = {
            page,
            tab,
            clientId: clientId || socket.data.clientInstanceId || null,
            updatedAt: Date.now(),
        };

        socket.data.presence = presence;
        presenceRooms(page, tab).forEach((room) => socket.join(room));

        return presence;
    }

    /**
     * Adds an extra page/tab subscription without replacing active presence.
     */
    private subscribeSocketPresence(socket: Socket, presenceUpdate: PresenceUpdate): SocketPresence | null {
        const page = String(presenceUpdate.page || '');
        const tab = String(presenceUpdate.tab || '');
        const clientId = String(presenceUpdate.clientId || '');

        socket.data.clientInstanceId = clientId || socket.data.clientInstanceId || null;

        if (!page || !tab) {
            return null;
        }

        const subscription: SocketPresence = {
            page,
            tab,
            clientId: clientId || socket.data.clientInstanceId || null,
            updatedAt: Date.now(),
        };

        presenceRooms(page, tab).forEach((room) => socket.join(room));
        socket.data.presenceSubscriptions = [
            ...((socket.data.presenceSubscriptions as SocketPresence[] | undefined) || []),
            subscription,
        ];

        return subscription;
    }
}
