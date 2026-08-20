import type { NextFunction, Request, Response } from 'express';
import { AppError, ErrorNames } from '../../errors/errors.js';

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
    if (req.session.user) {
        next();
        return;
    }

    next(new AppError(
        ErrorNames.UNAUTHORIZED,
        401,
        'Zaloguj się, aby kontynuować.',
    ));
}

export function requireGuest(req: Request, _res: Response, next: NextFunction) {
    if (!req.session.user) {
        next();
        return;
    }

    next(new AppError(
        ErrorNames.FORBIDDEN,
        403,
        'Jesteś już zalogowany.',
    ));
}
