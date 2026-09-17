import type { UploadedFile } from '../../../../types/upload.types.js';

export type WarehouseOrderFilesUploadResponse = {
    orderId: number;
    files: UploadedFile[];
};
