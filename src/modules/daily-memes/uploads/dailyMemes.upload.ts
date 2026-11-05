import { createMulterUpload, getUploadDirectory } from '../../../config/multer.js';
import type { RequestHandler } from 'express';
import { MulterError } from 'multer';
import { AppError, ErrorNames } from '../../../errors/errors.js';

export const dailyMemeDirectory = getUploadDirectory('daily-memes');
export const dailyMemeExtensions = ['.png', '.jpg', '.jpeg', '.gif'];

const upload = createMulterUpload({
    directory: getUploadDirectory('daily-memes', 'pending'),
    allowedExtensions: dailyMemeExtensions,
    maxFileSizeMb: 20,
}).single('image');

export const uploadDailyMeme: RequestHandler = (req, res, next) => {
    upload(req, res, (error: unknown) => {
        if (error instanceof MulterError) {
            next(new AppError(
                ErrorNames.VALIDATION_ERROR,
                422,
                error.code === 'LIMIT_FILE_SIZE'
                    ? 'Obrazek może mieć maksymalnie 20 MB.'
                    : 'Prześlij jeden obrazek w polu image.',
            ));
            return;
        }
        next(error);
    });
};
