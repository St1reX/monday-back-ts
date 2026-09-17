import { toUploadedFile } from '../../config/multer.js';
import type { NextFunction, Request, Response } from 'express';
import { saveUserSettingSchema } from './schemas/userSettings.schema.js';
import { UserSettingsService } from './userSettings.service.js';
import type {
    UserSettingResponse,
    UserSettingsResponse,
    UserAvatarResponse,
} from './types/responses/userSettings.response.types.js';

const userSettingsService = new UserSettingsService();

export class UserSettingsController {
    async getSettings(
        req: Request,
        res: Response<UserSettingsResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const settings = await userSettingsService.getSettings(req.session.user!.id);

            res.json(settings);
        } catch (error) {
            next(error);
        }
    }

    async saveSetting(
        req: Request,
        res: Response<UserSettingResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const input = saveUserSettingSchema.parse(req.body);
            const setting = await userSettingsService.saveSetting(req.session.user!.id, input);

            res.json(setting);
        } catch (error) {
            next(error);
        }
    }

    async uploadAvatar(
        req: Request,
        res: Response<UserAvatarResponse>,
        next: NextFunction,
    ): Promise<void> {
        try {
            const uploadedFile = req.file ? toUploadedFile(req.file) : null;
            const response = await userSettingsService.uploadAvatar(req.session.user!.id, uploadedFile);

            req.session.user = {
                ...req.session.user!,
                avatar: response.avatarUrl,
            };

            await saveSession(req);

            res.json(response);
        } catch (error) {
            next(error);
        }
    }
}

function saveSession(req: Request): Promise<void> {
    return new Promise<void>((resolve, reject) => {
        req.session.save((error) => {
            if (error) reject(error);
            else resolve();
        });
    });
}
