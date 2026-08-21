import { createMulterUpload, getUploadDirectory } from '../../../config/multer.js';

export const contractorPhotosDirectory = getUploadDirectory('order-contractors');

export const contractorPhotoUpload = createMulterUpload({
    directory: contractorPhotosDirectory,
    allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp'],
    maxFileSizeMb: 5,
});
