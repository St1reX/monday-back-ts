import client from 'prom-client';
import type { NextFunction, Request, Response } from 'express';

export const metricsRegister = new client.Registry();

client.collectDefaultMetrics({
    register: metricsRegister,
    prefix: 'monday_',
});

const httpRequestDuration = new client.Histogram({
    name: 'monday_http_request_duration_seconds',
    help: 'HTTP request duration in seconds',
    labelNames: ['method', 'route', 'status_code'],
    buckets: [0.05, 0.1, 0.3, 0.5, 1, 2, 5],
});

metricsRegister.registerMetric(httpRequestDuration);

export function metricsMiddleware(req: Request, res: Response, next: NextFunction) {
    const end = httpRequestDuration.startTimer();

    res.on('finish', () => {
        end({
            method: req.method,
            route: req.route?.path ?? 'unmatched',
            status_code: String(res.statusCode),
        });
    });

    next();
}

export async function metricsHandler(_req: Request, res: Response) {
    res.setHeader('Content-Type', metricsRegister.contentType);
    res.end(await metricsRegister.metrics());
}
