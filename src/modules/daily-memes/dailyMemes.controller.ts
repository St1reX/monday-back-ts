import type { NextFunction, Request, Response } from 'express';
import { deleteUploadedFile } from '../../config/multer.js';
import { appLogger } from '../../config/logger/appLogger.js';
import { AppError, ErrorNames } from '../../errors/errors.js';
import { DailyMemesService } from './dailyMemes.service.js';
import type { DailyMemeUploadResponse } from './types/dailyMemes.response.types.js';

const dailyMemesService = new DailyMemesService();

export class DailyMemesController {
    async upload(req: Request, res: Response<DailyMemeUploadResponse>, next: NextFunction): Promise<void> {
        try {
            if (!req.file) throw new AppError(ErrorNames.VALIDATION_ERROR, 422, 'Wybierz obrazek do przesłania.');
            const image = await dailyMemesService.addImage(req.file.path);
            appLogger.info('[daily-memes] Image uploaded', { actorId: req.session.user!.id, filePath: image.filePath });
            res.status(201).json(image);
        } catch (error) {
            await deleteUploadedFile(req.file);
            next(error);
        }
    }
}
