import moment from '../../../shared/utils/date/formatDate.js';
import type { NotificationAssignmentWithNotification } from '../repository/notifications.repository.js';
import type { NotificationResponse } from '../types/responses/notifications.response.types.js';

export function toNotificationResponse(assignment: NotificationAssignmentWithNotification): NotificationResponse {
    const { notification } = assignment;
    return { id: notification.id, title: notification.title, message: notification.message, link: notification.link, type: notification.type, createdAt: moment(notification.createdAt).toISOString() };
}
