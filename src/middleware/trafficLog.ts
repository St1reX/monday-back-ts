import type { NextFunction, Request, Response } from 'express';
import { trafficLogger } from '../config/logger/trafficLogger.js';

export function trafficLog(req: Request, res: Response, next: NextFunction) {
    const startedAt = Date.now();

    res.on('finish', () => {
        let url = req.originalUrl;
        const queryStart = url.indexOf('?');
        if (queryStart !== -1) {
            const query = new URLSearchParams(url.slice(queryStart + 1));
            if (query.has('token')) {
                query.set('token', '[REDACTED]');
                url = `${url.slice(0, queryStart)}?${query}`;
            }
        }

        trafficLogger.info({
            method: req.method,
            url,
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
