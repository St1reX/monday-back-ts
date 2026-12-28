import { getUploadDirectory, createMulterUpload } from '../../../config/multer.js';
import { randomUUID } from 'node:crypto';
import { warehouseOrderIdSchema } from '../schemas/warehouseOrders.schema.js';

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
    directory: (_file, req) => {
        const params = warehouseOrderIdSchema.safeParse(req?.params);
        const orderId = params.success ? String(params.data.id) : '_invalid';
        return getUploadDirectory('warehouse', 'orders', orderId, 'documents');
    },
    allowedExtensions,
    filename: (file) => `${randomUUID()}--${file.originalname}`,
    maxFileSizeMb: 50,
});
