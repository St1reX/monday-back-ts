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
import { sanitizeSegment } from './productPath.js';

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

type ProductUploadFolder = 'photos' | 'dxfs' | 'manufacturing-instructions' | 'production-elements';

export async function prepareProductUploadPath(skuCode: string, folder: ProductUploadFolder, extension: string, filename?: string) {
    const directory = getUploadDirectory('products', sanitizeSegment(skuCode), folder);
    await fs.mkdir(directory, { recursive: true });
    return path.join(directory, filename || `${randomUUID()}${extension}`);
}

export async function moveProductUpload(file: { filePath: string; originalName?: string | null; mimeType?: string | null }, skuCode: string, folder: ProductUploadFolder, filename?: string) {
    const sourcePath = getUploadFilePathByPublicPath(file.filePath);
    if (!sourcePath) throw new Error('Nieprawidłowa ścieżka pliku produktu.');
    const extension = path.extname(file.originalName || sourcePath).toLowerCase();
    const targetPath = await prepareProductUploadPath(skuCode, folder, extension, filename);
    await fs.rm(targetPath, { force: true });
    await fs.rename(sourcePath, targetPath);
    return { ...file, filePath: toUploadPublicPath(targetPath) };
}

type ProductFileForArchive = {
    filePath: string;
    originalName: string | null;
};

type ProductProductionElementForArchive = {
    dxfFilePath: string | null;
};

type ProductFilesForArchive = {
    skuCode: string;
    dxfFiles: ProductFileForArchive[];
    manufacturingFiles: ProductFileForArchive[];
    productionElements: ProductProductionElementForArchive[];
};

export async function getProductFilesArchive(product: ProductFilesForArchive): Promise<Array<{
    filePath: string;
    archiveName: string;
}>> {
    const archiveNames = new Map<string, number>();
    const addedFilePaths = new Set<string>();
    const files: Array<{ filePath: string; archiveName: string }> = [];
    const skuDirectory = sanitizeSegment(product.skuCode);

    const addFile = async (
        publicPath: string | null,
        directory: string,
        originalName: string | null = null,
    ): Promise<void> => {
        if (!publicPath || addedFilePaths.has(publicPath)) return;

        const filePath = getUploadFilePathByPublicPath(publicPath);
        if (!filePath) return;

        try {
            if (!(await fs.stat(filePath)).isFile()) return;
        } catch {
            return;
        }

        addedFilePaths.add(publicPath);
        const filename = sanitizeSegment(path.basename(originalName || publicPath));
        const archivePath = path.posix.join(skuDirectory, directory, filename);
        const occurrence = archiveNames.get(archivePath) ?? 0;
        archiveNames.set(archivePath, occurrence + 1);
        const extension = path.posix.extname(archivePath);

        files.push({
            filePath,
            archiveName: occurrence === 0
                ? archivePath
                : path.posix.join(
                    path.posix.dirname(archivePath),
                    `${path.posix.basename(archivePath, extension)} (${occurrence + 1})${extension}`,
                ),
        });
    };

    for (const file of product.dxfFiles) {
        await addFile(file.filePath, 'dxfs', file.originalName);
    }

    for (const file of product.manufacturingFiles) {
        await addFile(file.filePath, 'manufacturing-instructions', file.originalName);
    }

    for (const element of product.productionElements) {
        await addFile(element.dxfFilePath, 'production-elements');
    }

    return files;
}

export function getProductionElementDxfFilename(skuCode: string, elementName: string): string {
    return `${sanitizeSegment(skuCode)}_${sanitizeSegment(elementName)}.dxf`;
}

export async function deleteProductCreateUploads(req: Request): Promise<void> {
    const files = !req.files || Array.isArray(req.files) ? {} : req.files;

    await deleteUploadedFiles([
        ...(files.image || []),
        ...(files.dxf || []),
        ...(files.manufacturingFiles || []),
    ]);
}
