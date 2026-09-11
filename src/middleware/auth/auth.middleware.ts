import type { NextFunction, Request, Response } from 'express';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { getCurrentSessionUser, hasCurrentSessionUser } from './sessionUser.js';

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
    try {
        await getCurrentSessionUser(req);
        next();
    } catch (error) {
        next(error);
    }
}

export async function requireGuest(req: Request, _res: Response, next: NextFunction) {
    try {
        if (!await hasCurrentSessionUser(req)) {
            next();
            return;
        }

        next(new AppError(
            ErrorNames.FORBIDDEN,
            403,
            'Jesteś już zalogowany.',
        ));
    } catch (error) {
        next(error);
    }
}
