import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import express, { type Request } from 'express';
import multer from 'multer';
import { AppError, ErrorNames } from '../errors/errors.js';
import type { UploadedFile } from '../types/upload.types.js';
import { env } from './env.js';

export const uploadsRootPath = path.resolve(process.cwd(), env.UPLOADS_ROOT_PATH);
export const uploadsPublicPath = '/uploads';

type CreateMulterUploadOptions = {
    directory:
        | string
        | ((file: Express.Multer.File, req?: Request) => string);
    allowedExtensions: string[] | ((file: Express.Multer.File) => string[]);
    filename?: (file: Express.Multer.File, req?: Request) => string;
    maxFileSizeMb?: number;
};

function sanitizeFilename(filename: string): string {
    return path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function createMulterUpload(options: CreateMulterUploadOptions) {
    const storage = multer.diskStorage({
        destination: (req, file, callback) => {
            const directory = typeof options.directory === 'function'
                ? options.directory(file, req)
                : options.directory;

            fs.mkdirSync(directory, { recursive: true });
            callback(null, directory);
        },
        filename: (req, file, callback) => {
            const extension = path.extname(file.originalname).toLowerCase();
            const filename = options.filename
                ? options.filename(file, req)
                : `${Date.now()}-${randomUUID()}${extension}`;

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
            const allowedExtensions = (
                typeof options.allowedExtensions === 'function'
                    ? options.allowedExtensions(file)
                    : options.allowedExtensions
            ).map((allowedExtension) => allowedExtension.toLowerCase());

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

export function toUploadedFile(file: Express.Multer.File): UploadedFile {
    return {
        filePath: toUploadPublicPath(file.path),
        originalName: file.originalname,
        mimeType: file.mimetype,
    };
}

export function getUploadFilePathByPublicPath(publicPath: string | null): string | null {
    if (!publicPath?.startsWith(`${uploadsPublicPath}/`)) return null;

    const relativePath = publicPath.slice(uploadsPublicPath.length + 1);
    const filePath = path.resolve(uploadsRootPath, relativePath);
    const relativeFilePath = path.relative(uploadsRootPath, filePath);

    if (relativeFilePath.startsWith('..') || path.isAbsolute(relativeFilePath)) return null;

    return filePath;
}

export async function deleteUploadFileByPublicPath(publicPath: string | null): Promise<void> {
    const filePath = getUploadFilePathByPublicPath(publicPath);
    if (!filePath) return;

    await fsPromises.unlink(filePath).catch(() => undefined);
}

export async function deleteUploadedFile(file?: Express.Multer.File): Promise<void> {
    if (!file?.path) return;

    await fsPromises.unlink(file.path).catch(() => undefined);
}

export async function deleteUploadedFiles(files: Express.Multer.File[]): Promise<void> {
    await Promise.all(files.map((file) => deleteUploadedFile(file)));
}
