import type { NotificationTypeValue } from '../../constants/notifications.const.js';

export type NotificationResponse = { id: number; title: string; message: string; link: string | null; type: NotificationTypeValue; createdAt: string };
export type NotificationMarkAllReadResponse = { marked: number };
export type NotificationActionResponse = { message: string };
