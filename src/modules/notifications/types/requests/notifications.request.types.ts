import type { NotificationTypeValue } from '../../constants/notifications.const.js';

export type NotificationRequest = {
    departmentId: number | null;
    moduleId: number | null;
    title: string;
    message: string;
    link: string | null;
    type: NotificationTypeValue;
    expiresAt: Date | null;
};
