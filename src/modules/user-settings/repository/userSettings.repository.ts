import { prisma } from '../../../config/prisma.js';

type UserSettingRow = {
    settingKey: string;
    settingValue: string | null;
};

export class UserSettingsRepository {
    async findSettingsByUserId(userId: number): Promise<UserSettingRow[]> {
        return prisma.appUserSetting.findMany({
            where: { userId },
            select: {
                settingKey: true,
                settingValue: true,
            },
            orderBy: { settingKey: 'asc' },
        });
    }

    async upsertSetting(userId: number, key: string, value: string | null): Promise<UserSettingRow> {
        return prisma.appUserSetting.upsert({
            where: {
                userId_settingKey: {
                    userId,
                    settingKey: key,
                },
            },
            create: {
                userId,
                settingKey: key,
                settingValue: value,
            },
            update: {
                settingValue: value,
            },
            select: {
                settingKey: true,
                settingValue: true,
            },
        });
    }
}
