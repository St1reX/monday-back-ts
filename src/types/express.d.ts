import type { AppUser } from './appUser.types.js';
import type { PrintClientWithContext } from '../modules/print-jobs/repository/printJobs.repository.js';

declare global {
    namespace Express {
        interface Request {
            id: string;
            printClient?: PrintClientWithContext;
        }
    }
}

declare module 'express-session' {
    interface SessionData {
        user?: AppUser;
    }
}

export {};
