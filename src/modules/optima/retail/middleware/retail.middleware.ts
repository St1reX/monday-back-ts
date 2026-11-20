import { timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../../../../config/env.js';
import { AppError, ErrorNames } from '../../../../errors/errors.js';

export function requireRetailToken(req: Request, res: Response, next: NextFunction): void {
    res.setHeader('Cache-Control', 'no-store');

    const token = req.query.token;
    const expectedToken = env.BASELINKER_RETAIL_TOKEN;

    if (!expectedToken || typeof token !== 'string') {
        next(new AppError(ErrorNames.UNAUTHORIZED, 401, 'Nieprawidłowy token sprzedaży detalicznej.'));
        return;
    }

    const suppliedTokenBuffer = Buffer.from(token);
    const expectedTokenBuffer = Buffer.from(expectedToken);

    if (suppliedTokenBuffer.length !== expectedTokenBuffer.length ||
        !timingSafeEqual(suppliedTokenBuffer, expectedTokenBuffer)) {
        next(new AppError(ErrorNames.UNAUTHORIZED, 401, 'Nieprawidłowy token sprzedaży detalicznej.'));
        return;
    }

    next();
}
