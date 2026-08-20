import type { AppUser } from '../modules/auth/types/appUser.types.js';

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
