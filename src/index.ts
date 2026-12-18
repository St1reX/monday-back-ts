import http from 'node:http';
import { createApp } from './app.js';
import { apiPort, apiUrl } from './config/env.js';
import { appLogger } from './config/logger/appLogger.js';
import { closeRedisClient } from './config/redisClient.js';
import { prisma } from './config/prisma.js';
import { startCrons, stopCrons } from './cron/index.js';
import { startPwpWorker, stopPwpWorker } from './modules/optima/pwp/worker/pwp.worker.js';
import { setupGracefulShutdown } from './shared/utils/application/gracefulShutdown.js';
import { SocketClient } from './sockets/SocketClient.js';
import { setSocketClient } from './sockets/socketClientInstance.js';

const { app, sessionMiddleware } = await createApp();
const server = http.createServer(app);
const socketClient = new SocketClient(server, sessionMiddleware);
setSocketClient(socketClient);
startCrons();
startPwpWorker();

server.listen(apiPort, () => {
    appLogger.info(`Server is running on ${apiUrl}:${apiPort}`);
    appLogger.info(`Socket.IO server is ready on /socket.io/`);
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
            name: 'socket.io',
            close: () => new Promise<void>((resolve) => {
                socketClient.getServer().close(() => resolve());
            }),
        },
        {
            name: 'crons',
            close: async () => stopCrons(),
        },
        {
            name: 'pwp-worker',
            close: stopPwpWorker,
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
