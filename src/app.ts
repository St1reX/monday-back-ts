import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { createSessionMiddleware } from './config/session.js';
import { requestId } from './middleware/requestId.js';
import { securityMiddleware } from './middleware/security.js';
import { rateLimitMiddleware } from './middleware/rateLimit.js';
import { metricsHandler, metricsMiddleware } from './middleware/metrics.js';
import { trafficLog } from './middleware/trafficLog.js';
import { errorHandler, notFound } from './errors/errors.js';
import { loadRoutes } from './shared/utils/application/loadRoutes.js';
import { uploadsPublicPath, uploadsStaticMiddleware } from './config/multer.js';
import { allowedOrigins } from './config/cors.js';

export async function createApp() {
    const app = express();
    const sessionMiddleware = await createSessionMiddleware();

    app.disable('x-powered-by');
    app.set('trust proxy', 1);
    app.set('query parser', 'extended');

    app.use(requestId);
    app.use(securityMiddleware);
    app.use(
        cors({
            origin: allowedOrigins,
            credentials: true,
        }),
    );
    app.use(cookieParser());
    app.use(sessionMiddleware);
    app.use(rateLimitMiddleware);
    app.use(trafficLog);
    app.use(express.json({ limit: '50mb' }));
    app.use(express.urlencoded({ extended: true, limit: '50mb' }));
    // Express 5 leaves the body undefined when no parser handles the request.
    app.use((req, _res, next) => {
        if (req.body === undefined) req.body = {};
        next();
    });
    app.use(uploadsPublicPath, uploadsStaticMiddleware());
    app.use(metricsMiddleware);

    await loadRoutes(app);

    app.get('/metrics', metricsHandler);

    app.use(notFound);
    app.use(errorHandler);

    return { app, sessionMiddleware };
}
