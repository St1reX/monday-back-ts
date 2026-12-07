import type { NotificationType } from '@prisma/client';

import { AppError, ErrorNames } from '../../../errors/errors.js';
import type { AppUser } from '../../../types/appUser.types.js';
import { toNotificationResponse } from '../mappers/notification.mapper.js';
import { NotificationsRepository } from '../repository/notifications.repository.js';
import { broadcastNotificationCreated } from '../sockets/notificationSockets.js';
import type {
    NotificationMarkAllReadResponse,
    NotificationResponse,
} from '../types/responses/notifications.response.types.js';

const notificationsRepository = new NotificationsRepository();

type CreateNotificationInput = { userIds: number[]; title: string; message: string; link?: string | null; type?: NotificationType; expiresAt?: Date | null; excludeUserId?: number | null };

export class NotificationsService {
    /** Zwraca nieodczytane i niewygasłe powiadomienia użytkownika, od najnowszych. */
    async getUnreadNotifications(user: AppUser): Promise<NotificationResponse[]> {
        return (await notificationsRepository.findUnreadForUser(user.id)).map(toNotificationResponse);
    }

    /**
     * Tworzy wspólne powiadomienie z przypisaniami unikalnych odbiorców, pomijając excludeUserId.
     * Po zapisie wysyła odbiorcom socket; przy pustej liście nie zapisuje powiadomienia.
     */
    async createNotification(input: CreateNotificationInput): Promise<void> {
        const userIds = [...new Set(input.userIds)].filter((userId) => userId !== input.excludeUserId);
        if (!userIds.length) return;
        await notificationsRepository.create({ ...input, userIds });
        broadcastNotificationCreated(userIds);
    }

    /** Tworzy powiadomienie dla użytkowników przypisanych do działu, z obsługą wykluczenia odbiorcy i socketów. */
    async createForDepartment(input: Omit<CreateNotificationInput, 'userIds'> & { departmentId: number }): Promise<void> {
        await this.createNotification({ ...input, userIds: await notificationsRepository.findUserIdsWithDepartmentAccess(input.departmentId) });
    }

    /** Tworzy powiadomienie dla unikalnych użytkowników przypisanych do dowolnego wskazanego działu, z wykluczeniem odbiorcy. */
    async createForDepartments(input: Omit<CreateNotificationInput, 'userIds'> & { departmentIds: number[] }): Promise<void> {
        await this.createNotification({ ...input, userIds: await notificationsRepository.findUserIdsWithDepartmentAccesses(input.departmentIds) });
    }

    /** Oznacza nieodczytane powiadomienie użytkownika jako przeczytane; brak przypisania lub wcześniejszy odczyt zgłasza jako 404. */
    async markAsRead(id: number, user: AppUser): Promise<void> {
        if (await notificationsRepository.markAsRead(id, user.id)) return;
        throw new AppError(ErrorNames.RESOURCE_NOT_FOUND, 404, 'Nieodczytane powiadomienie nie istnieje.');
    }

    /** Oznacza wszystkie nieodczytane przypisania użytkownika jako przeczytane, także wygasłe, i zwraca ich liczbę. */
    async markAllAsRead(user: AppUser): Promise<NotificationMarkAllReadResponse> {
        return { marked: await notificationsRepository.markAllAsRead(user.id) };
    }
}
