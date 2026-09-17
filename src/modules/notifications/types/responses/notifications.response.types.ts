import type { NotificationTypeValue } from '../../constants/notifications.const.js';

export type NotificationScopeResponse = {
    id: number;
    slug: string;
    name: string;
};

export type NotificationResponse = {
    id: number;
    departmentId: number | null;
    moduleId: number | null;
    title: string;
    message: string;
    link: string | null;
    type: NotificationTypeValue;
    isRead: boolean;
    readAt: string | null;
    createdAt: string;
    expiresAt: string | null;
    department: NotificationScopeResponse | null;
    module: NotificationScopeResponse | null;
};

export type NotificationUnreadCountResponse = {
    count: number;
};

export type NotificationMarkAllReadResponse = {
    marked: number;
};

export type NotificationActionResponse = {
    message: string;
};
