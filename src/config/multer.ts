import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import express from 'express';
import multer from 'multer';
import { AppError, ErrorNames } from '../errors/errors.js';
import { env } from './env.js';

export const uploadsRootPath = path.resolve(process.cwd(), env.UPLOADS_ROOT_PATH);
export const uploadsPublicPath = '/uploads';

type CreateMulterUploadOptions = {
    directory: string;
    allowedExtensions: string[];
    maxFileSizeMb?: number;
};

function sanitizeFilename(filename: string): string {
    return path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function createMulterUpload(options: CreateMulterUploadOptions) {
    const allowedExtensions = options.allowedExtensions.map((extension) => extension.toLowerCase());

    const storage = multer.diskStorage({
        destination: (_req, _file, callback) => {
            fs.mkdirSync(options.directory, { recursive: true });
            callback(null, options.directory);
        },
        filename: (_req, file, callback) => {
            const extension = path.extname(file.originalname).toLowerCase();
            const filename = `${Date.now()}-${randomUUID()}${extension}`;

            callback(null, sanitizeFilename(filename));
        },
    });

    return multer({
        storage,
        limits: {
            fileSize: (options.maxFileSizeMb ?? 20) * 1024 * 1024,
        },
        fileFilter: (_req, file, callback) => {
            const extension = path.extname(file.originalname).toLowerCase();

            if (allowedExtensions.includes(extension)) {
                callback(null, true);
                return;
            }

            callback(new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                'Nieprawidłowy typ pliku.',
            ));
        },
    });
}

export function uploadsStaticMiddleware() {
    return express.static(uploadsRootPath);
}

export function getUploadDirectory(...paths: string[]): string {
    return path.join(uploadsRootPath, ...paths);
}

export function toUploadPublicPath(filePath: string): string {
    const relativePath = path.relative(uploadsRootPath, filePath).replaceAll(path.sep, '/');

    return `${uploadsPublicPath}/${relativePath}`;
}

export async function deleteUploadFileByPublicPath(publicPath: string | null): Promise<void> {
    if (!publicPath?.startsWith(`${uploadsPublicPath}/`)) return;

    const relativePath = publicPath.replace(`${uploadsPublicPath}/`, '');
    const filePath = path.resolve(uploadsRootPath, relativePath);
    const relativeTargetPath = path.relative(uploadsRootPath, filePath);

    if (relativeTargetPath.startsWith('..') || path.isAbsolute(relativeTargetPath)) return;

    await fsPromises.unlink(filePath).catch(() => undefined);
}
