import type { Request } from 'express';
import {
    createMulterUpload,
    getUploadDirectory,
    toUploadPublicPath,
} from '../../../config/multer.js';

export const printJobsDirectory = getUploadDirectory('print-jobs');

export const printJobFileUpload = createMulterUpload({
    directory: printJobsDirectory,
    allowedExtensions: ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.zpl', '.txt'],
    maxFileSizeMb: 20,
});

export function parsePrintJobUpload(req: Request): string | null {
    return req.file ? toUploadPublicPath(req.file.path) : null;
}
