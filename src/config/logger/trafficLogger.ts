import path from 'node:path';
import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import { simpleLogFormat } from './format.js';

export const trafficLogger = winston.createLogger({
    level: 'info',
    format: winston.format.combine(winston.format.timestamp(), simpleLogFormat),
    transports: [
        new DailyRotateFile({
            dirname: path.resolve(process.cwd(), 'logs', 'traffic'),
            filename: '%DATE%.log',
            datePattern: 'YYYY-MM-DD',
            maxFiles: '60d',
            zippedArchive: true,
        }),
    ],
});
