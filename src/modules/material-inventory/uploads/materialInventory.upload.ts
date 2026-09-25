import { createMulterUpload, getUploadDirectory } from '../../../config/multer.js';

export const materialRollDocumentUpload = createMulterUpload({
    directory: getUploadDirectory('material-roll-documents'),
    allowedExtensions: ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt'],
    maxFileSizeMb: 15,
});
