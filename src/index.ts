import http from 'node:http';
import { createApp } from './app.js';
import { apiPort, apiUrl } from './config/env.js';
import { appLogger } from './config/logger/appLogger.js';
import { closeRedisClient } from './config/redisClient.js';
import { prisma } from './config/prisma.js';
import { setupGracefulShutdown } from './shared/utils/gracefulShutdown.js';

const app = await createApp();
const server = http.createServer(app);

server.listen(apiPort, () => {
    appLogger.info(`Server is running on ${apiUrl}:${apiPort}`);
});

setupGracefulShutdown({
    processName: 'api',
    tasks: [
        {
            name: 'http-server',
            close: () => new Promise<void>((resolve, reject) => {
                server.close((error) => {
                    if (error) reject(error);
                    else resolve();
                });
            }),
        },
        {
            name: 'prisma',
            close: () => prisma.$disconnect(),
        },
        {
            name: 'redis',
            close: () => closeRedisClient(),
        },
    ],
});
