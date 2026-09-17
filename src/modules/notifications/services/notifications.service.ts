import { AppError, ErrorNames } from '../../../errors/errors.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { toNotificationResponse, toNotificationWithReadResponse } from '../mappers/notification.mapper.js';
import { NotificationsRepository } from '../repository/notifications.repository.js';
import type { NotificationRequest } from '../types/requests/notifications.request.types.js';
import type {
    NotificationMarkAllReadResponse,
    NotificationResponse,
    NotificationUnreadCountResponse,
} from '../types/responses/notifications.response.types.js';

const notificationsRepository = new NotificationsRepository();

export class NotificationsService {
    async getNotifications(user: AppUser): Promise<NotificationResponse[]> {
        const notifications = await notificationsRepository.findNotifications(user);

        return notifications.map(toNotificationWithReadResponse);
    }

    async getUnreadCount(user: AppUser): Promise<NotificationUnreadCountResponse> {
        const notifications = await notificationsRepository.findUnreadNotifications(user);

        return { count: notifications.length };
    }

    async createNotification(input: NotificationRequest): Promise<NotificationResponse> {
        await this.ensureScopeExists(input);

        const notification = await notificationsRepository.createNotification(input);

        return toNotificationResponse(notification);
    }

    async updateNotification(
        id: number,
        input: Partial<NotificationRequest>,
    ): Promise<NotificationResponse> {
        await this.ensureNotificationExists(id);
        await this.ensureScopeExists(input);

        const notification = await notificationsRepository.updateNotification(id, input);

        return toNotificationResponse(notification);
    }

    async deleteNotification(id: number): Promise<void> {
        await this.ensureNotificationExists(id);
        await notificationsRepository.deleteNotification(id);
    }

    async markAsRead(id: number, user: AppUser): Promise<void> {
        await this.ensureUserCanSeeNotification(id, user);
        await notificationsRepository.markAsRead(id, user.id);
    }

    async markAllAsRead(user: AppUser): Promise<NotificationMarkAllReadResponse> {
        const notifications = await notificationsRepository.findUnreadNotifications(user);
        if (notifications.length === 0) return { marked: 0 };

        await notificationsRepository.markManyAsRead(
            notifications.map((notification) => notification.id),
            user.id,
        );

        return { marked: notifications.length };
    }

    private async ensureUserCanSeeNotification(id: number, user: AppUser): Promise<void> {
        const notification = await notificationsRepository.findVisibleNotificationById({ id, user });
        if (notification) return;

        await this.ensureNotificationExists(id);

        throw new AppError(
            ErrorNames.FORBIDDEN,
            403,
            'Brak dostępu do tego powiadomienia.',
        );
    }

    private async ensureNotificationExists(id: number): Promise<void> {
        const notification = await notificationsRepository.findNotificationById(id);
        if (notification) return;

        throw new AppError(
            ErrorNames.RESOURCE_NOT_FOUND,
            404,
            'Powiadomienie nie istnieje.',
        );
    }

    private async ensureScopeExists(input: Partial<NotificationRequest>): Promise<void> {
        const departmentIds = input.departmentId ? [input.departmentId] : [];
        const moduleIds = input.moduleId ? [input.moduleId] : [];

        const [departmentsCount, modulesCount] = await Promise.all([
            notificationsRepository.countDepartmentsByIds(departmentIds),
            notificationsRepository.countModulesByIds(moduleIds),
        ]);

        if (departmentsCount !== departmentIds.length) {
            throw new AppError(
                ErrorNames.BAD_REQUEST,
                400,
                'Wybrany dział powiadomienia nie istnieje.',
            );
        }

        if (modulesCount !== moduleIds.length) {
            throw new AppError(
                ErrorNames.BAD_REQUEST,
                400,
                'Wybrany moduł powiadomienia nie istnieje.',
            );
        }
    }
}
