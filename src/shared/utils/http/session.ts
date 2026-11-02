import type { Request } from 'express';

export function saveSession(req: Request): Promise<void> {
    return new Promise<void>((resolve, reject) => {
        req.session.save((error) => {
            if (error) reject(error);
            else resolve();
        });
    });
}

export function destroySession(req: Pick<Request, 'session'>): Promise<void> {
    return new Promise<void>((resolve, reject) => {
        req.session.destroy((error) => {
            if (error) reject(error);
            else resolve();
        });
    });
}
