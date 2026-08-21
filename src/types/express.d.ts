import type { AppUser } from './appUser.types.js';

declare global {
    namespace Express {
        interface Request {
            id: string;
        }
    }
}

declare module 'express-session' {
    interface SessionData {
        user?: AppUser;
    }
}

export {};
