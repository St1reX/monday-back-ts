import type { ErrorRequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { errorLogger } from '../config/logger/errorLogger.js';
import { isAppError } from '../shared/errors/appError.js';
import { sendError } from '../shared/http/sendError.js';

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
    errorLogger.error('Request failed', {
        requestId: req.id,
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
    });

    if (res.headersSent) return;

    if (isAppError(error)) {
        sendError(res, error.statusCode, error.message, error.code, error.stack);
        return;
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
        sendError(res, 500, 'Database error', 'DATABASE_ERROR', error.stack);
        return;
    }

    sendError(
        res,
        500,
        'Internal server error',
        'INTERNAL_SERVER_ERROR',
        error instanceof Error ? error.stack : undefined,
    );
};
