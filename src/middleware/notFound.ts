import type { Request, Response } from 'express';
import { sendError } from '../shared/http/sendError.js';

export function notFound(req: Request, res: Response) {
    sendError(res, 404, `Route ${req.method} ${req.originalUrl} not found`, 'NOT_FOUND');
}
