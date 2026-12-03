import type { NotificationType } from '@prisma/client';

export type NotificationResponse = {
    id: number;
    title: string;
    message: string;
    link: string | null;
    type: NotificationType;
    createdAt: string;
};
export type NotificationMarkAllReadResponse = { marked: number };
export type NotificationActionResponse = { message: string };
