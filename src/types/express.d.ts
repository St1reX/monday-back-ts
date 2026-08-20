import type { SessionUser } from '../shared/session/session.js';

declare global {
    namespace Express {
        interface Request {
            id: string;
        }
    }
}

declare module 'express-session' {
    interface SessionData {
        user?: SessionUser;
    }
}

export {};
