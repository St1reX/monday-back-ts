import path from 'node:path';
import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import { simpleLogFormat } from './format.js';

export const errorLogger = winston.createLogger({
    level: 'error',
    format: winston.format.combine(winston.format.timestamp(), simpleLogFormat),
    transports: [
        new DailyRotateFile({
            dirname: path.resolve(process.cwd(), 'logs', 'error'),
            filename: '%DATE%.log',
            datePattern: 'YYYY-MM-DD',
            maxFiles: '60d',
            zippedArchive: true,
        }),
    ],
});
