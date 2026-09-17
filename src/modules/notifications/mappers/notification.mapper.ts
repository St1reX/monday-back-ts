import type {
    NotificationResponse,
    NotificationScopeResponse,
} from '../types/responses/notifications.response.types.js';
import type {
    NotificationWithRead,
    NotificationWithScope,
} from '../repository/notifications.repository.js';
import moment from '../../../shared/utils/formatDate.js';

function toScopeResponse(
    scope: { id: number; slug: string; name: string } | null,
): NotificationScopeResponse | null {
    if (!scope) return null;

    return {
        id: scope.id,
        slug: scope.slug,
        name: scope.name,
    };
}

export function toNotificationResponse(
    notification: NotificationWithScope,
): NotificationResponse {
    return {
        id: notification.id,
        departmentId: notification.departmentId,
        moduleId: notification.moduleId,
        title: notification.title,
        message: notification.message,
        link: notification.link,
        type: notification.type,
        isRead: false,
        readAt: null,
        createdAt: moment(notification.createdAt).toISOString(),
        expiresAt: notification.expiresAt
            ? moment(notification.expiresAt).toISOString()
            : null,
        department: toScopeResponse(notification.department),
        module: toScopeResponse(notification.module),
    };
}

export function toNotificationWithReadResponse(
    notification: NotificationWithRead,
): NotificationResponse {
    const read = notification.reads[0] || null;

    return {
        ...toNotificationResponse(notification),
        isRead: Boolean(read?.readAt),
        readAt: read?.readAt ? moment(read.readAt).toISOString() : null,
    };
}
