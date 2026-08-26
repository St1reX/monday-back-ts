import { createMulterUpload, getUploadDirectory } from '../../../config/multer.js';

export const userAvatarUpload = createMulterUpload({
    directory: getUploadDirectory('avatars'),
    allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp'],
    maxFileSizeMb: 2,
});
