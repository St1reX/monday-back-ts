import { getUploadDirectory, createMulterUpload } from '../../../config/multer.js';
import { randomUUID } from 'node:crypto';

const allowedExtensions = [
    '.pdf',
    '.xlsx',
    '.xls',
    '.csv',
    '.doc',
    '.docx',
    '.ods',
    '.odt',
    '.jpg',
    '.jpeg',
    '.png',
    '.webp',
    '.zip',
];

export const warehouseOrderFilesUpload = createMulterUpload({
    directory: (_file, req) => getUploadDirectory(
        'warehouse',
        'orders',
        req?.params.id ?? '_invalid',
        'documents',
    ),
    allowedExtensions,
    filename: (file) => `${randomUUID()}--${file.originalname}`,
    maxFileSizeMb: 50,
});
