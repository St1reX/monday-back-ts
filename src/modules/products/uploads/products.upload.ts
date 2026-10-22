import type { Request } from 'express';
import {
    createMulterUpload,
    deleteUploadedFiles,
    getUploadDirectory,
    toUploadedFile,
    toUploadPublicPath,
} from '../../../config/multer.js';
import type { AddProductFilesRequest } from '../types/requests/products.request.types.js';

export const productPhotosDirectory = getUploadDirectory('products', 'product-photos');
export const productDxfDirectory = getUploadDirectory('products', 'dxf');
export const productManufacturingDirectory = getUploadDirectory('products', 'manufacturing');

export const productPhotoUpload = createMulterUpload({
    directory: productPhotosDirectory,
    allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp'],
    maxFileSizeMb: 10,
});

export const productDxfUpload = createMulterUpload({
    directory: productDxfDirectory,
    allowedExtensions: ['.dxf'],
    maxFileSizeMb: 20,
});

export const productProductionElementDxfUpload = createMulterUpload({
    directory: productDxfDirectory,
    allowedExtensions: ['.dxf'],
    maxFileSizeMb: 20,
});

export const productManufacturingUpload = createMulterUpload({
    directory: productManufacturingDirectory,
    allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.pdf'],
    maxFileSizeMb: 20,
});

export const productCreateUpload = createMulterUpload({
    directory: (file) => {
        if (file.fieldname === 'image') return productPhotosDirectory;
        if (file.fieldname === 'dxf') return productDxfDirectory;
        if (file.fieldname === 'manufacturingFiles') return productManufacturingDirectory;

        return getUploadDirectory('products');
    },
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

export async function deleteProductCreateUploads(req: Request): Promise<void> {
    const files = !req.files || Array.isArray(req.files) ? {} : req.files;

    await deleteUploadedFiles([
        ...(files.image || []),
        ...(files.dxf || []),
        ...(files.manufacturingFiles || []),
    ]);
}
