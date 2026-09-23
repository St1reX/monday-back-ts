import { AppError, ErrorNames } from '../../../errors/errors.js';
import { modules } from '../../../shared/constants/modules.js';
import type { AppUser } from '../../../types/appUser.types.js';
import type { NotificationTypeValue } from '../constants/notifications.const.js';
import { toNotificationResponse } from '../mappers/notification.mapper.js';
import { NotificationsRepository } from '../repository/notifications.repository.js';
import { broadcastNotificationCreated } from '../sockets/notificationSockets.js';
import type { NotificationMarkAllReadResponse, NotificationResponse } from '../types/responses/notifications.response.types.js';

const notificationsRepository = new NotificationsRepository();

type CreateNotificationInput = { userIds: number[]; title: string; message: string; link?: string | null; type?: NotificationTypeValue; expiresAt?: Date | null; excludeUserId?: number | null };

export class NotificationsService {
    async getUnreadNotifications(user: AppUser): Promise<NotificationResponse[]> {
        return (await notificationsRepository.findUnreadForUser(user.id)).map(toNotificationResponse);
    }

    async createNotification(input: CreateNotificationInput): Promise<void> {
        const userIds = [...new Set(input.userIds)].filter((userId) => userId !== input.excludeUserId);
        if (!userIds.length) return;
        await notificationsRepository.create({ ...input, userIds });
        broadcastNotificationCreated(userIds);
    }

    async createForDepartment(input: Omit<CreateNotificationInput, 'userIds'> & { departmentId: number }): Promise<void> {
        await this.createNotification({ ...input, userIds: await notificationsRepository.findUserIdsWithDepartmentAccess(input.departmentId) });
    }

    async createForDepartments(input: Omit<CreateNotificationInput, 'userIds'> & { departmentIds: number[] }): Promise<void> {
        await this.createNotification({ ...input, userIds: await notificationsRepository.findUserIdsWithDepartmentAccesses(input.departmentIds) });
    }

    async createForWarehouse(input: Omit<CreateNotificationInput, 'userIds'>): Promise<void> {
        await this.createNotification({ ...input, userIds: await notificationsRepository.findUserIdsWithModuleAccess(modules.warehouse) });
    }

    async markAsRead(id: number, user: AppUser): Promise<void> {
        if (await notificationsRepository.markAsRead(id, user.id)) return;
        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nieodczytane powiadomienie nie istnieje.');
    }

    async markAllAsRead(user: AppUser): Promise<NotificationMarkAllReadResponse> {
        return { marked: await notificationsRepository.markAllAsRead(user.id) };
    }
}
