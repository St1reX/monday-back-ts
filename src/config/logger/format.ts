import winston from 'winston';

export const simpleLogFormat = winston.format.printf(({ level, message, timestamp, ...metadata }) => {
    const text = typeof message === 'object' ? JSON.stringify(message) : String(message);
    const meta = Object.keys(metadata).length > 0 ? ` ${JSON.stringify(metadata)}` : '';

    return `[${timestamp}] ${level.toUpperCase()}: ${text}${meta}`;
});
