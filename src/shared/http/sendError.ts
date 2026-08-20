import type { Response } from 'express';
import { isDevelopment } from '../../config/env.js';

type ErrorResponse = {
    error: {
        message: string;
        code?: string;
        stack?: string;
    };
};

export function sendError(res: Response, statusCode: number, message: string, code?: string, stack?: string) {
    const body: ErrorResponse = {
        error: {
            message,
            code,
        },
    };

    if (isDevelopment && stack) {
        body.error.stack = stack;
    }

    res.status(statusCode).json(body);
}
