import type { AppUser } from './appUser.types.js';
import type { PrintClientWithDepartment } from '../modules/print-jobs/repository/printJobs.repository.js';

declare global {
    namespace Express {
        interface Request {
            id: string;
            printClient?: PrintClientWithDepartment;
        }
    }
}

declare module 'express-session' {
    interface SessionData {
        user?: AppUser;
    }
}

export {};
