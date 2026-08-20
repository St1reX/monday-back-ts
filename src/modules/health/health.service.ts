import { prisma } from '../../config/prisma.js';
import { getRedisClient } from '../../config/redisClient.js';

type ComponentStatus = 'ok' | 'error';

export type HealthResponse = {
    status: ComponentStatus;
};

export type ReadinessResponse = HealthResponse & {
    components: {
        database: ComponentStatus;
        redis: ComponentStatus;
    };
};

export function getLiveStatus(): HealthResponse {
    return { status: 'ok' };
}

export async function getReadinessStatus(): Promise<ReadinessResponse> {
    const components: ReadinessResponse['components'] = {
        database: 'error',
        redis: 'error',
    };

    try {
        await prisma.$queryRaw`SELECT 1`;
        components.database = 'ok';
    } catch {
        components.database = 'error';
    }

    try {
        const redisClient = await getRedisClient();
        const pong = await redisClient.ping();
        components.redis = pong === 'PONG' ? 'ok' : 'error';
    } catch {
        components.redis = 'error';
    }

    const hasError = Object.values(components).some((status) => status === 'error');

    return {
        status: hasError ? 'error' : 'ok',
        components,
    };
}
