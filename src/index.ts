import http from 'node:http';
import { createApp } from './app.js';
import { apiPort, apiUrl } from './config/env.js';
import { appLogger } from './config/logger/appLogger.js';
import { errorLogger } from './config/logger/errorLogger.js';
import { closeRedisClient } from './config/redis/redisClient.js';
import { prisma } from './shared/prisma/prisma.js';

const app = await createApp();
const server = http.createServer(app);

server.listen(apiPort, () => {
    appLogger.info(`Server is running on ${apiUrl}:${apiPort}`);
});

async function shutdown(signal: NodeJS.Signals) {
    appLogger.info(`Received ${signal}, shutting down`);

    server.close(async (error) => {
        if (error) {
            errorLogger.error('HTTP server shutdown failed', { message: error.message, stack: error.stack });
            process.exitCode = 1;
        }

        await prisma.$disconnect();
        await closeRedisClient();
        process.exit();
    });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
