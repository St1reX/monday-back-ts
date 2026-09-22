import session from 'express-session';
import { RedisStore } from 'connect-redis';
import { getRedisClient } from './redisClient.js';
import { env, isProduction } from './env.js';

const oneDayMs = 24 * 60 * 60 * 1000;
const oneDaySeconds = oneDayMs / 1000;
export const sessionCookieName = 'monday.sid';

export async function createSessionMiddleware() {
    const redisClient = await getRedisClient();

    return session({
        name: sessionCookieName,
        store: new RedisStore({
            client: redisClient,
            prefix: 'monday:sess:',
            ttl: oneDaySeconds,
        }),
        secret: env.SESSION_SECRET,
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            secure: isProduction,
            sameSite: 'lax',
            domain: isProduction ? env.COOKIE_DOMAIN : undefined,
            maxAge: oneDayMs,
        },
    });
}
