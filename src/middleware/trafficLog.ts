import type { NextFunction, Request, Response } from 'express';
import { trafficLogger } from '../config/logger/trafficLogger.js';

export function trafficLog(req: Request, res: Response, next: NextFunction) {
    const startedAt = Date.now();

    res.on('finish', () => {
        trafficLogger.info({
            method: req.method,
            url: req.originalUrl,
            statusCode: res.statusCode,
            durationMs: Date.now() - startedAt,
            ip: req.ip,
            userId: req.session?.user?.id ?? null,
            requestId: req.id,
            userAgent: req.headers['user-agent'] ?? null,
        });
    });

    next();
}
