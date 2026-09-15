import { createMulterUpload, getUploadDirectory } from '../../../config/multer.js';

export const warehouseOrderImportUpload = createMulterUpload({
    directory: getUploadDirectory('warehouse', 'orders', '_temporary', 'documents'),
    allowedExtensions: ['.xlsx', '.xls'],
    maxFileSizeMb: 10,
});
