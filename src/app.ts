import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { createSessionMiddleware } from './shared/session/session.js';
import { requestId } from './middleware/requestId.js';
import { securityMiddleware } from './middleware/security.js';
import { rateLimitMiddleware } from './middleware/rateLimit.js';
import { metricsHandler, metricsMiddleware } from './middleware/metrics.js';
import { trafficLog } from './middleware/trafficLog.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';

export async function createApp() {
    const app = express();

    app.disable('x-powered-by');
    app.set('trust proxy', 1);

    app.use(requestId);
    app.use(securityMiddleware);
    app.use(cors({ origin: true, credentials: true }));
    app.use(cookieParser());
    app.use(await createSessionMiddleware());
    app.use(rateLimitMiddleware);
    app.use(trafficLog);
    app.use(express.json({ limit: '50mb' }));
    app.use(express.urlencoded({ extended: true, limit: '50mb' }));
    app.use(metricsMiddleware);

    app.get('/health', (_req, res) => {
        res.json({ status: 'ok' });
    });

    app.get('/metrics', metricsHandler);

    app.use(notFound);
    app.use(errorHandler);

    return app;
}
