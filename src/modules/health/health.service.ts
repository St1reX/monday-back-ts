import { prisma } from '../../config/prisma.js';
import { getRedisClient } from '../../config/redisClient.js';
import { componentStatuses } from './constants/health.const.js';
import type { HealthResponse, ReadinessResponse } from './types/health.types.js';
import type { HealthStatusResponse } from './types/health.response.types.js';
import { socketClient } from '../../sockets/socketClientInstance.js';

/** Zwraca wynik sprawdzenia bazy, Redisa i uruchomionego serwera socketów wraz z czasem działania procesu i datą sprawdzenia. */
export async function getHealthStatus(): Promise<HealthStatusResponse> {
    const readiness = await getReadinessStatus();
    const server = socketClient?.getServer();
    const components = {
        ...readiness.components,
        socketIo: server?.engine && server.httpServer.listening ? componentStatuses.ok : componentStatuses.error,
    };

    return {
        status: Object.values(components).every((status) => status === componentStatuses.ok)
            ? componentStatuses.ok
            : componentStatuses.error,
        components,
        uptimeSeconds: Math.floor(process.uptime()),
        checkedAt: new Date().toISOString(),
    };
}

/** Zwraca stałą odpowiedź o działaniu procesu, bez sprawdzania dostępności zależności. */
export function getLiveStatus(): HealthResponse {
    return { status: componentStatuses.ok };
}

/** Wykonuje SELECT 1 w bazie oraz PING Redisa; błędy zależności zamienia na status error zamiast przekazywać wyjątki dalej. */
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
