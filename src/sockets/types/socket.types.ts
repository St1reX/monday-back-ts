import type { IncomingMessage, ServerResponse } from 'node:http';
import type { RequestHandler } from 'express';
import type { Session, SessionData } from 'express-session';
import type { AppUser } from '../../types/appUser.types.js';
import type { presenceActions } from '../socket.constants.js';

export type SocketRequest = IncomingMessage & {
    session?: Session & Partial<SessionData>;
};

export type PresenceAction = typeof presenceActions[keyof typeof presenceActions];

export type PresenceUpdate = {
    action?: PresenceAction;
    page?: string;
    tab?: string;
    clientId?: string;
};

export type SocketPresence = {
    page: string;
    tab: string;
    clientId: string | null;
    updatedAt: number;
};

export type BroadcastOptions = {
    excludeSocket?: {
        to: (rooms: string | string[]) => {
            emit: (eventName: string, payload?: unknown) => void;
        };
    };
    excludeClientId?: string | null;
};

export type SocketData = {
    user?: AppUser;
    presence?: SocketPresence | null;
    presenceSubscriptions?: SocketPresence[];
    clientInstanceId?: string | null;
};

export type ExpressSessionMiddleware = RequestHandler;
