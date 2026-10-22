import type { Request } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
    createMulterUpload,
    deleteUploadedFiles,
    getUploadDirectory,
    getUploadFilePathByPublicPath,
    toUploadedFile,
    toUploadPublicPath,
} from '../../../config/multer.js';
import type { AddProductFilesRequest } from '../types/requests/products.request.types.js';

export const productUploadsStagingDirectory = getUploadDirectory('products', '_staging');

export const productPhotoUpload = createMulterUpload({
    directory: productUploadsStagingDirectory,
    allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp'],
    maxFileSizeMb: 10,
});

export const productDxfUpload = createMulterUpload({
    directory: productUploadsStagingDirectory,
    allowedExtensions: ['.dxf'],
    maxFileSizeMb: 20,
});

export const productProductionElementDxfUpload = createMulterUpload({
    directory: productUploadsStagingDirectory,
    allowedExtensions: ['.dxf'],
    maxFileSizeMb: 20,
});

export const productManufacturingUpload = createMulterUpload({
    directory: productUploadsStagingDirectory,
    allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.pdf'],
    maxFileSizeMb: 20,
});

export const productCreateUpload = createMulterUpload({
    directory: productUploadsStagingDirectory,
    allowedExtensions: (file) => {
        if (file.fieldname === 'image') return ['.png', '.jpg', '.jpeg', '.webp'];
        if (file.fieldname === 'dxf') return ['.dxf'];
        if (file.fieldname === 'manufacturingFiles') return ['.png', '.jpg', '.jpeg', '.webp', '.pdf'];

        return [];
    },
    maxFileSizeMb: 20,
});

export function parseProductCreateUploads(req: Request): AddProductFilesRequest {
    const files = !req.files || Array.isArray(req.files) ? {} : req.files;
    const image = files.image?.[0];

    return {
        imagePath: image ? toUploadPublicPath(image.path) : null,
        dxfFiles: (files.dxf || []).map(toUploadedFile),
        manufacturingFiles: (files.manufacturingFiles || []).map(toUploadedFile),
    };
}

export async function moveProductUpload(file: { filePath: string; originalName?: string | null; mimeType?: string | null }, skuCode: string, folder: 'photos' | 'dxfs' | 'manufacturing-instructions' | 'production-elements', filename?: string) {
    const sourcePath = getUploadFilePathByPublicPath(file.filePath);
    if (!sourcePath) throw new Error('Nieprawidłowa ścieżka pliku produktu.');
    const safeSku = sanitizeSegment(skuCode);
    const targetDirectory = getUploadDirectory('products', safeSku, folder);
    const extension = path.extname(file.originalName || sourcePath).toLowerCase();
    const targetPath = path.join(targetDirectory, filename || `${randomUUID()}${extension}`);
    await fs.mkdir(targetDirectory, { recursive: true });
    await fs.rm(targetPath, { force: true });
    await fs.rename(sourcePath, targetPath);
    return { ...file, filePath: toUploadPublicPath(targetPath) };
}

export function getProductionElementDxfFilename(skuCode: string, elementName: string): string {
    return `${sanitizeSegment(skuCode)}_${sanitizeSegment(elementName)}.dxf`;
}

function sanitizeSegment(value: string): string {
    return value.trim().replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_').replace(/^\.+/, '').slice(0, 120) || 'unknown';
}


export async function deleteProductCreateUploads(req: Request): Promise<void> {
    const files = !req.files || Array.isArray(req.files) ? {} : req.files;

    await deleteUploadedFiles([
        ...(files.image || []),
        ...(files.dxf || []),
        ...(files.manufacturingFiles || []),
    ]);
}
