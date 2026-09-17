import { deleteUploadFileByPublicPath } from '../../config/multer.js';
import { UserSettingsRepository } from './repository/userSettings.repository.js';
import type { SaveUserSettingRequest } from './types/requests/userSettings.request.types.js';
import type { UploadedFile } from '../../types/upload.types.js';
import type {
    UserAvatarResponse,
    UserSettingResponse,
    UserSettingsResponse,
} from './types/responses/userSettings.response.types.js';

const userSettingsRepository = new UserSettingsRepository();

export class UserSettingsService {
    async getSettings(userId: number): Promise<UserSettingsResponse> {
        const rows = await userSettingsRepository.findSettingsByUserId(userId);

        return rows.reduce<UserSettingsResponse>((settings, row) => {
            settings[row.settingKey] = row.settingValue;
            return settings;
        }, {});
    }

    async saveSetting(userId: number, input: SaveUserSettingRequest): Promise<UserSettingResponse> {
        const setting = await userSettingsRepository.upsertSetting(userId, input.key, input.value);

        return {
            key: setting.settingKey,
            value: setting.settingValue,
        };
    }

    async uploadAvatar(userId: number, file: UploadedFile | null): Promise<UserAvatarResponse> {
        if (!file) {
            throw new Error('Avatar file is required.');
        }

        const currentUser = await userSettingsRepository.findUserAvatar(userId);
        let user;

        try {
            user = await userSettingsRepository.updateUserAvatar(userId, file.filePath);
        } catch (error) {
            await deleteUploadFileByPublicPath(file.filePath);
            throw error;
        }

        if (currentUser?.avatar && currentUser.avatar !== user.avatar) {
            await deleteUploadFileByPublicPath(currentUser.avatar);
        }

        return {
            avatarUrl: user.avatar!,
        };
    }
}
