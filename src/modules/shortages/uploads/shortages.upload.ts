import { createMulterUpload, getUploadDirectory } from '../../../config/multer.js';

export const shortageImagesDirectory = getUploadDirectory('shortages', 'images');

export const shortageImageUpload = createMulterUpload({
    directory: shortageImagesDirectory,
    allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp'],
    maxFileSizeMb: 20,
});
