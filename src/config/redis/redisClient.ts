import { createClient, type RedisClientType } from 'redis';
import { env } from '../env.js';
import { appLogger } from '../logger/appLogger.js';
import { errorLogger } from '../logger/errorLogger.js';

let redisClient: RedisClientType | null = null;

export async function getRedisClient(): Promise<RedisClientType> {
    if (!redisClient) {
        redisClient = createClient({ url: env.REDIS_URL });

        redisClient.on('error', (error) => {
            errorLogger.error('Redis error', { message: error.message, stack: error.stack });
        });
    }

    if (!redisClient.isOpen) {
        await redisClient.connect();
        appLogger.info('Connected to Redis');
    }

    return redisClient;
}

export async function closeRedisClient(): Promise<void> {
    if (redisClient?.isOpen) {
        await redisClient.quit();
        appLogger.info('Redis connection closed');
    }
}
