export type UserSettingsResponse = Record<string, string | null>;

export type UserSettingResponse = {
    key: string;
    value: string | null;
};

export type UserAvatarResponse = {
    avatarUrl: string;
};
