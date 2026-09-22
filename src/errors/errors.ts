import type { ErrorRequestHandler, NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { isDevelopment } from '../config/env.js';
import { errorLogger } from '../config/logger/errorLogger.js';

type PrismaError =
    | Prisma.PrismaClientKnownRequestError
    | Prisma.PrismaClientUnknownRequestError
    | Prisma.PrismaClientRustPanicError
    | Prisma.PrismaClientInitializationError
    | Prisma.PrismaClientValidationError;

export enum ErrorNames {
    VALIDATION_ERROR = 'ValidationError',
    AUTHORIZATION_ERROR = 'AuthorizationError',
    AUTHENTICATION_ERROR = 'AuthenticationError',
    RESOURCE_NOT_FOUND = 'ResourceNotFound',
    DATABASE_ERROR = 'DatabaseError',
    INTERNAL_SERVER_ERROR = 'InternalServerError',
    BAD_REQUEST = 'BadRequest',
    FORBIDDEN = 'Forbidden',
    CONFLICT = 'Conflict',
    UNAUTHORIZED = 'Unauthorized',
    TOO_MANY_REQUESTS = 'TooManyRequests',
}

export class AppError extends Error {
    public override readonly name: ErrorNames;
    public readonly statusCode: number;
    public readonly isOperational: boolean;
    public readonly details?: Record<string, unknown>;

    constructor(
        name: ErrorNames,
        statusCode: number,
        description: string,
        isOperational = true,
        details?: Record<string, unknown>,
    ) {
        super(description);
        Object.setPrototypeOf(this, new.target.prototype);

        this.name = name;
        this.statusCode = statusCode;
        this.isOperational = isOperational;
        this.details = details;

        Error.captureStackTrace(this);
    }
}

export function isPrismaError(error: unknown): error is PrismaError {
    return (
        error instanceof Prisma.PrismaClientKnownRequestError ||
        error instanceof Prisma.PrismaClientUnknownRequestError ||
        error instanceof Prisma.PrismaClientRustPanicError ||
        error instanceof Prisma.PrismaClientInitializationError ||
        error instanceof Prisma.PrismaClientValidationError
    );
}

export function isAppError(error: unknown): error is AppError {
    return error instanceof AppError;
}

export function notFound(req: Request, _res: Response, next: NextFunction) {
    next(new AppError(
        ErrorNames.RESOURCE_NOT_FOUND,
        404,
        `Route ${req.method} ${req.originalUrl} not found`,
    ));
}

function serializeErrorCause(cause: unknown) {
    if (cause instanceof Error) {
        return {
            name: cause.name,
            message: cause.message,
            stack: cause.stack,
        };
    }

    return cause;
}

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
    if (res.headersSent) {
        next(error);
        return;
    }

    errorLogger.error({
        requestId: req.id || null,
        constructorName: error?.constructor?.name,
        errorName: error?.name,
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        statusCode: typeof error === 'object' && error !== null && 'statusCode' in error
            ? error.statusCode
            : undefined,
        cause: typeof error === 'object' && error !== null && 'cause' in error
            ? serializeErrorCause(error.cause)
            : undefined,
        details: isAppError(error) ? error.details : undefined,
    });

    if (isPrismaError(error)) {
        if (!isDevelopment) {
            res.status(500).json({ message: 'Internal Server Error' });
            return;
        }

        res.status(500).json({
            name: error.name,
            code: error instanceof Prisma.PrismaClientKnownRequestError ? error.code : 'unknown',
            message: error.message,
            stack: error.stack,
        });
        return;
    }

    if (error instanceof ZodError) {
        res.status(422).json({
            error: error.issues.map((issue) => ({
                path: issue.path.join('.'),
                message: issue.message,
                code: issue.code,
            })),
        });
        return;
    }

    if (isAppError(error)) {
        if (error.statusCode !== 500 || isDevelopment) {
            res.status(error.statusCode).json({
                error: {
                    message: error.message,
                    name: error.name,
                    details: error.details,
                },
            });
            return;
        }

        res.status(500).json({
            error: {
                message: 'Internal Server Error',
            },
        });
        return;
    }

    if (!isDevelopment) {
        res.status(500).json({
            error: {
                message: 'Internal Server Error',
            },
        });
        return;
    }

    res.status(500).json({
        error: {
            message: error instanceof Error ? error.message : String(error),
            name: error instanceof Error ? error.name : ErrorNames.INTERNAL_SERVER_ERROR,
        },
    });
};
