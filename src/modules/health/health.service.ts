import { prisma } from '../../config/prisma.js';
import { getRedisClient } from '../../config/redisClient.js';
import { componentStatuses } from './constants/health.const.js';
import type { HealthResponse, ReadinessResponse } from './types/health.types.js';

export function getLiveStatus(): HealthResponse {
    return { status: componentStatuses.ok };
}

export async function getReadinessStatus(): Promise<ReadinessResponse> {
    const components: ReadinessResponse['components'] = {
        database: componentStatuses.error,
        redis: componentStatuses.error,
    };

    try {
        await prisma.$queryRaw`SELECT 1`;
        components.database = componentStatuses.ok;
    } catch {
        components.database = componentStatuses.error;
    }

    try {
        const redisClient = await getRedisClient();
        const pong = await redisClient.ping();
        components.redis = pong === 'PONG' ? componentStatuses.ok : componentStatuses.error;
    } catch {
        components.redis = componentStatuses.error;
    }

    const hasError = Object.values(components).some((status) => status === componentStatuses.error);

    return {
        status: hasError ? componentStatuses.error : componentStatuses.ok,
        components,
    };
}
