import {
    createMulterUpload,
    getUploadDirectory,
} from '../../../config/multer.js';

export const projectCommentImagesDirectory = getUploadDirectory('projects', 'comments');

export const projectCommentImageUpload = createMulterUpload({
    directory: projectCommentImagesDirectory,
    allowedExtensions: ['.png', '.jpg', '.jpeg', '.gif', '.webp'],
    maxFileSizeMb: 10,
});
