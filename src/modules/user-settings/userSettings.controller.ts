import type { NextFunction, Request, Response } from 'express';
import { saveUserSettingSchema } from './schemas/userSettings.schema.js';
import { UserSettingsService } from './userSettings.service.js';
import type {
    UserSettingResponse,
    UserSettingsResponse,
} from './types/userSettings.response.types.js';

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
}
