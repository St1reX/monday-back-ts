import { rateLimit } from 'express-rate-limit';

export const rateLimitMiddleware = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 10000,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
        error: {
            message: 'Too many requests',
            code: 'TOO_MANY_REQUESTS',
        },
    },
});
