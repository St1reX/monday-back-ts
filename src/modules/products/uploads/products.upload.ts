import { createMulterUpload, getUploadDirectory } from '../../../config/multer.js';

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

export const productManufacturingUpload = createMulterUpload({
    directory: productManufacturingDirectory,
    allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.pdf'],
    maxFileSizeMb: 20,
});
