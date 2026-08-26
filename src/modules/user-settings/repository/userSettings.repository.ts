import { prisma } from '../../../config/prisma.js';

type UserSettingRow = {
    settingKey: string;
    settingValue: string | null;
};

type UserAvatarRow = {
    avatar: string | null;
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

    async findUserAvatar(userId: number): Promise<UserAvatarRow | null> {
        return prisma.appUser.findUnique({
            where: { id: userId },
            select: { avatar: true },
        });
    }

    async updateUserAvatar(userId: number, avatar: string): Promise<UserAvatarRow> {
        return prisma.appUser.update({
            where: { id: userId },
            data: { avatar },
            select: { avatar: true },
        });
    }
}
