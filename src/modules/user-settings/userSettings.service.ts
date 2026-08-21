import { UserSettingsRepository } from './repository/userSettings.repository.js';
import type { SaveUserSettingRequest } from './types/userSettings.request.types.js';
import type { UserSettingResponse, UserSettingsResponse } from './types/userSettings.response.types.js';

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
}
