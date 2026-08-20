import path from 'node:path';
import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import { simpleLogFormat } from './format.js';

export const appLogger = winston.createLogger({
    level: 'info',
    format: winston.format.combine(winston.format.timestamp(), simpleLogFormat),
    transports: [
        new winston.transports.Console(),
        new DailyRotateFile({
            dirname: path.resolve(process.cwd(), 'logs', 'app'),
            filename: '%DATE%.log',
            datePattern: 'YYYY-MM-DD',
            maxFiles: '90d',
            zippedArchive: true,
        }),
    ],
});
