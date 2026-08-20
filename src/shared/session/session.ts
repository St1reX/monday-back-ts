import session from 'express-session';
import { RedisStore } from 'connect-redis';
import { getRedisClient } from '../../config/redis/redisClient.js';
import { env, isProduction } from '../../config/env.js';

const oneDayMs = 24 * 60 * 60 * 1000;
const oneDaySeconds = oneDayMs / 1000;
const sessionCookieName = 'monday.sid';

export type SessionUser = {
    id: number;
    username: string;
    department: string | null;
    avatar: string | null;
};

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
            domain: env.COOKIE_DOMAIN,
            httpOnly: true,
            secure: isProduction,
            sameSite: 'lax',
            maxAge: oneDayMs,
        },
    });
}
